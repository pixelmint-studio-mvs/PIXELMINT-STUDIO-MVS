import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../.test-dist/index.js';
import { resetRateLimitsForTests } from '../.test-dist/security/middleware.js';
import { seedDatabase } from '../scripts/seed.mjs';
import { applyMigrationsToD1, createNodeD1Database } from './d1-shim.mjs';

process.env.NODE_ENV = 'test';

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '..', 'migrations');

const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const PDF_MAGIC = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');

function bearer(claims) {
  return `Bearer test-token:${JSON.stringify(claims)}`;
}

function createTestEnv(d1, overrides = {}) {
  return {
    DB: d1,
    ENVIRONMENT: 'staging',
    STORAGE_PROVIDER: 'memory',
    ALLOWED_ORIGINS: 'https://pixelmintstudiomvs.com,https://console.pixelmintstudiomvs.com,http://localhost:3000',
    FIREBASE_PROJECT_ID: 'pixelmint-studio',
    PUBLIC_VERIFY_BASE_URL: 'https://pixelmintstudiomvs.com/society/verify/',
    ACCESS_KEY_PEPPER: 'unit-test-access-key-pepper-0123456789abcdef',
    OWNER_BOOTSTRAP_EMAIL: 'owner@pixelmintstudiomvs.com',
    SKIP_TURNSTILE_IN_TEST: 'true',
    ...overrides,
  };
}

async function reqJson(app, env, urlPath, init = {}) {
  const res = await app.request(`http://localhost${urlPath}`, init, env);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { res, json, text };
}

