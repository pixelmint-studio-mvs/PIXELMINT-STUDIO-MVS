import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../.test-dist/index.js';
import { resetRateLimitsForTests } from '../.test-dist/security/middleware.js';
import { seedDatabase } from '../scripts/seed.mjs';
import { applyMigrationsToD1, createNodeD1Database } from './d1-shim.mjs';

process.env.NODE_ENV = 'test';

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '..', 'migrations');
const PDF_BYTES = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

function authHeader(claims) {
  return { Authorization: `Bearer test-token:${JSON.stringify(claims)}` };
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

test('Phase 7 full E2E QA: Society lifecycle, Arena lifecycle, Contact/CMS & CORS privacy boundaries', async () => {
  resetRateLimitsForTests();
  const d1 = createNodeD1Database(':memory:');
  const memoryStorage = new Map();
  const app = createApp({ memoryStorage });
  const env = {
    DB: d1,
    ENVIRONMENT: 'staging',
    STORAGE_PROVIDER: 'memory',
    ALLOWED_ORIGINS: 'https://pixelmintstudiomvs.com,https://console.pixelmintstudiomvs.com',
    FIREBASE_PROJECT_ID: 'pixelmint-studio-mvs',
    PUBLIC_VERIFY_BASE_URL: 'https://pixelmintstudiomvs.com/society/verify/',
    ACCESS_KEY_PEPPER: 'phase7-qa-pepper-0123456789abcdef0123456789',
    OWNER_BOOTSTRAP_EMAIL: 'owner@pixelmintstudiomvs.com',
    SKIP_TURNSTILE_IN_TEST: 'true',
  };

  try {
    applyMigrationsToD1(d1, MIGRATIONS_DIR);
    await seedDatabase(d1);

    // Owner bootstrap + scoped staff invite
    const ownerHeaders = authHeader({
      uid: 'uid-owner',
      email: 'owner@pixelmintstudiomvs.com',
      emailVerified: true,
      fullName: 'Studio Owner',
    });
    assert.equal(
      (await reqJson(app, env, '/api/v1/console/auth/bootstrap', { method: 'POST', headers: ownerHeaders })).res.status,
      201
    );
    assert.equal(
      (
        await reqJson(app, env, '/api/v1/console/admins/invite', {
          method: 'POST',
          headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'reviewer@pixelmintstudiomvs.com',
            fullName: 'Society Reviewer',
            roles: ['SOCIETY_REVIEWER'],
          }),
        })
      ).res.status,
      201
    );
    assert.equal(
      (
        await reqJson(app, env, '/api/v1/console/admins/invite', {
          method: 'POST',
          headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'moderator@pixelmintstudiomvs.com',
            fullName: 'Arena Moderator',
            roles: ['ARENA_MODERATOR'],
          }),
        })
      ).res.status,
      201
    );

    const reviewerHeaders = authHeader({
      uid: 'uid-reviewer',
      email: 'reviewer@pixelmintstudiomvs.com',
      emailVerified: true,
    });
    const modHeaders = authHeader({
      uid: 'uid-mod',
      email: 'moderator@pixelmintstudiomvs.com',
      emailVerified: true,
    });

    // ---------------- JOURNEY 1: COMPLETE SOCIETY LIFECYCLE ----------------
    const coursesPub = await reqJson(app, env, '/api/v1/public/society/courses');
    assert.equal(coursesPub.res.status, 200);
    assert.ok(coursesPub.json.courses.some((c) => c.id === 'figma'));

    const studentHeaders = authHeader({
      uid: 'uid-qa-student',
      email: 'qa.student@example.com',
      emailVerified: true,
      fullName: 'QA Student',
    });
    const applyRes = await reqJson(app, env, '/api/v1/society/applications', {
      method: 'POST',
      headers: { ...studentHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cohortId: 'alpha-figma',
        fullName: 'QA Student',
        city: 'Chennai',
        institution: 'Design Dept',
        consentAccepted: true,
        honestyAccepted: true,
      }),
    });
    assert.equal(applyRes.res.status, 201);
    const enrollmentId = applyRes.json.enrollment.id;
    const studentHandle = applyRes.json.enrollment.student_handle;
    assert.match(studentHandle, /^stu-[a-z2-9]{5}@pms$/);

    // Upload document + reviewer approves document
    const docFd = new FormData();
    docFd.set('file', new File([PDF_BYTES], 'portfolio.pdf', { type: 'application/pdf' }));
    const docUp = await app.request(
      `http://localhost/api/v1/society/applications/${enrollmentId}/documents`,
      { method: 'POST', headers: studentHeaders, body: docFd },
      env
    );
    assert.equal(docUp.status, 201);
    const { documentId } = await docUp.json();
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/society/documents/${documentId}/review`, {
          method: 'POST',
          headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ reviewStatus: 'approved' }),
        })
      ).res.status,
      200
    );

    // Exam start -> save -> finish
    const examStart = await reqJson(app, env, '/api/v1/society/exam/start', {
      method: 'POST',
      headers: { ...studentHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId }),
    });
    assert.equal(examStart.res.status, 201);
    assert.equal(examStart.json.questions.length, 30);

    for (let i = 0; i < 5; i += 1) {
      await reqJson(app, env, '/api/v1/society/exam/save', {
        method: 'POST',
        headers: { ...studentHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId: examStart.json.attemptId,
          questionId: examStart.json.questions[i].id,
          selectedIndex: 0,
        }),
      });
    }
    const finishRes = await reqJson(app, env, '/api/v1/society/exam/finish', {
      method: 'POST',
      headers: { ...studentHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ attemptId: examStart.json.attemptId }),
    });
    assert.equal(finishRes.res.status, 200);
    assert.equal(typeof finishRes.json.scorePct, 'number');

    // Reviewer approves & enrolls + issues CSPRNG key
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/society/enrollments/${enrollmentId}/status`, {
          method: 'PATCH',
          headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'Approved', reviewNotes: 'Strong application' }),
        })
      ).res.status,
      200
    );
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/society/enrollments/${enrollmentId}/status`, {
          method: 'PATCH',
          headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'Enrolled' }),
        })
      ).res.status,
      200
    );

    const keyIssue = await reqJson(app, env, '/api/v1/console/society/keys/issue', {
      method: 'POST',
      headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId }),
    });
    assert.equal(keyIssue.res.status, 201);
    assert.equal(
      (
        await reqJson(app, env, '/api/v1/society/keys/verify', {
          method: 'POST',
          headers: { ...studentHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ enrollmentId, accessKey: keyIssue.json.rawKey }),
        })
      ).res.status,
      200
    );

    // Student completes all lessons + assessments -> Reviewer approves -> Cert issued -> PDF + QR verify
    const portalRes = await reqJson(app, env, `/api/v1/society/portal/${enrollmentId}`, {
      headers: studentHeaders,
    });
    assert.equal(portalRes.res.status, 200);
    assert.equal(portalRes.json.enrollment.studentHandle, studentHandle);
    for (const lesson of portalRes.json.lessons) {
      assert.equal(
        (
          await reqJson(app, env, `/api/v1/society/portal/${enrollmentId}/progress`, {
            method: 'POST',
            headers: { ...studentHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({ lessonId: lesson.id, completed: true }),
          })
        ).res.status,
        200
      );
    }
    for (const assn of portalRes.json.assessments) {
      assert.equal(
        (
          await reqJson(app, env, `/api/v1/society/portal/${enrollmentId}/assessments/${assn.id}`, {
            method: 'POST',
            headers: { ...studentHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({ projectUrl: 'https://example.com/figma-work', notes: 'Complete design system' }),
          })
        ).res.status,
        200
      );
    }

    const detail = await reqJson(app, env, `/api/v1/console/society/enrollments/${enrollmentId}`, {
      headers: reviewerHeaders,
    });
    for (const sub of detail.json.assessmentSubmissions) {
      assert.equal(
        (
          await reqJson(app, env, `/api/v1/console/society/assessments/${sub.id}/review`, {
            method: 'POST',
            headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({ reviewStatus: 'approved', feedback: 'Approved' }),
          })
        ).res.status,
        200
      );
    }

    const certRes = await reqJson(app, env, '/api/v1/console/society/certificates/issue', {
      method: 'POST',
      headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId }),
    });
    assert.equal(certRes.res.status, 201);

    const meAfter = await reqJson(app, env, '/api/v1/society/me', { headers: studentHeaders });
    const unreadNotif = meAfter.json.notifications.find((n) => !n.read_at);
    assert.ok(unreadNotif);
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/society/notifications/${unreadNotif.id}/read`, {
          method: 'POST',
          headers: studentHeaders,
        })
      ).res.status,
      200
    );

    const pdf = await app.request(
      `http://localhost/api/v1/society/certificates/${certRes.json.certificateId}/pdf`,
      { headers: studentHeaders },
      env
    );
    assert.equal(pdf.status, 200);
    assert.ok((await pdf.text()).startsWith('%PDF-1.4'));

    const verifyValid = await reqJson(
      app,
      env,
      `/api/v1/public/society/verify?ref=${certRes.json.certificateNumber}`
    );
    assert.equal(verifyValid.json.status, 'Valid');
    assert.equal(verifyValid.json.holderName, 'QA Student');

    // Revoke & Reissue lifecycle
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/society/certificates/${certRes.json.certificateId}/revoke`, {
          method: 'POST',
          headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Name correction' }),
        })
      ).res.status,
      200
    );
    const verifyRevoked = await reqJson(
      app,
      env,
      `/api/v1/public/society/verify?ref=${certRes.json.certificateNumber}`
    );
    assert.equal(verifyRevoked.json.status, 'Revoked');
    assert.equal(verifyRevoked.json.holderName, undefined);

    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/society/certificates/${certRes.json.certificateId}/reissue`, {
          method: 'POST',
          headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ holderName: 'QA Student Corrected' }),
        })
      ).res.status,
      200
    );
    const verifyReissued = await reqJson(
      app,
      env,
      `/api/v1/public/society/verify?ref=${certRes.json.certificateNumber}`
    );
    assert.equal(verifyReissued.json.status, 'Valid');
    assert.equal(verifyReissued.json.holderName, 'QA Student Corrected');

    // ---------------- JOURNEY 2: COMPLETE ARENA LIFECYCLE ----------------
    const entrantHeaders = authHeader({
      uid: 'uid-qa-entrant',
      email: 'qa.entrant@example.com',
      emailVerified: true,
      fullName: 'QA Entrant',
    });
    const arenaReg = await reqJson(app, env, '/api/v1/arena/register', {
      method: 'POST',
      headers: { ...entrantHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        challengeId: 'arena-poster-lab',
        fullName: 'QA Entrant',
        participantType: 'Designer',
        rulesAccepted: true,
        disclosureAccepted: true,
      }),
    });
    assert.equal(arenaReg.res.status, 201);
    const arenaHandle = arenaReg.json.registration.arenaHandle;
    assert.match(arenaHandle, /^arena-[a-z2-9]{5}@pms$/);

    const artFd = new FormData();
    artFd.set('registrationId', arenaReg.json.registration.id);
    artFd.set('title', 'Monsoon Poster');
    artFd.set('description', 'Typographic print study');
    artFd.set('aiDisclosure', 'Concept composition exploration');
    artFd.set('originalityConfirmed', 'true');
    artFd.set('galleryPermission', 'true');
    artFd.set('displayCredit', 'QA Studio');
    artFd.set('file', new File([WEBP_BYTES], 'poster.webp', { type: 'image/webp' }));
    const artSubmit = await app.request(
      'http://localhost/api/v1/arena/submit',
      { method: 'POST', headers: entrantHeaders, body: artFd },
      env
    );
    assert.equal(artSubmit.status, 201);
    const { submissionId } = await artSubmit.json();

    assert.equal((await reqJson(app, env, '/api/v1/public/arena/gallery')).json.items.length, 0);
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/arena/submissions/${submissionId}/moderate`, {
          method: 'POST',
          headers: { ...modHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'approve', notes: 'Great typography' }),
        })
      ).res.status,
      200
    );
    assert.equal(
      (
        await reqJson(app, env, '/api/v1/console/arena/results', {
          method: 'POST',
          headers: { ...modHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            submissionId,
            placementLabel: '1st Place',
            awardCategory: 'Editorial Poster',
            published: true,
          }),
        })
      ).res.status,
      200
    );

    const pubGallery = await reqJson(app, env, '/api/v1/public/arena/gallery');
    assert.equal(pubGallery.json.items.length, 1);
    assert.equal(pubGallery.json.items[0].creatorHandle, arenaHandle);
    assert.equal(JSON.stringify(pubGallery.json).includes('qa.entrant@example.com'), false);

    const pubResults = await reqJson(app, env, '/api/v1/public/arena/results');
    assert.equal(pubResults.json.results.length, 1);
    assert.equal(pubResults.json.results[0].placementLabel, '1st Place');
    assert.equal(pubResults.json.results[0].creatorHandle, arenaHandle);

    // ---------------- JOURNEY 3: CONTACT & PRODUCTION CORS BOUNDARY ----------------
    const contactRes = await reqJson(app, env, '/api/v1/public/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Client Inquiry',
        email: 'client@example.com',
        message: 'Website and identity system',
      }),
    });
    assert.equal(contactRes.res.status, 201);

    const corsBad = await app.request(
      'http://localhost/api/v1/public/content',
      { headers: { Origin: 'https://evil-phish.example.com' } },
      { ...env, ENVIRONMENT: 'production' }
    );
    assert.equal(corsBad.status, 403);

    const corsGood = await app.request(
      'http://localhost/api/v1/public/content',
      { headers: { Origin: 'https://pixelmintstudiomvs.com' } },
      { ...env, ENVIRONMENT: 'production' }
    );
    assert.equal(corsGood.status, 200);
    assert.equal(corsGood.headers.get('access-control-allow-origin'), 'https://pixelmintstudiomvs.com');
  } finally {
    d1.close();
  }
});
