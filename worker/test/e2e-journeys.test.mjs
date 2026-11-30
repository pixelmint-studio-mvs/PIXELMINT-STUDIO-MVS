import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../.test-dist/index.js';
import { maybeAutoIssueCertificate } from '../.test-dist/certificates/auto-issue.js';
import { sealTalentPayloadWithPublicJwk } from '../.test-dist/lib/talent-crypto.js';
import { enqueueAndDispatchEmail, resolveVerifiedSenderAddress } from '../.test-dist/notifications/service.js';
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
      (
        await reqJson(app, env, '/api/v1/console/auth/bootstrap', {
          method: 'POST',
          headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ turnstileToken: 'valid-turnstile-token-value' }),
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
    let autoCert = null;
    for (const sub of detail.json.assessmentSubmissions) {
      const revRes = await reqJson(app, env, `/api/v1/console/society/assessments/${sub.id}/review`, {
        method: 'POST',
        headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewStatus: 'approved', feedback: 'Approved' }),
      });
      assert.equal(revRes.res.status, 200);
      if (revRes.json.autoCertified) {
        autoCert = revRes.json.certificate;
      }
    }
    assert.ok(autoCert && autoCert.certificate_number, 'Completing final requirement must automatically issue certificate');
    assert.equal(autoCert.auto_issued, 1);

    // Confirm duplicate manual issue is strictly prevented (zero-race unique certificate per enrollment)
    const dupCertAttempt = await reqJson(app, env, '/api/v1/console/society/certificates/issue', {
      method: 'POST',
      headers: { ...reviewerHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentId }),
    });
    assert.equal(dupCertAttempt.res.status, 409);

    const certRes = {
      json: {
        certificateId: autoCert.id,
        certificateNumber: autoCert.certificate_number,
      },
    };

    // Confirm nextAction on /society/me now reflects graduated Certificate Issued state
    const meAfter = await reqJson(app, env, '/api/v1/society/me', { headers: studentHeaders });
    assert.equal(meAfter.json.summary.admitted, true);
    assert.equal(meAfter.json.enrollments[0].status, 'Certificate Issued');
    assert.equal(meAfter.json.enrollments[0].nextAction.stateLabel, 'Certificate Valid');

    // Cross-student IDOR verification: second student CANNOT view portal, PDF, or recover keys for enrollmentId
    const secondStudentHeaders = authHeader({
      uid: 'uid-second-student',
      email: 'second.student@example.com',
      emailVerified: true,
      fullName: 'Second Student',
    });
    assert.equal(
      (await reqJson(app, env, `/api/v1/society/portal/${enrollmentId}`, { headers: secondStudentHeaders })).res.status,
      404
    );
    assert.equal(
      (
        await reqJson(app, env, '/api/v1/society/keys/recover', {
          method: 'POST',
          headers: { ...secondStudentHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ enrollmentId }),
        })
      ).res.status,
      404
    );
    assert.equal(
      (await reqJson(app, env, `/api/v1/society/certificates/${certRes.json.certificateId}/pdf`, { headers: secondStudentHeaders })).res.status,
      403
    );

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
        humanOnlyAccepted: true,
      }),
    });
    assert.equal(arenaReg.res.status, 201);
    const arenaHandle = arenaReg.json.registration.arenaHandle;
    assert.match(arenaHandle, /^arena-[a-z2-9]{5}@pms$/);

    // Save draft first, then replace with final human-created submission
    const draftFd = new FormData();
    draftFd.set('registrationId', arenaReg.json.registration.id);
    draftFd.set('title', 'Monsoon Poster Draft');
    draftFd.set('description', 'Hand-drawn grid study');
    draftFd.set('toolsUsed', 'Figma & Affinity Designer');
    draftFd.set('licensedAssetsDisclosure', 'Space Grotesk OFL');
    draftFd.set('submissionState', 'draft');
    draftFd.set('originalityConfirmed', 'true');
    draftFd.set('humanCreatedConfirmed', 'true');
    draftFd.set('galleryPermission', 'true');
    draftFd.set('displayCredit', 'QA Studio');
    draftFd.set('file', new File([WEBP_BYTES], 'poster-draft.webp', { type: 'image/webp' }));
    const draftRes = await app.request(
      'http://localhost/api/v1/arena/submit',
      { method: 'POST', headers: entrantHeaders, body: draftFd },
      env
    );
    assert.equal(draftRes.status, 201);
    const draftJson = await draftRes.json();
    assert.equal(draftJson.submissionState, 'draft');

    // Issue 3 Regression: draft with galleryPermission=true must NOT appear in Console queue, moderation, public gallery/media, or results!
    const modQueueDuringDraft = await reqJson(app, env, '/api/v1/console/arena/submissions', { headers: modHeaders });
    assert.equal(modQueueDuringDraft.json.submissions.length, 0);
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/arena/submissions/${draftJson.submissionId}/moderate`, {
          method: 'POST',
          headers: { ...modHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision: 'approve' }),
        })
      ).res.status,
      409
    );
    assert.equal(
      (
        await app.request(
          `http://localhost/api/v1/arena/submissions/${draftJson.submissionId}/file`,
          { headers: modHeaders },
          env
        )
      ).status,
      403
    );
    assert.equal((await reqJson(app, env, `/api/v1/public/arena/media/${draftJson.submissionId}`)).res.status, 404);
    assert.equal((await reqJson(app, env, '/api/v1/public/arena/gallery')).json.items.length, 0);

    // Issue 4 Regression: missing explicit humanCreatedConfirmed is rejected
    const missingHumanFd = new FormData();
    missingHumanFd.set('registrationId', arenaReg.json.registration.id);
    missingHumanFd.set('title', 'Missing Human Pledge');
    missingHumanFd.set('description', 'Test');
    missingHumanFd.set('aiDisclosure', 'Figma');
    missingHumanFd.set('originalityConfirmed', 'true');
    missingHumanFd.set('submissionState', 'submitted');
    missingHumanFd.set('file', new File([WEBP_BYTES], 'poster.webp', { type: 'image/webp' }));
    const missingHumanRes = await app.request(
      'http://localhost/api/v1/arena/submit',
      { method: 'POST', headers: entrantHeaders, body: missingHumanFd },
      env
    );
    assert.equal(missingHumanRes.status, 400);

    const artFd = new FormData();
    artFd.set('registrationId', arenaReg.json.registration.id);
    artFd.set('title', 'Monsoon Poster');
    artFd.set('description', 'Typographic print study crafted in Figma and Inkscape');
    artFd.set('toolsUsed', 'Figma & Inkscape (100% human)');
    artFd.set('licensedAssetsDisclosure', 'None — original hand lettering');
    artFd.set('submissionState', 'submitted');
    artFd.set('originalityConfirmed', 'true');
    artFd.set('humanCreatedConfirmed', 'true');
    artFd.set('galleryPermission', 'true');
    artFd.set('displayCredit', 'QA Studio');
    artFd.set('file', new File([WEBP_BYTES], 'poster.webp', { type: 'image/webp' }));
    const artSubmit = await app.request(
      'http://localhost/api/v1/arena/submit',
      { method: 'POST', headers: entrantHeaders, body: artFd },
      env
    );
    assert.equal(artSubmit.status, 200);
    const { submissionId, submissionVersion } = await artSubmit.json();
    assert.equal(submissionVersion, 2);

    // Moderator requests changes with rubric scores + private jury notes (must NEVER leak to entrant)
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/arena/submissions/${submissionId}/moderate`, {
          method: 'POST',
          headers: { ...modHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision: 'request_changes',
            entrantFeedback: 'Increase subheadline hierarchy contrast',
            juryPrivateNotes: 'INTERNAL-JURY-SECRET-NOTE',
            rubricBreakdown: { concept: 26, typography: 20, craft: 22, clarity: 16 },
          }),
        })
      ).res.status,
      200
    );

    const entrantMeMid = await reqJson(app, env, '/api/v1/arena/me', { headers: entrantHeaders });
    assert.equal(entrantMeMid.res.status, 200);
    assert.equal(JSON.stringify(entrantMeMid.json).includes('INTERNAL-JURY-SECRET-NOTE'), false);
    assert.equal(entrantMeMid.json.reviews[0].notes, 'Increase subheadline hierarchy contrast');

    // Entrant submits appeal -> Moderator resolves -> approves
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/arena/submissions/${submissionId}/appeal`, {
          method: 'POST',
          headers: { ...entrantHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ appealNote: 'Uploaded contrast proof and kerning notes' }),
        })
      ).res.status,
      200
    );
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/arena/submissions/${submissionId}/appeal`, {
          method: 'PATCH',
          headers: { ...modHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ appealStatus: 'resolved', appealResponse: 'Contrast proof verified' }),
        })
      ).res.status,
      200
    );

    assert.equal((await reqJson(app, env, '/api/v1/public/arena/gallery')).json.items.length, 0);
    assert.equal(
      (
        await reqJson(app, env, `/api/v1/console/arena/submissions/${submissionId}/moderate`, {
          method: 'POST',
          headers: { ...modHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision: 'approve',
            entrantFeedback: 'Great typography & approved for gallery',
            rubricBreakdown: { concept: 28, typography: 24, craft: 24, clarity: 19 },
          }),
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

    // ---------------- JOURNEY 4: OUTBOX TEMPLATES, DEDUP, REPLY-TO & SIGNED WEBHOOKS ----------------
    assert.equal(resolveVerifiedSenderAddress(env), null, 'Unconfigured sender must never invent placeholder domain');

    const outboxRes = await reqJson(app, env, '/api/v1/console/emails/outbox', { headers: ownerHeaders });
    assert.equal(outboxRes.res.status, 200);
    const entries = outboxRes.json.entries;
    assert.ok(entries.some((e) => e.template_name === 'society_application_receipt' && e.html_body.includes('<!DOCTYPE html>') && e.text_body.length > 20));
    assert.ok(entries.some((e) => e.template_name === 'society_welcome' && e.reply_to === 'pixelmintstudiomvs@gmail.com'));
    assert.ok(entries.some((e) => e.template_name === 'society_certificate_issued'));
    assert.ok(entries.some((e) => e.template_name === 'arena_welcome' && e.html_body.includes(arenaHandle)));
    assert.ok(entries.some((e) => e.template_name === 'arena_moderation_update' && !e.html_body.includes('INTERNAL-JURY-SECRET-NOTE')));
    assert.ok(entries.some((e) => e.template_name === 'studio_admin_contact_inquiry' && !e.text_body.includes('client@example.com')));

    const receipt = entries.find(entry => entry.template_name === 'client_inquiry_receipt');
    assert.ok(receipt);
    assert.equal(receipt.reply_to, 'pixelmintstudiomvs@gmail.com');
    assert.match(receipt.html_body, /PixelMint Studio MVS/i);
    assert.match(receipt.text_body, /PixelMint Studio MVS/i);

    // Idempotent deduplication check
    const firstEnqueue = await enqueueAndDispatchEmail(env, d1, {
      idempotencyKey: 'dedup-check-key-1',
      recipientEmail: 'qa.student@example.com',
      recipientType: 'student',
      programme: 'society',
      templateName: 'dedup_test',
      subject: 'Dedup test',
      htmlBody: '<p>Test</p>',
      textBody: 'Test',
    });
    assert.equal(firstEnqueue.deduplicated, false);
    const secondEnqueue = await enqueueAndDispatchEmail(env, d1, {
      idempotencyKey: 'dedup-check-key-1',
      recipientEmail: 'qa.student@example.com',
      recipientType: 'student',
      programme: 'society',
      templateName: 'dedup_test',
      subject: 'Dedup test',
      htmlBody: '<p>Test</p>',
      textBody: 'Test',
    });
    assert.equal(secondEnqueue.deduplicated, true);

    // Webhook signature verification & replay deduplication
    const webhookSecret = 'whsec_' + Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
    await d1
      .prepare("UPDATE email_outbox SET provider_message_id = 're_msg_test_1', status = 'sent' WHERE id = ?")
      .bind(firstEnqueue.outboxId)
      .run();

    const webhookBody = JSON.stringify({
      type: 'email.delivered',
      data: { email_id: 're_msg_test_1' },
    });
    const svixId = 'msg_webhook_evt_1';
    const svixTs = String(Math.floor(Date.now() / 1000));
    const secretBytes = Buffer.from('0123456789abcdef0123456789abcdef');
    const sigB64 = crypto
      .createHmac('sha256', secretBytes)
      .update(`${svixId}.${svixTs}.${webhookBody}`)
      .digest('base64');

    const envWithWebhook = { ...env, RESEND_WEBHOOK_SECRET: webhookSecret };
    const badSigRes = await app.request(
      'http://localhost/api/v1/webhooks/email',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': svixId,
          'svix-timestamp': svixTs,
          'svix-signature': 'v1,invalidsignature',
        },
        body: webhookBody,
      },
      envWithWebhook
    );
    assert.equal(badSigRes.status, 401);

    const goodSigRes = await app.request(
      'http://localhost/api/v1/webhooks/email',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': svixId,
          'svix-timestamp': svixTs,
          'svix-signature': `v1,${sigB64}`,
        },
        body: webhookBody,
      },
      envWithWebhook
    );
    assert.equal(goodSigRes.status, 200);
    const goodSigJson = await goodSigRes.json();
    assert.equal(goodSigJson.deduplicated, false);
    assert.equal(goodSigJson.outboxStatus, 'delivered');

    const replaySigRes = await app.request(
      'http://localhost/api/v1/webhooks/email',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'svix-id': svixId,
          'svix-timestamp': svixTs,
          'svix-signature': `v1,${sigB64}`,
        },
        body: webhookBody,
      },
      envWithWebhook
    );
    assert.equal(replaySigRes.status, 200);
    assert.equal((await replaySigRes.json()).deduplicated, true);
  } finally {
    d1.close();
  }
});

test('Review Regression Suite: Encrypted Talent, Turnstile, Arena Deadlines, Atomic Cert Recovery & Private Live Links', async () => {
  resetRateLimitsForTests();
  const d1 = createNodeD1Database(':memory:');
  const memoryStorage = new Map();
  const app = createApp({ memoryStorage });

  const keyPair = await crypto.webcrypto.subtle.generateKey(
    { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['encrypt', 'decrypt']
  );
  const privJwk = await crypto.webcrypto.subtle.exportKey('jwk', keyPair.privateKey);
  privJwk.kid = 'pm-test-talent-v1';

  const env = {
    DB: d1,
    ENVIRONMENT: 'staging',
    STORAGE_PROVIDER: 'memory',
    ALLOWED_ORIGINS: 'https://pixelmintstudiomvs.com,https://console.pixelmintstudiomvs.com',
    FIREBASE_PROJECT_ID: 'pixelmint-studio-mvs',
    PUBLIC_VERIFY_BASE_URL: 'https://pixelmintstudiomvs.com/society/verify/',
    ACCESS_KEY_PEPPER: 'regression-pepper-0123456789abcdef0123456789',
    OWNER_BOOTSTRAP_EMAIL: 'owner@pixelmintstudiomvs.com',
    TALENT_INBOX_PRIVATE_KEY: JSON.stringify(privJwk),
    TURNSTILE_SECRET_KEY: 'turnstile-test-secret',
    SKIP_TURNSTILE_IN_TEST: 'false',
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('challenges.cloudflare.com/turnstile/v0/siteverify')) {
      const bodyStr = String(init?.body ?? '');
      const isValid = bodyStr.includes('valid-turnstile-token-value');
      return new Response(JSON.stringify({ success: isValid }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return origFetch(url, init);
  };

  try {
    applyMigrationsToD1(d1, MIGRATIONS_DIR);
    await seedDatabase(d1);

    const ownerHeaders = authHeader({
      uid: 'uid-reg-owner',
      email: 'owner@pixelmintstudiomvs.com',
      emailVerified: true,
      fullName: 'Studio Owner',
    });
    assert.equal(
      (
        await reqJson(app, env, '/api/v1/console/auth/bootstrap', {
          method: 'POST',
          headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ turnstileToken: 'valid-turnstile-token-value' }),
        })
      ).res.status,
      201
    );
    const editorHeaders = authHeader({
      uid: 'uid-reg-editor',
      email: 'editor@pixelmintstudiomvs.com',
      emailVerified: true,
      fullName: 'Content Editor',
    });
    await reqJson(app, env, '/api/v1/console/admins/invite', {
      method: 'POST',
      headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'editor@pixelmintstudiomvs.com', fullName: 'Editor', roles: ['CONTENT_EDITOR'] }),
    });

    // 1 & 2. Team encryption + Turnstile active enforcement + zero PII in D1/outbox/logs + legacy identification
    const pubBundle = await reqJson(app, env, '/api/v1/public/talent/key');
    assert.equal(pubBundle.res.status, 200);
    assert.equal(pubBundle.json.publicJwk.d, undefined);

    const syntheticApplicant = {
      roleId: 'ui-ux-product-design',
      roleTitle: 'UI/UX & Product Design',
      name: 'Confidential Applicant SecretName',
      email: 'confidential.applicant@secretdomain.example',
      portfolioUrl: 'https://secretportfolio.example.com/private-case-study',
      note: 'Secret application note mentioning proprietary work',
      submittedAt: new Date().toISOString(),
    };
    const sealedEnvelope = await sealTalentPayloadWithPublicJwk(
      pubBundle.json.publicJwk,
      pubBundle.json.kid,
      syntheticApplicant
    );

    // Reject plaintext submission
    const plaintextReject = await reqJson(app, env, '/api/v1/public/talent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: 'TAL-PLAIN-01',
        name: syntheticApplicant.name,
        email: syntheticApplicant.email,
        portfolioUrl: syntheticApplicant.portfolioUrl,
        note: syntheticApplicant.note,
        turnstileToken: 'valid-turnstile-token-value',
      }),
    });
    assert.equal(plaintextReject.res.status, 400);

    // Reject expired/invalid Turnstile token
    const expiredTurnstile = await reqJson(app, env, '/api/v1/public/talent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: 'TAL-SEALED-01',
        envelope: sealedEnvelope,
        turnstileToken: 'expired-turnstile-token',
      }),
    });
    assert.equal(expiredTurnstile.res.status, 403);

    // Succeed with valid Turnstile token + sealed envelope
    const sealedSubmit = await reqJson(app, env, '/api/v1/public/talent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: 'TAL-SEALED-01',
        envelope: sealedEnvelope,
        turnstileToken: 'valid-turnstile-token-value',
      }),
    });
    assert.equal(sealedSubmit.res.status, 201);

    // Insert an older legacy plaintext row directly to prove identification without silent mutation
    await d1
      .prepare(
        `INSERT INTO talent_applications (reference, envelope, received, delivery, attempts, reviewed)
         VALUES ('TAL-LEGACY-99', '{"name":"Legacy User"}', '2026-10-01T00:00:00Z', 'stored', 0, 0)`
      )
      .run();

    // Check D1 rows, audit logs, outbox emails, and exports NEVER expose applicant PII
    const storedTalentRow = await d1.prepare('SELECT envelope FROM talent_applications WHERE reference = ?').bind('TAL-SEALED-01').first();
    const logsDump = JSON.stringify((await d1.prepare('SELECT * FROM audit_logs').all()).results);
    const outboxDump = JSON.stringify((await d1.prepare('SELECT * FROM email_outbox').all()).results);
    for (const needle of [syntheticApplicant.name, syntheticApplicant.email, syntheticApplicant.portfolioUrl, syntheticApplicant.note]) {
      assert.equal(storedTalentRow.envelope.includes(needle), false);
      assert.equal(logsDump.includes(needle), false);
      assert.equal(outboxDump.includes(needle), false);
    }

    const listRes = await reqJson(app, env, '/api/v1/console/cms/talent', { headers: editorHeaders });
    assert.equal(listRes.res.status, 200);
    assert.equal(listRes.json.legacyPlaintextCount, 1);
    assert.deepEqual(listRes.json.legacyPlaintextReferences, ['TAL-LEGACY-99']);

    // CONTENT_EDITOR cannot decrypt; SUPER_ADMIN can decrypt
    assert.equal(
      (await reqJson(app, env, '/api/v1/console/cms/talent/TAL-SEALED-01/decrypt', { method: 'POST', headers: editorHeaders })).res.status,
      403
    );
    const decryptedRes = await reqJson(app, env, '/api/v1/console/cms/talent/TAL-SEALED-01/decrypt', {
      method: 'POST',
      headers: ownerHeaders,
    });
    assert.equal(decryptedRes.res.status, 200);
    assert.equal(decryptedRes.json.payload.email, syntheticApplicant.email);
    assert.equal(decryptedRes.json.payload.portfolioUrl, syntheticApplicant.portfolioUrl);

    // 4. Arena server deadline enforcement for registration, submission & replacement
    const pastIso = new Date(Date.now() - 3600_000).toISOString();
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const entrantHeaders = authHeader({ uid: 'uid-dl-entrant', email: 'entrant.dl@example.com', emailVerified: true, fullName: 'DL Entrant' });

    // Future challenge blocks registration
    await d1.prepare('UPDATE arena_challenges SET starts_at = ?, ends_at = ? WHERE id = ?').bind(futureIso, new Date(Date.now() + 7200_000).toISOString(), 'arena-poster-lab').run();
    const tooEarlyReg = await reqJson(app, env, '/api/v1/arena/register', {
      method: 'POST',
      headers: { ...entrantHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: 'arena-poster-lab', fullName: 'DL Entrant', participantType: 'student', rulesAccepted: true, humanOnlyAccepted: true, turnstileToken: 'valid-turnstile-token-value' }),
    });
    assert.equal(tooEarlyReg.res.status, 403);

    // Open now -> register -> save initial submission -> close deadline -> block replacement & block late registration
    await d1.prepare('UPDATE arena_challenges SET starts_at = ?, ends_at = ? WHERE id = ?').bind(pastIso, futureIso, 'arena-poster-lab').run();
    const openReg = await reqJson(app, env, '/api/v1/arena/register', {
      method: 'POST',
      headers: { ...entrantHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: 'arena-poster-lab', fullName: 'DL Entrant', participantType: 'student', rulesAccepted: true, humanOnlyAccepted: true, turnstileToken: 'valid-turnstile-token-value' }),
    });
    assert.equal(openReg.res.status, 201);

    const regId = openReg.json.registration.id;
    const fd1 = new FormData();
    fd1.set('registrationId', regId);
    fd1.set('title', 'Initial Entry');
    fd1.set('description', 'Hand crafted');
    fd1.set('toolsUsed', 'Figma');
    fd1.set('originalityConfirmed', 'true');
    fd1.set('humanCreatedConfirmed', 'true');
    fd1.set('galleryPermission', 'true');
    fd1.set('submissionState', 'submitted');
    fd1.set('file', new File([WEBP_BYTES], 'a.webp', { type: 'image/webp' }));
    const sub1Res = await app.request('http://localhost/api/v1/arena/submit', { method: 'POST', headers: entrantHeaders, body: fd1 }, env);
    assert.equal(sub1Res.status, 201);
    const sub1Json = await sub1Res.json();
    const sub1Id = sub1Json.submissionId;
    assert.ok(sub1Id, 'arena submit must return submissionId');
    const receiptMail = await d1.prepare("SELECT template_name, subject, text_body FROM email_outbox WHERE idempotency_key = ?").bind(`arena:submission-receipt:${sub1Id}:v1`).first();
    assert.ok(receiptMail, 'final submission must queue an entrant receipt email');
    assert.equal(receiptMail.template_name, 'arena_submission_receipt');
    assert.ok(receiptMail.text_body.includes('Initial Entry'));

    // Approve final entry & publish a result with juryCitation -> verify public endpoints expose citation cleanly
    assert.equal(
      (await reqJson(app, env, `/api/v1/console/arena/submissions/${sub1Id}/moderate`, {
        method: 'POST',
        headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: 'approve',
          entrantFeedback: 'Clean manual composition.',
          juryPrivateNotes: 'Private jury note only.',
        }),
      })).res.status,
      200
    );
    assert.equal(
      (await reqJson(app, env, '/api/v1/console/arena/results', {
        method: 'POST',
        headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: 'arena-poster-lab',
          submissionId: sub1Id,
          placementLabel: 'Best Typography',
          awardCategory: 'Craft',
          juryCitation: 'Deliberate manual typography and balanced warm-paper contrast.',
        }),
      })).res.status,
      200
    );
    const pubResults = await reqJson(app, env, '/api/v1/public/arena/results');
    const citedResult = (pubResults.json.results || []).find((r) => r.submissionId === sub1Id);
    assert.equal(citedResult?.juryCitation, 'Deliberate manual typography and balanced warm-paper contrast.');
    const pubGallery = await reqJson(app, env, '/api/v1/public/arena/gallery');
    const galleryWork = (pubGallery.json.items || []).find((w) => w.id === sub1Id);
    assert.equal(galleryWork?.juryCitation, 'Deliberate manual typography and balanced warm-paper contrast.');

    // Expire deadline -> replacement AND new registration must return 403
    await d1.prepare('UPDATE arena_challenges SET ends_at = ? WHERE id = ?').bind(pastIso, 'arena-poster-lab').run();
    const lateReplace = await app.request('http://localhost/api/v1/arena/submit', { method: 'POST', headers: entrantHeaders, body: fd1 }, env);
    assert.equal(lateReplace.status, 403);
    const entrant2Headers = authHeader({ uid: 'uid-dl-2', email: 'entrant2@example.com', emailVerified: true, fullName: 'Late Entrant' });
    const lateReg = await reqJson(app, env, '/api/v1/arena/register', {
      method: 'POST',
      headers: { ...entrant2Headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: 'arena-poster-lab', fullName: 'Late', participantType: 'student', rulesAccepted: true, humanOnlyAccepted: true, turnstileToken: 'valid-turnstile-token-value' }),
    });
    assert.equal(lateReg.res.status, 403);

    // 5 & 6. Atomic certificate crash recovery + simultaneous completion + private liveMeetUrl excluded from email
    const stuHeaders = authHeader({ uid: 'uid-cert-stu', email: 'cert.stu@example.com', emailVerified: true, fullName: 'Cert Student' });
    const stuApp = await reqJson(app, env, '/api/v1/society/applications', {
      method: 'POST',
      headers: { ...stuHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cohortId: 'alpha-figma',
        fullName: 'Cert Student',
        phone: '+91 9876500001',
        city: 'Chennai',
        institution: 'PixelMint',
        department: 'Design',
        studyYear: 'Graduate',
        computerAccess: 'yes',
        consentAccepted: true,
        honestyAccepted: true,
        turnstileToken: 'valid-turnstile-token-value',
      }),
    });
    assert.equal(stuApp.res.status, 201);
    const enrollId = stuApp.json.enrollment.id;
    const secretLiveUrl = 'https://meet.example.com/private-room-987654';
    await reqJson(app, env, `/api/v1/console/society/enrollments/${enrollId}/status`, {
      method: 'PATCH',
      headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Enrolled', forceTransition: true, liveMeetUrl: secretLiveUrl }),
    });

    // Verify welcome email does NOT include liveMeetUrl, AND portal DOES return liveMeetUrl
    const welcomeMail = await d1.prepare("SELECT html_body, text_body FROM email_outbox WHERE idempotency_key = ?").bind(`society:welcome:${enrollId}:Enrolled`).first();
    assert.equal(welcomeMail.html_body.includes(secretLiveUrl), false);
    assert.equal(welcomeMail.text_body.includes(secretLiveUrl), false);
    assert.ok(welcomeMail.text_body.includes('/society/portal/'));
    const portalView = await reqJson(app, env, `/api/v1/society/portal/${enrollId}`, { headers: stuHeaders });
    assert.equal(portalView.json.enrollment.liveMeetUrl, secretLiveUrl);

    // Simulate incomplete interruption: insert ONLY a partial certificate row (missing enrollment update, notification, audit, outbox)
    const ownerRow = await d1.prepare('SELECT id FROM users WHERE auth_uid = ?').bind('uid-reg-owner').first();
    assert.ok(ownerRow?.id, 'owner user row must exist');
    const partialCertId = 'cert-partial-crash-1';
    const partialCertNum = 'PMS-2026-CRASH001';
    await d1.prepare(
      `INSERT INTO certificates (id, certificate_number, verification_token_hash, enrollment_id, user_id, course_id, holder_name, course_title, issuer_name, status, issued_by, issued_at, auto_issued)
       SELECT ?, ?, 'hash-crash-1', id, user_id, course_id, 'Cert Student', 'Antigravity Systems', 'PixelMint Society', 'Valid', ?, ?, 1
       FROM enrollments WHERE id = ?`
    ).bind(partialCertId, partialCertNum, ownerRow.id, new Date().toISOString(), enrollId).run();

    // Two concurrent completion checks recover cleanly as ONE single unit
    const [r1, r2] = await Promise.all([
      maybeAutoIssueCertificate(d1, { enrollmentId: enrollId, actorUserId: ownerRow.id, actorRole: 'SUPER_ADMIN', env }),
      maybeAutoIssueCertificate(d1, { enrollmentId: enrollId, actorUserId: ownerRow.id, actorRole: 'SUPER_ADMIN', env }),
    ]);
    assert.equal(r1.certificate.certificate_number, partialCertNum);
    assert.equal(r2.certificate.certificate_number, partialCertNum);
    const healedEnroll = await d1.prepare('SELECT status FROM enrollments WHERE id = ?').bind(enrollId).first();
    assert.equal(healedEnroll.status, 'Certificate Issued');
    assert.equal((await d1.prepare('SELECT COUNT(*) AS cnt FROM certificates WHERE enrollment_id = ?').bind(enrollId).first()).cnt, 1);
    assert.equal((await d1.prepare("SELECT COUNT(*) AS cnt FROM student_notifications WHERE id = ?").bind(`notif-cert-${enrollId}`).first()).cnt, 1);
    assert.equal((await d1.prepare("SELECT COUNT(*) AS cnt FROM email_outbox WHERE idempotency_key = ?").bind(`society:cert:${enrollId}`).first()).cnt, 1);

    // Reissue with rotated certificate number -> old QR returns Superseded, new returns Valid
    const rotRes = await reqJson(app, env, `/api/v1/console/society/certificates/${partialCertId}/reissue`, {
      method: 'POST',
      headers: { ...ownerHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ rotateNumber: true }),
    });
    assert.equal(rotRes.res.status, 200);
    const oldVerify = await reqJson(app, env, `/api/v1/public/society/verify?ref=${partialCertNum}`);
    assert.equal(oldVerify.json.status, 'Superseded');
    assert.equal(oldVerify.json.replacedByCertificateNumber, rotRes.json.certificateNumber);
  } finally {
    globalThis.fetch = origFetch;
    d1.close();
  }
});