test('migrations, seed, auth boundaries, RBAC, IDOR, keys, exams, certificates, arena & exports', async () => {
  resetRateLimitsForTests();
  const d1 = createNodeD1Database(':memory:');
  const memoryStorage = new Map();
  const app = createApp({ memoryStorage });
  const env = createTestEnv(d1);

  try {
    // 1. Migrations + Seed
    const applied = applyMigrationsToD1(d1, MIGRATIONS_DIR);
    assert.equal(applied.length, 15);
    assert.ok(applied.includes('0011_outbox_arena_society_v2.sql'));
    assert.ok(applied.includes('0012_review_fixes.sql'));
    const seedRes = await seedDatabase(d1);
    assert.equal(seedRes.coursesSeeded, 4);
    assert.equal(seedRes.challengesSeeded, 1);

    // Public challenges NEVER expose private briefs_json
    const pubChallenges = await reqJson(app, env, '/api/v1/public/arena/challenges');
    assert.equal(pubChallenges.res.status, 200);
    assert.equal(pubChallenges.json.challenges.length, 1);
    assert.equal(pubChallenges.json.challenges[0].briefs, undefined);
    assert.equal(pubChallenges.json.challenges[0].briefs_json, undefined);

    // 2. Auth guards & production test-token defense
    const unauthMe = await reqJson(app, env, '/api/v1/society/me');
    assert.equal(unauthMe.res.status, 401);

    const prodTokenAttempt = await reqJson(
      app,
      { ...env, ENVIRONMENT: 'production', FIREBASE_PROJECT_ID: 'pixelmint-studio' },
      '/api/v1/society/me',
      { headers: { Authorization: bearer({ uid: 'u1', email: 's1@example.com', emailVerified: true }) } }
    );
    assert.equal(prodTokenAttempt.res.status, 401);

    // Non-owner cannot bootstrap Console
    const nonOwnerBootstrap = await reqJson(app, env, '/api/v1/console/auth/bootstrap', {
      method: 'POST',
      headers: {
        Authorization: bearer({ uid: 'hacker', email: 'attacker@example.com', emailVerified: true }),
      },
    });
    assert.equal(nonOwnerBootstrap.res.status, 403);

    // Owner bootstraps once, second attempt blocked 409
    const ownerAuth = {
      Authorization: bearer({
        uid: 'uid-owner',
        email: 'owner@pixelmintstudiomvs.com',
        emailVerified: true,
        fullName: 'Studio Owner',
      }),
    };
    const boot1 = await reqJson(app, env, '/api/v1/console/auth/bootstrap', {
      method: 'POST',
      headers: ownerAuth,
    });
    assert.equal(boot1.res.status, 201);
    assert.deepEqual(boot1.json.roles, ['SUPER_ADMIN']);

    const boot2 = await reqJson(app, env, '/api/v1/console/auth/bootstrap', {
      method: 'POST',
      headers: ownerAuth,
    });
    assert.equal(boot2.res.status, 409);

    // Cannot suspend or strip last SUPER_ADMIN
    const sessionRes = await reqJson(app, env, '/api/v1/console/auth/session', { headers: ownerAuth });
    assert.equal(sessionRes.res.status, 200);
    assert.equal(sessionRes.res.headers.get('cache-control'), 'no-store');
    const ownerUserId = sessionRes.json.user.userId;

    // Console must reject non-password sign-in providers (e.g. Google OAuth) while allowing password auth
    const googleAttempt = await reqJson(app, env, '/api/v1/console/auth/session', {
      headers: {
        Authorization: bearer({
          uid: 'uid-owner',
          email: 'owner@pixelmintstudiomvs.com',
          emailVerified: true,
          signInProvider: 'google.com',
        }),
      },
    });
    assert.equal(googleAttempt.res.status, 403);
    assert.equal(googleAttempt.json.error.code, 'AUTH_METHOD_NOT_ALLOWED');

    const passwordSessionRes = await reqJson(app, env, '/api/v1/console/auth/session', {
      headers: {
        Authorization: bearer({
          uid: 'uid-owner',
          email: 'owner@pixelmintstudiomvs.com',
          emailVerified: true,
          signInProvider: 'password',
        }),
      },
    });
    assert.equal(passwordSessionRes.res.status, 200);

    const demoteLastSuper = await reqJson(app, env, `/api/v1/console/admins/${ownerUserId}`, {
      method: 'PATCH',
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ roles: ['ADMIN'] }),
    });
    assert.equal(demoteLastSuper.res.status, 409);

    // Owner invites CONTENT_EDITOR + ARENA_MODERATOR; strict RBAC enforcement check
    const inviteRes = await reqJson(app, env, '/api/v1/console/admins/invite', {
      method: 'POST',
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'editor@pixelmintstudiomvs.com',
        fullName: 'Content & Arena Mod',
        roles: ['CONTENT_EDITOR', 'ARENA_MODERATOR'],
      }),
    });
    assert.equal(inviteRes.res.status, 201);

    const editorAuth = {
      Authorization: bearer({
        uid: 'uid-editor',
        email: 'editor@pixelmintstudiomvs.com',
        emailVerified: true,
      }),
    };
    const forbiddenSociety = await reqJson(app, env, '/api/v1/console/society/enrollments', {
      headers: editorAuth,
    });
    assert.equal(forbiddenSociety.res.status, 403);

    const forbiddenAudits = await reqJson(app, env, '/api/v1/console/audit-logs', {
      headers: editorAuth,
    });
    assert.equal(forbiddenAudits.res.status, 403);

    // Verified vs unverified testimonial gating
    await reqJson(app, env, '/api/v1/console/cms/testimonials/t-unverified', {
      method: 'PUT',
      headers: { ...editorAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authorName: 'Fake Client',
        quote: 'Unverified quote',
        verified: false,
        published: true,
      }),
    });
    await reqJson(app, env, '/api/v1/console/cms/testimonials/t-verified', {
      method: 'PUT',
      headers: { ...editorAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authorName: 'Real Client',
        organisation: 'Verified Co',
        quote: 'Verified collaboration note',
        verified: true,
        published: true,
      }),
    });
    const pubContent = await reqJson(app, env, '/api/v1/public/content');
    assert.equal(pubContent.res.status, 200);
    assert.equal(pubContent.json.testimonials.length, 1);
    assert.equal(pubContent.json.testimonials[0].id, 't-verified');

    // 3. Society Enrollment + IDOR + Doc Upload + Exam Engine
    const studentAAuth = {
      Authorization: bearer({
        uid: 'uid-student-a',
        email: 'student.a@example.com',
        emailVerified: true,
        fullName: '=SUM(1,1) Student A',
      }),
    };
    const studentBAuth = {
      Authorization: bearer({
        uid: 'uid-student-b',
        email: 'student.b@example.com',
        emailVerified: true,
        fullName: 'Student B',
      }),
    };

    const applyA = await reqJson(app, env, '/api/v1/society/applications', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cohortId: 'alpha-canva',
        fullName: '=SUM(1,1) Student A',
        consentAccepted: true,
        honestyAccepted: true,
        userId: 'forged-user-id', // must be ignored by server
        status: 'Enrolled', // must be ignored by server
      }),
    });
    assert.equal(applyA.res.status, 201);
    const enrollmentAId = applyA.json.enrollment.id;
    const studentHandleA = applyA.json.enrollment.student_handle;
    assert.match(studentHandleA, /^stu-[abcdefghjkmnpqrstuvwxyz23456789]{5}@pms$/);
    assert.equal(applyA.json.enrollment.status, 'Exam Pending');
    assert.notEqual(applyA.json.enrollment.user_id, 'forged-user-id');

    // Duplicate enrollment blocked
    const dupApplyA = await reqJson(app, env, '/api/v1/society/applications', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ cohortId: 'alpha-canva', fullName: 'Student A', consentAccepted: true }),
    });
    assert.equal(dupApplyA.res.status, 409);

    // Document magic-byte upload + IDOR check
    const docForm = new FormData();
    docForm.set('file', new File([PDF_MAGIC], '../../evil.pdf', { type: 'application/pdf' }));
    const docUploadRes = await app.request(
      `http://localhost/api/v1/society/applications/${enrollmentAId}/documents`,
      { method: 'POST', headers: studentAAuth, body: docForm },
      env
    );
    assert.equal(docUploadRes.status, 201);
    const docJson = await docUploadRes.json();

    const idorDocRes = await reqJson(
      app,
      env,
      `/api/v1/society/applications/${enrollmentAId}/documents/${docJson.documentId}`,
      { headers: studentBAuth }
    );
    assert.equal(idorDocRes.res.status, 403);

    const badDocForm = new FormData();
    badDocForm.set(
      'file',
      new File([new TextEncoder().encode('MZ-not-a-pdf')], 'spoof.pdf', { type: 'application/pdf' })
    );
    const spoofDocRes = await app.request(
      `http://localhost/api/v1/society/applications/${enrollmentAId}/documents`,
      { method: 'POST', headers: studentAAuth, body: badDocForm },
      env
    );
    assert.equal(spoofDocRes.status, 415);

    // Entrance exam: starts with NO correct_index leaked
    const examStart = await reqJson(app, env, '/api/v1/society/exam/start', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId }),
    });
    assert.equal(examStart.res.status, 201);
    assert.equal(examStart.json.questions.length, 30);
    assert.equal(examStart.json.questions[0].correct, undefined);
    assert.equal(examStart.json.questions[0].correct_index, undefined);
    const attemptId = examStart.json.attemptId;

    const saveAns = await reqJson(app, env, '/api/v1/society/exam/save', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attemptId,
        questionId: examStart.json.questions[0].id,
        selectedIndex: 0,
      }),
    });
    assert.equal(saveAns.res.status, 200);

    // Simulate expired deadline -> save triggers auto-grade & 409 lock
    await d1
      .prepare('UPDATE exam_attempts SET deadline_ms = ? WHERE id = ?')
      .bind(Date.now() - 30_000, attemptId)
      .run();

    const saveAfterExpiry = await reqJson(app, env, '/api/v1/society/exam/save', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attemptId,
        questionId: examStart.json.questions[1].id,
        selectedIndex: 1,
      }),
    });
    assert.equal(saveAfterExpiry.res.status, 409);

    const gradedRow = await d1
      .prepare('SELECT submitted_at_ms, score_pct FROM exam_attempts WHERE id = ?')
      .bind(attemptId)
      .first();
    assert.notEqual(gradedRow.submitted_at_ms, null);
    assert.equal(typeof gradedRow.score_pct, 'number');

    // 4. Reviewer enrollment approval -> Access Key Issue (once) -> Lost-key recovery -> Portal -> Certificate
    const approveStatus = await reqJson(
      app,
      env,
      `/api/v1/console/society/enrollments/${enrollmentAId}/status`,
      {
        method: 'PATCH',
        headers: { ...ownerAuth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Enrolled', reviewNotes: 'Approved after exam' }),
      }
    );
    assert.equal(approveStatus.res.status, 200);

    const issueKey1 = await reqJson(app, env, '/api/v1/console/society/keys/issue', {
      method: 'POST',
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId }),
    });
    assert.equal(issueKey1.res.status, 201);
    const rawKey1 = issueKey1.json.rawKey;
    assert.ok(rawKey1.startsWith('PMS-STU-'));

    // Ensure DB NEVER stores plaintext key
    const dbKeyRow = await d1
      .prepare('SELECT key_prefix, key_hash FROM student_access_keys WHERE id = ?')
      .bind(issueKey1.json.keyId)
      .first();
    assert.notEqual(dbKeyRow.key_hash, rawKey1);
    assert.equal(dbKeyRow.key_hash.length, 64);

    // Student B cannot access Student A's portal (IDOR)
    const idorPortal = await reqJson(app, env, `/api/v1/society/portal/${enrollmentAId}`, {
      headers: studentBAuth,
    });
    assert.equal(idorPortal.res.status, 404);

    // Student A key verify + lost-key recovery rotates key cleanly
    const verify1 = await reqJson(app, env, '/api/v1/society/keys/verify', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId, accessKey: rawKey1 }),
    });
    assert.equal(verify1.res.status, 200);

    const recoverRes = await reqJson(app, env, '/api/v1/society/keys/recover', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId }),
    });
    assert.equal(recoverRes.res.status, 200);
    const rawKey2 = recoverRes.json.rawKey;
    assert.notEqual(rawKey2, rawKey1);

    // Old key revoked immediately
    const verifyOldFail = await reqJson(app, env, '/api/v1/society/keys/verify', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId, accessKey: rawKey1 }),
    });
    assert.equal(verifyOldFail.res.status, 403);

    // New key verifies
    const verify2 = await reqJson(app, env, '/api/v1/society/keys/verify', {
      method: 'POST',
      headers: { ...studentAAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId, accessKey: rawKey2 }),
    });
    assert.equal(verify2.res.status, 200);

    // 5. Certificate gating: incomplete lessons blocked -> completed -> issued -> PDF+QR -> revoked
    const prematureCert = await reqJson(app, env, '/api/v1/console/society/certificates/issue', {
      method: 'POST',
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId }),
    });
    assert.equal(prematureCert.res.status, 409);

    const portalA = await reqJson(app, env, `/api/v1/society/portal/${enrollmentAId}`, {
      headers: studentAAuth,
    });
    assert.equal(portalA.res.status, 200);
    for (const lesson of portalA.json.lessons) {
      await reqJson(app, env, `/api/v1/society/portal/${enrollmentAId}/progress`, {
        method: 'POST',
        headers: { ...studentAAuth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonId: lesson.id, completed: true }),
      });
    }
    for (const assn of portalA.json.assessments) {
      await reqJson(app, env, `/api/v1/society/portal/${enrollmentAId}/assessments/${assn.id}`, {
        method: 'POST',
        headers: { ...studentAAuth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectUrl: 'https://example.com/work', notes: 'Completed deliverables' }),
      });
    }
    const detailA = await reqJson(app, env, `/api/v1/console/society/enrollments/${enrollmentAId}`, {
      headers: ownerAuth,
    });
    let autoCert = null;
    for (const sub of detailA.json.assessmentSubmissions) {
      const revRes = await reqJson(app, env, `/api/v1/console/society/assessments/${sub.id}/review`, {
        method: 'POST',
        headers: { ...ownerAuth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewStatus: 'approved', feedback: 'Approved' }),
      });
      assert.equal(revRes.res.status, 200);
      if (revRes.json.autoCertified) {
        autoCert = revRes.json.certificate;
      }
    }
    assert.ok(autoCert && autoCert.certificate_number, 'Auto certificate should be issued on final requirement approval');
    const certNumber = autoCert.certificate_number;
    const issuedCert = {
      json: {
        certificateId: autoCert.id,
        certificateNumber: autoCert.certificate_number,
      },
    };

    // Duplicate certificate issue prevented (atomic uniqueness)
    const dupCert = await reqJson(app, env, '/api/v1/console/society/certificates/issue', {
      method: 'POST',
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId: enrollmentAId }),
    });
    assert.equal(dupCert.res.status, 409);

    // Download valid PDF and verify header + QR URL + zero student email PII
    const pdfRes = await app.request(
      `http://localhost/api/v1/society/certificates/${issuedCert.json.certificateId}/pdf`,
      { headers: studentAAuth },
      env
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfText = new TextDecoder().decode(new Uint8Array(await pdfRes.arrayBuffer()));
    assert.ok(pdfText.startsWith('%PDF-1.4'));
    assert.ok(pdfText.includes(certNumber));
    assert.ok(pdfText.includes(`/society/verify/?ref=${encodeURIComponent(certNumber)}`));
    assert.ok(!pdfText.includes('student.a@example.com'));

    // Public verification lifecycle: Valid -> Revoked (hides PII) -> Not found
    const pubVerify1 = await reqJson(app, env, `/api/v1/public/society/verify?ref=${certNumber}`);
    assert.equal(pubVerify1.res.status, 200);
    assert.equal(pubVerify1.json.status, 'Valid');
    assert.ok(pubVerify1.json.holderName);

    await reqJson(app, env, `/api/v1/console/society/certificates/${issuedCert.json.certificateId}/revoke`, {
      method: 'POST',
      headers: { ...ownerAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Audit test revocation' }),
    });
    const pubVerify2 = await reqJson(app, env, `/api/v1/public/society/verify?ref=${certNumber}`);
    assert.equal(pubVerify2.res.status, 200);
    assert.equal(pubVerify2.json.status, 'Revoked');
    assert.equal(pubVerify2.json.holderName, undefined);

    const pubVerifyMissing = await reqJson(app, env, '/api/v1/public/society/verify?ref=PMS-9999-MISSING');
    assert.equal(pubVerifyMissing.json.status, 'Not found');

    // 6. Arena registration, magic-byte validation, private upload, moderation & CSV escaping
    const arenaReg = await reqJson(app, env, '/api/v1/arena/register', {
      method: 'POST',
      headers: { ...studentBAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: 'arena-poster-lab',
        fullName: 'Student B',
        participantType: 'Student',
        rulesAccepted: true,
        humanOnlyAccepted: true,
      }),
    });
    assert.equal(arenaReg.res.status, 201);
    assert.ok(arenaReg.json.registration.assignedBriefId);
    const arenaHandleB = arenaReg.json.registration.arenaHandle;
    assert.match(arenaHandleB, /^arena-[abcdefghjkmnpqrstuvwxyz23456789]{5}@pms$/);

    const fakePngForm = new FormData();
    fakePngForm.set('registrationId', arenaReg.json.registration.id);
    fakePngForm.set('title', 'Fake Upload');
    fakePngForm.set('description', 'Spoofed mime');
    fakePngForm.set('toolsUsed', 'Figma (100% human)');
    fakePngForm.set('originalityConfirmed', 'true');
    fakePngForm.set('humanCreatedConfirmed', 'true');
    fakePngForm.set('file', new File([new TextEncoder().encode('<script>alert(1)</script>')], 'xss.png', { type: 'image/png' }));
    const spoofImg = await app.request(
      'http://localhost/api/v1/arena/submit',
      { method: 'POST', headers: studentBAuth, body: fakePngForm },
      env
    );
    assert.equal(spoofImg.status, 415);

    const realPngForm = new FormData();
    realPngForm.set('registrationId', arenaReg.json.registration.id);
    realPngForm.set('title', 'Poster Vision');
    realPngForm.set('description', 'Hand-drawn editorial composition');
    realPngForm.set('toolsUsed', 'Figma & Illustrator (100% human)');
    realPngForm.set('originalityConfirmed', 'true');
    realPngForm.set('humanCreatedConfirmed', 'true');
    realPngForm.set('galleryPermission', 'true');
    realPngForm.set('displayCredit', 'Student B Studio');
    realPngForm.set('file', new File([PNG_MAGIC], '../../etc/passwd.png', { type: 'image/png' }));
    const okImg = await app.request(
      'http://localhost/api/v1/arena/submit',
      { method: 'POST', headers: studentBAuth, body: realPngForm },
      env
    );
    assert.equal(okImg.status, 201);
    const subJson = await okImg.json();

    // Unapproved submission is invisible in public gallery and blocks Student A private read
    const galBefore = await reqJson(app, env, '/api/v1/public/arena/gallery');
    assert.equal(galBefore.json.items.length, 0);

    const idorArenaFile = await reqJson(
      app,
      env,
      `/api/v1/arena/submissions/${subJson.submissionId}/file`,
      { headers: studentAAuth }
    );
    assert.equal(idorArenaFile.res.status, 403);

    // Moderator approves -> public gallery + results publish cleanly
    const modRes = await reqJson(
      app,
      env,
      `/api/v1/console/arena/submissions/${subJson.submissionId}/moderate`,
      {
        method: 'POST',
        headers: { ...editorAuth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'approve', notes: 'Approved for exhibition' }),
      }
    );
    assert.equal(modRes.res.status, 200);

    const galAfter = await reqJson(app, env, '/api/v1/public/arena/gallery');
    assert.equal(galAfter.json.items.length, 1);
    assert.equal(galAfter.json.items[0].displayCredit, 'Student B Studio');
    assert.equal(galAfter.json.items[0].creatorHandle, arenaHandleB);

    const galMedia = await app.request(
      `http://localhost/api/v1/public/arena/media/${subJson.submissionId}`,
      {},
      env
    );
    assert.equal(galMedia.status, 200);

    // Console search by Student ID + Arena queue handle + formula neutralization in CSV export
    const searchByHandle = await reqJson(
      app,
      env,
      `/api/v1/console/society/enrollments?q=${encodeURIComponent(studentHandleA)}`,
      { headers: ownerAuth }
    );
    assert.equal(searchByHandle.res.status, 200);
    assert.equal(searchByHandle.json.enrollments.length, 1);
    assert.equal(searchByHandle.json.enrollments[0].student_handle, studentHandleA);

    const consoleArenaSubs = await reqJson(app, env, '/api/v1/console/arena/submissions', {
      headers: ownerAuth,
    });
    assert.equal(consoleArenaSubs.res.status, 200);
    assert.equal(consoleArenaSubs.json.submissions[0].arena_handle, arenaHandleB);

    const csvRes = await reqJson(app, env, '/api/v1/console/exports/enrollments.csv', {
      headers: ownerAuth,
    });
    assert.equal(csvRes.res.status, 200);
    assert.ok(csvRes.text.includes('Student ID'));
    assert.ok(csvRes.text.includes(studentHandleA));
    assert.ok(csvRes.text.includes('"\'=SUM(1,1) Student A"'));

    const logsRes = await reqJson(app, env, '/api/v1/console/audit-logs', { headers: ownerAuth });
    assert.equal(logsRes.res.status, 200);
    const serializedLogs = JSON.stringify(logsRes.json.logs);
    assert.ok(!serializedLogs.includes(rawKey1));
    assert.ok(!serializedLogs.includes(rawKey2));
  } finally {
    d1.close();
  }
});

test('public website artwork publishes, serves and restores through the console', async () => {
  resetRateLimitsForTests();
  const db = createNodeD1Database(':memory:');
  const env = createTestEnv(db);
  const app = createApp({ memoryStorage: new Map() });
  const headers={Authorization:bearer({uid:'publisher',email:env.OWNER_BOOTSTRAP_EMAIL,emailVerified:true})};
  const source='/brand/anniversary-one.webp';
  try {
    applyMigrationsToD1(db, MIGRATIONS_DIR);
    await reqJson(app,env,'/api/v1/console/auth/bootstrap',{method:'POST',headers});
    const form=new FormData();
    form.set('source',source); form.set('alt','Anniversary artwork');
    form.set('image', new Blob([PNG_MAGIC],{type:'image/png'}),'anniversary.png');
    const published=await reqJson(app,env,'/api/v1/console/cms/image',{method:'POST',headers,body:form});
    assert.equal(published.res.status,200,published.text);
    const index=await reqJson(app,env,'/api/v1/public/site-images');
    assert.equal(index.json.images[0].source,source);
    const url='/api/v1/public/site-images/'+index.json.images[0].asset_id;
    const image=await app.request('http://localhost'+url,{},env);
    assert.equal(image.headers.get('Content-Type'),'image/png');
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()),PNG_MAGIC);
    const restored=await reqJson(app,env,'/api/v1/console/cms/image/restore',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({source})});
    assert.equal(restored.res.status,200);
    assert.equal((await reqJson(app,env,url)).res.status,404);
  } finally { db.close(); }
});

test('anniversary order placement, staff confirmation, QR card, revocation and IST expiry',async t=>{
  resetRateLimitsForTests();
  const {OPEN,CLOSE,EXPIRY}=await import('../.test-dist/routes/offers.js');
  const {default: QR}=await import('qrcode');
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-29T12:00:00+05:30')});
  const db=createNodeD1Database(':memory:');
  const app=createApp({memoryStorage:new Map()});
  const env=createTestEnv(db,{PUBLIC_SITE_URL:'https://studio.example.com'});
  function call(path,actor,body){
    const headers={'Content-Type':'application/json'};
    if(actor) headers.Authorization=bearer({uid:actor,email:actor==='owner'?env.OWNER_BOOTSTRAP_EMAIL:actor+'@example.com',emailVerified:actor!=='unverified'});
    return reqJson(app,env,'/api/v1/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  }
  const order={customerName:'Asha & Devi',service:'mobile-app',brief:'Build our customer booking app.',acceptedTerms:true};
  const approval={projectReference:'SIGNED-01',eligibilityReviewed:true};
  try{
    applyMigrationsToD1(db,MIGRATIONS_DIR);
    await call('console/auth/bootstrap','owner',{});
    for(const time of [Date.now(),OPEN-1]){
      t.mock.timers.setTime(time);
      assert.equal((await call('offers/clock')).json.now,time);
      assert.equal((await call('offers/orders','one',order)).res.status,409);
    }
    t.mock.timers.setTime(OPEN);
    assert.equal((await call('offers/orders',null,order)).res.status,401);
    assert.ok((await call('offers/orders','unverified',order)).res.status>=400);
    assert.equal((await call('offers/orders','one',{...order,service:'hosting'})).res.status,400);
    assert.equal((await call('offers/orders','one',{...order,acceptedTerms:false})).res.status,400);
    const first=(await call('offers/orders','one',order)).json.order;
    assert.ok(first.id);assert.equal(first.card,null);
    assert.equal((await call('offers/orders','one',order)).json.order.id,first.id);
    assert.equal((await call('offers/card','one')).res.status,404);
    const second=(await call('offers/orders','two',order)).json.order;
    const third=(await call('offers/orders','three',order)).json.order;
    const fourth=(await call('offers/orders','four',order)).json.order;
    assert.equal((await call('offers/orders','two')).res.status,403);
    assert.ok((await call('offers/orders','owner')).json.orders.some(o=>o.id===first.id && o.email==='one@example.com'));
    const confirm=(id,actor,body)=>call('offers/orders/'+id+'/confirm',actor,body);
    assert.equal((await confirm(first.id,'one',approval)).res.status,403);
    assert.equal((await confirm(first.id,'owner',{...approval,eligibilityReviewed:false})).res.status,400);
    const responses=await Promise.all([confirm(first.id,'owner',approval),confirm(first.id,'owner',approval)]);
    const card=responses[0].json.order.card;
    assert.match(card.cardNumber,/^PM1-[0-9A-F]{32}$/);
    assert.equal(responses[1].json.order.card.cardNumber,card.cardNumber);
    assert.equal((await confirm(second.id,'owner',approval)).res.status,409);
    assert.equal((await call('offers/mine','two')).json.order.card,null);
    const verify=()=>call('offers/verify?ref='+card.cardNumber);
    const checked=await verify();
    assert.equal(checked.json.status,'valid');assert.equal(checked.json.discountPercent,50);
    assert.equal(checked.json.validThrough,'2027-12-05');assert.equal(checked.json.category,'Mobile application');
    assert.ok(!checked.text.includes('Asha') && !checked.text.includes('SIGNED'));
    assert.equal(checked.res.headers.get('cache-control'),'private, no-store');
    const art=await call('offers/card','one');assert.equal(art.res.status,200);
    assert.ok(art.text.includes('Asha &amp; Devi') && art.text.includes(card.cardNumber));
    const qr=await QR.toString('https://studio.example.com/anniversary/verify/#'+card.cardNumber,{type:'svg',errorCorrectionLevel:'M',margin:4,color:{dark:'#123426',light:'#ffffff'}});
    assert.ok(art.text.includes(qr.slice(qr.indexOf('viewBox='))),'card contains QR for this exact verification page and card');
    assert.equal((await call('offers/verify?ref=unknown')).json.status,'invalid');
    t.mock.timers.setTime(CLOSE-1);
    const other=(await confirm(second.id,'owner',{...approval,projectReference:'SIGNED-02'})).json.order.card;
    await confirm(fourth.id,'owner',{...approval,projectReference:'SIGNED-04'});
    t.mock.timers.setTime(CLOSE);
    assert.equal((await call('offers/orders','late',order)).res.status,409);
    assert.equal((await confirm(third.id,'owner',{...approval,projectReference:'SIGNED-03'})).res.status,409);
    assert.equal((await call('offers/orders/'+second.id+'/revoke','owner',{})).res.status,200);
    assert.equal((await call('offers/verify?ref='+other.cardNumber)).json.status,'revoked');
    assert.equal((await call('offers/orders/'+second.id+'/redeem','owner',{})).res.status,409);
    assert.equal((await call('offers/orders/'+fourth.id+'/redeem','owner',{})).res.status,200);
    assert.equal((await call('offers/orders/'+fourth.id+'/redeem','owner',{})).res.status,409);
    t.mock.timers.setTime(EXPIRY-1);assert.equal((await verify()).json.status,'valid');
    t.mock.timers.setTime(EXPIRY);assert.equal((await verify()).json.status,'expired');
    assert.equal((await call('offers/orders/'+first.id+'/redeem','owner',{})).res.status,409);
  } finally{db.close()}
});

test('D1 chunked object storage roundtrip, overwrite cleanup, and Arena/CMS multi-chunk routes', async () => {
  resetRateLimitsForTests();
  const { createStorageAdapter } = await import('../.test-dist/storage/adapter.js');
  const d1 = createNodeD1Database(':memory:');
  const app = createApp();
  const env = createTestEnv(d1, { STORAGE_PROVIDER: 'd1' });

  try {
    applyMigrationsToD1(d1, MIGRATIONS_DIR);
    await seedDatabase(d1);

    // 1. Multi-chunk storage roundtrip (> 768 KB chunk threshold) + overwrite shrinkage + delete cascade
    const storage = createStorageAdapter(env);
    const largePayload = new Uint8Array(1_150_000);
    largePayload.set(PNG_MAGIC, 0);
    for (let i = PNG_MAGIC.length; i < largePayload.length; i += 4093) {
      largePayload[i] = i & 0xff;
    }
    await storage.putObject('test/multi-chunk.png', largePayload, 'image/png');

    const metaRow = await d1
      .prepare('SELECT size_bytes, chunk_count FROM stored_objects WHERE object_key = ?')
      .bind('test/multi-chunk.png')
      .first();
    assert.equal(metaRow.size_bytes, 1_150_000);
    assert.equal(metaRow.chunk_count, 2);

    const loadedLarge = await storage.getObject('test/multi-chunk.png');
    assert.ok(loadedLarge);
    assert.equal(loadedLarge.contentType, 'image/png');
    assert.deepEqual(loadedLarge.bytes, largePayload);

    // Overwriting with smaller 1-chunk payload deletes stale second chunk
    await storage.putObject('test/multi-chunk.png', PNG_MAGIC, 'image/png');
    const chunkCntAfterOverwrite = await d1
      .prepare('SELECT COUNT(*) AS cnt FROM stored_object_chunks WHERE object_key = ?')
      .bind('test/multi-chunk.png')
      .first();
    assert.equal(chunkCntAfterOverwrite.cnt, 1);

    await storage.deleteObject('test/multi-chunk.png');
    assert.equal(await storage.getObject('test/multi-chunk.png'), null);
    assert.equal(
      (await d1.prepare('SELECT COUNT(*) AS cnt FROM stored_object_chunks WHERE object_key = ?').bind('test/multi-chunk.png').first()).cnt,
      0
    );

    // 2. End-to-end Arena multi-chunk artwork upload & download through Worker HTTP routes
    const entrantAuth = {
      Authorization: bearer({ uid: 'uid-d1-entrant', email: 'entrant-d1@example.com', emailVerified: true, fullName: 'D1 Entrant' }),
    };
    const arenaReg = await reqJson(app, env, '/api/v1/arena/register', {
      method: 'POST',
      headers: { ...entrantAuth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: 'arena-poster-lab',
        fullName: 'D1 Entrant',
        participantType: 'Student',
        rulesAccepted: true,
        humanOnlyAccepted: true,
      }),
    });
    assert.equal(arenaReg.res.status, 201);

    const submitForm = new FormData();
    submitForm.set('registrationId', arenaReg.json.registration.id);
    submitForm.set('title', 'D1 Stored Poster');
    submitForm.set('description', 'Handcrafted typography poster');
    submitForm.set('toolsUsed', 'Figma, Affinity');
    submitForm.set('originalityConfirmed', 'true');
    submitForm.set('humanCreatedConfirmed', 'true');
    submitForm.set('file', new File([largePayload], 'poster.png', { type: 'image/png' }));

    const submitRes = await app.request(
      'http://localhost/api/v1/arena/submit',
      { method: 'POST', headers: entrantAuth, body: submitForm },
      env
    );
    assert.equal(submitRes.status, 201);
    const submitJson = await submitRes.json();

    const downloaded = await app.request(
      `http://localhost/api/v1/arena/submissions/${submitJson.submissionId}/file`,
      { headers: entrantAuth },
      env
    );
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.headers.get('Content-Type'), 'image/png');
    assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), largePayload);
  } finally {
    d1.close();
  }
});

test('Resend @resend.dev sandbox guard keeps external recipients captured_local while sending studio alerts', async () => {
  resetRateLimitsForTests();
  const { enqueueAndDispatchEmail } = await import('../.test-dist/notifications/service.js');
  const d1 = createNodeD1Database(':memory:');
  const app = createApp({ memoryStorage: new Map() });
  const env = createTestEnv(d1, {
    ENVIRONMENT: 'production',
    RESEND_API_KEY: 're_test_sandbox_key',
    EMAIL_FROM: 'PixelMint Studio MVS <onboarding@resend.dev>',
    OFFICIAL_STUDIO_EMAIL: 'pixelmintstudiomvs@gmail.com',
  });

  const originalFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = async (url, init) => {
    fetchCalls.push({ url: String(url), init });
    return new Response(JSON.stringify({ id: 're_msg_studio_1' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    applyMigrationsToD1(d1, MIGRATIONS_DIR);

    // Bootstrap owner account under staging test auth for HTTP outbox retry verification.
    const adminAuth = {
      Authorization: bearer({ uid: 'uid-owner', email: 'owner@pixelmintstudiomvs.com', emailVerified: true, fullName: 'Owner' }),
    };
    const bootstrapRes = await reqJson(app, { ...env, ENVIRONMENT: 'staging' }, '/api/v1/console/auth/bootstrap', {
      method: 'POST',
      headers: adminAuth,
    });
    assert.equal(bootstrapRes.res.status, 201);
    const ts = new Date().toISOString();

    // 1. External member welcome via @resend.dev -> captured_local without calling Resend API
    const externalRes = await enqueueAndDispatchEmail(env, d1, {
      idempotencyKey: 'resend-guard-external-1',
      recipientEmail: 'member@gmail.com',
      recipientType: 'entrant',
      programme: 'arena',
      templateName: 'arena_welcome',
      subject: 'Welcome',
      htmlBody: '<p>Welcome</p>',
      textBody: 'Welcome',
      replyTo: 'pixelmintstudiomvs@gmail.com',
    });
    assert.equal(externalRes.status, 'captured_local');
    assert.equal(fetchCalls.length, 0);

    // 2. Studio alert to pixelmintstudiomvs@gmail.com (even with client replyTo) -> dispatches live via Resend
    const studioRes = await enqueueAndDispatchEmail(env, d1, {
      idempotencyKey: 'resend-guard-studio-1',
      recipientEmail: 'pixelmintstudiomvs@gmail.com',
      recipientType: 'studio_admin',
      programme: 'studio',
      templateName: 'studio_admin_contact_inquiry',
      subject: 'New Contact Inquiry',
      htmlBody: '<p>Inquiry</p>',
      textBody: 'Inquiry',
      replyTo: 'client@gmail.com',
    });
    assert.equal(studioRes.status, 'sent');
    assert.equal(fetchCalls.length, 1);

    // 3. Retrying a historical failed external outbox entry transitions it to captured_local and clears last_error
    await d1
      .prepare(
        `INSERT INTO email_outbox
         (id, idempotency_key, recipient_email, recipient_type, programme, template_name, subject, html_body, text_body, reply_to, status, attempts, last_error, created_at, updated_at)
         VALUES ('outbox-failed-ext', 'retry-ext-1', 'entrant@gmail.com', 'entrant', 'arena', 'arena_welcome', 'Welcome', '<p>Hi</p>', 'Hi', 'pixelmintstudiomvs@gmail.com', 'failed', 10, 'API key is invalid', ?, ?)`
      )
      .bind(ts, ts)
      .run();

    const retryRes = await reqJson(
      app,
      { ...env, ENVIRONMENT: 'staging' },
      '/api/v1/console/emails/outbox/outbox-failed-ext/retry',
      { method: 'POST', headers: adminAuth }
    );
    assert.equal(retryRes.res.status, 200);
    assert.equal(retryRes.json.status, 'captured_local');
    const updatedRow = await d1
      .prepare('SELECT status, last_error FROM email_outbox WHERE id = ?')
      .bind('outbox-failed-ext')
      .first();
    assert.equal(updatedRow.status, 'captured_local');
    assert.equal(updatedRow.last_error, null);
  } finally {
    globalThis.fetch = originalFetch;
    d1.close();
  }
});
