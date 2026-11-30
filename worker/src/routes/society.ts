import { Hono } from 'hono';
import { requireAuth } from '../auth/firebase.js';
import { loadAdminContext, hasPermission } from '../auth/rbac.js';
import { maybeAutoIssueCertificate } from '../certificates/auto-issue.js';
import { generateCertificatePdf } from '../certificates/pdf.js';
import {
  EXAM_GRACE_MS,
  finalizeAttemptIfExpired,
  gradeAndFinalizeAttempt,
  loadAttemptQuestionsForStudent,
  type ExamAttemptRow,
} from '../exams/engine.js';
import { generateReferenceCode, nowIso, randomId, sanitizeAuditMetadata } from '../lib/crypto.js';
import { assignUniqueMemberHandle } from '../lib/handles.js';
import { optionalString, parseJsonBody, requireString, safeJsonParse } from '../lib/http.js';
import {
  buildNotificationStatement,
  enqueueAndDispatchEmail,
  resolveStudioReplyTo,
} from '../notifications/service.js';
import {
  buildSocietyApplicationReceiptEmail,
  buildStudioAdminNoticeEmail,
} from '../notifications/templates.js';
import {
  buildIssueAccessKeyStatements,
  createAccessKeyMaterial,
  maskAccessKey,
  verifyEnrollmentAccessKey,
} from '../security/access-keys.js';
import {
  rateLimitMiddleware,
  validateUploadedFile,
  verifyTurnstileIfConfigured,
} from '../security/middleware.js';
import { buildServerObjectKey, createStorageAdapter } from '../storage/adapter.js';
import { HttpError, type HonoAppEnv } from '../types.js';

export const societyRoutes = new Hono<HonoAppEnv>();

societyRoutes.use('*', requireAuth());

async function loadOwnedEnrollment(db: HonoAppEnv['Bindings']['DB'], enrollmentId: string, userId: string) {
  const row = await db
    .prepare(
      `SELECT e.*, c.title AS course_title, c.slug AS course_slug, ch.name AS cohort_name, ch.exam_required
       FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       JOIN cohorts ch ON ch.id = e.cohort_id
       WHERE e.id = ? AND e.user_id = ? AND e.archived_at IS NULL`
    )
    .bind(enrollmentId, userId)
    .first<{
      id: string;
      reference_code: string;
      student_handle: string | null;
      user_id: string;
      course_id: string;
      cohort_id: string;
      status: string;
      experience_note: string | null;
      declarations_json: string;
      review_notes: string | null;
      rejection_or_info_reason: string | null;
      live_payment_ref: string | null;
      live_upi_verified: number;
      live_meet_url: string | null;
      submitted_at: string | null;
      reviewed_at: string | null;
      enrolled_at: string | null;
      completed_at: string | null;
      course_title: string;
      course_slug: string;
      cohort_name: string;
      exam_required: number;
    }>();

  if (!row) {
    throw new HttpError(404, 'ENROLLMENT_NOT_FOUND', 'Enrollment record not found.');
  }
  return row;
}

societyRoutes.get('/me', async (c) => {
  const authUser = c.get('authUser')!;
  const db = c.env.DB;

  // Finalize any expired unsubmitted attempts owned by this student before reading summary.
  const openAttempts = await db
    .prepare('SELECT * FROM exam_attempts WHERE user_id = ? AND submitted_at_ms IS NULL')
    .bind(authUser.userId)
    .all<ExamAttemptRow>();
  for (const att of openAttempts.results ?? []) {
    await finalizeAttemptIfExpired(db, att);
  }

  const [profile, enrollmentsRes, keysRes, attemptsRes, certsRes, notificationsRes] = await Promise.all([
    db.prepare('SELECT * FROM user_profiles WHERE user_id = ?').bind(authUser.userId).first(),
    db
      .prepare(
        `SELECT e.*, c.title AS course_title, c.slug AS course_slug, ch.name AS cohort_name, ch.status AS cohort_status
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         JOIN cohorts ch ON ch.id = e.cohort_id
         WHERE e.user_id = ? AND e.archived_at IS NULL
         ORDER BY e.created_at DESC`
      )
      .bind(authUser.userId)
      .all(),
    db
      .prepare(
        "SELECT id, enrollment_id, key_prefix, key_algorithm, status, issued_at, expires_at FROM student_access_keys WHERE user_id = ? AND status = 'active'"
      )
      .bind(authUser.userId)
      .all<{
        id: string;
        enrollment_id: string;
        key_prefix: string;
        key_algorithm: string;
        status: string;
        issued_at: string;
        expires_at: string | null;
      }>(),
    db
      .prepare(
        'SELECT id, exam_id, enrollment_id, attempt_no, started_at_ms, deadline_ms, submitted_at_ms, score_pct, passed FROM exam_attempts WHERE user_id = ? ORDER BY attempt_no DESC'
      )
      .bind(authUser.userId)
      .all(),
    db
      .prepare(
        'SELECT id, certificate_number, enrollment_id, course_title, status, issued_at FROM certificates WHERE user_id = ?'
      )
      .bind(authUser.userId)
      .all(),
    db
      .prepare(
        'SELECT id, category, title, body, link_path, read_at, email_status, created_at FROM student_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30'
      )
      .bind(authUser.userId)
      .all(),
  ]);

  const activeKeyByEnrollment = new Map<string, { id: string; maskedKey: string; issuedAt: string; legacy: boolean }>();
  for (const k of keysRes.results ?? []) {
    activeKeyByEnrollment.set(k.enrollment_id, {
      id: k.id,
      maskedKey: maskAccessKey(k.key_prefix),
      issuedAt: k.issued_at,
      legacy: k.key_algorithm === 'legacy-sha256',
    });
  }

  const rawEnrollments = (enrollmentsRes.results ?? []) as Array<Record<string, unknown>>;
  const attemptsList = (attemptsRes.results ?? []) as Array<{
    id: string;
    exam_id: string;
    enrollment_id: string;
    attempt_no: number;
    started_at_ms: number;
    deadline_ms: number | null;
    submitted_at_ms: number | null;
    score_pct: number | null;
    passed: number | null;
  }>;
  const certsList = (certsRes.results ?? []) as Array<{
    id: string;
    certificate_number: string;
    enrollment_id: string;
    course_title: string;
    status: string;
    issued_at: string;
  }>;

  const enrichedEnrollments = await Promise.all(
    rawEnrollments.map(async (e) => {
      const id = String(e.id);
      const courseId = String(e.course_id);
      const status = String(e.status);
      const waitlistState = String(e.waitlist_state ?? 'standard');
      const courseTitle = String(e.course_title ?? 'Society Course');
      const handle = e.student_handle ? String(e.student_handle) : null;
      const accessKey = activeKeyByEnrollment.get(id) ?? null;
      const exam = attemptsList.find((a) => a.enrollment_id === id) ?? null;
      const cert = certsList.find((c) => c.enrollment_id === id) ?? null;

      const [lessonsRes, doneRes, assnRes, subsRes, ansCountRow] = await Promise.all([
        db
          .prepare(
            `SELECT l.id, l.title, m.title AS module_title, m.position AS module_position, l.position AS lesson_position
             FROM course_lessons l
             JOIN course_modules m ON m.id = l.module_id
             WHERE m.course_id = ? AND l.published = 1
             ORDER BY m.position ASC, l.position ASC`
          )
          .bind(courseId)
          .all<{ id: string; title: string; module_title: string; module_position: number; lesson_position: number }>(),
        db
          .prepare('SELECT lesson_id, completed_at FROM learning_progress WHERE enrollment_id = ? AND completed = 1 ORDER BY completed_at DESC')
          .bind(id)
          .all<{ lesson_id: string; completed_at: string }>(),
        db.prepare('SELECT id, title, required FROM assessments WHERE course_id = ?').bind(courseId).all<{ id: string; title: string; required: number }>(),
        db.prepare('SELECT assessment_id, review_status FROM assessment_submissions WHERE enrollment_id = ?').bind(id).all<{ assessment_id: string; review_status: string }>(),
        exam && exam.submitted_at_ms === null
          ? db.prepare('SELECT COUNT(*) AS cnt FROM exam_answers WHERE attempt_id = ?').bind(exam.id).first<{ cnt: number }>()
          : Promise.resolve(null),
      ]);

      const allLessons = lessonsRes.results ?? [];
      const doneRows = doneRes.results ?? [];
      const doneSet = new Set(doneRows.map((r) => r.lesson_id));
      const latestDoneRow = doneRows[0] ?? null;
      const latestDoneLesson = latestDoneRow ? allLessons.find((l) => l.id === latestDoneRow.lesson_id) ?? null : null;
      const nextLesson = allLessons.find((l) => !doneSet.has(l.id)) ?? null;
      const requiredAssns = (assnRes.results ?? []).filter((a) => a.required === 1);
      const subMap = new Map((subsRes.results ?? []).map((s) => [s.assessment_id, s.review_status]));
      const approvedCount = requiredAssns.filter((a) => subMap.get(a.id) === 'approved').length;
      const changesAssn = requiredAssns.find((a) => subMap.get(a.id) === 'changes_requested') ?? null;
      const unsubmittedAssn = requiredAssns.find((a) => !subMap.has(a.id)) ?? null;

      const admitted = ['Approved', 'Enrolled', 'Completed', 'Certificate Issued'].includes(status);
      let nextAction: {
        admitted: boolean;
        stateLabel: string;
        admissionHeadline: string;
        whereYouLeftOff: string;
        nextStepTitle: string;
        nextHref: string;
        ctaLabel: string;
        deadlineIso?: string | null;
      };

      if (status === 'Draft') {
        nextAction = {
          admitted: false,
          stateLabel: 'Draft Saved',
          admissionHeadline: 'Application draft saved — not submitted yet',
          whereYouLeftOff: `Your ${courseTitle} application is saved as a draft.`,
          nextStepTitle: 'Complete and submit your application',
          nextHref: '/society/register/',
          ctaLabel: 'Check application',
        };
      } else if (status === 'Information Required') {
        nextAction = {
          admitted: false,
          stateLabel: 'Action Needed',
          admissionHeadline: 'Additional information requested by reviewers',
          whereYouLeftOff: e.rejection_or_info_reason ? String(e.rejection_or_info_reason) : 'Reviewer requested clarification or supporting documents.',
          nextStepTitle: 'Update your application details',
          nextHref: '/society/register/',
          ctaLabel: 'Check application',
        };
      } else if (status === 'Exam Pending') {
        const answeredCount = ansCountRow?.cnt ?? 0;
        const examActive = Boolean(exam && exam.submitted_at_ms === null);
        const examDeadlineIso = examActive && exam?.deadline_ms ? new Date(exam.deadline_ms).toISOString() : null;
        nextAction = {
          admitted: false,
          stateLabel: examActive ? 'Exam In Progress' : 'Entrance Exam Next',
          admissionHeadline: 'Not admitted yet — complete the entrance exam',
          whereYouLeftOff: examActive
            ? `Timed entrance exam started (${answeredCount} answers saved). Server deadline: ${examDeadlineIso ?? 'active'}.`
            : `Application recorded (${handle ?? e.reference_code}). You have not started the entrance exam yet.`,
          nextStepTitle: examActive
            ? `Resume exam before ${examDeadlineIso ?? 'the server timer expires'}`
            : 'Start timed entrance exam',
          nextHref: '/society/exam/',
          ctaLabel: examActive ? 'Resume exam' : 'Start exam',
          deadlineIso: examDeadlineIso,
        };
      } else if (status === 'Exam Completed' || status === 'Submitted' || status === 'Under Review') {
        nextAction = {
          admitted: false,
          stateLabel: status,
          admissionHeadline: 'Application under review — admission pending',
          whereYouLeftOff:
            typeof exam?.score_pct === 'number'
              ? `Entrance exam completed (${exam.score_pct}%). Waiting for reviewer confirmation.`
              : `Application submitted (${e.reference_code}). In reviewer queue.`,
          nextStepTitle: 'Check back for admission confirmation or reviewer updates',
          nextHref: '/society/status/',
          ctaLabel: 'Check application',
        };
      } else if (status === 'Rejected') {
        nextAction = {
          admitted: false,
          stateLabel: 'Not Admitted',
          admissionHeadline: 'Application not admitted for this cohort',
          whereYouLeftOff: e.rejection_or_info_reason ? String(e.rejection_or_info_reason) : 'This cohort application was closed.',
          nextStepTitle: 'Explore future cohorts and Society tracks',
          nextHref: '/society/',
          ctaLabel: 'Browse Society courses',
        };
      } else if (status === 'Approved') {
        nextAction = {
          admitted: waitlistState !== 'waitlisted',
          stateLabel: waitlistState === 'waitlisted' ? 'Waitlisted' : 'Admitted (Activating)',
          admissionHeadline: waitlistState === 'waitlisted' ? 'Waitlisted for next open cohort seat' : 'Admitted! Welcome to PixelMint Society',
          whereYouLeftOff: accessKey
            ? 'Private Student Access Key active. Cohort portal activation pending.'
            : 'Admission approved. Check application status while cohort onboarding finishes.',
          nextStepTitle: accessKey ? 'Review your admission kit and announcements' : 'Check your application and Student Access Key kit',
          nextHref: '/society/status/#access-key',
          ctaLabel: accessKey ? 'Check application' : 'Generate access key',
        };
      } else if (status === 'Enrolled') {
        if (changesAssn) {
          nextAction = {
            admitted: true,
            stateLabel: 'Revisions Requested',
            admissionHeadline: 'Admitted & Enrolled — coursework revision needed',
            whereYouLeftOff: `${doneSet.size}/${allLessons.length} lessons completed. Reviewer requested updates on ${changesAssn.title}.`,
            nextStepTitle: `Revise and resubmit ${changesAssn.title}`,
            nextHref: '/society/portal/#assessments',
            ctaLabel: 'Revise deliverable',
          };
        } else if (nextLesson) {
          nextAction = {
            admitted: true,
            stateLabel: 'Learning Active',
            admissionHeadline: 'Admitted & Enrolled',
            whereYouLeftOff: latestDoneLesson
              ? `${courseTitle} · Module ${latestDoneLesson.module_position} (${latestDoneLesson.module_title}) · Finished "${latestDoneLesson.title}" (${doneSet.size}/${allLessons.length} saved).`
              : `${courseTitle} · Module ${nextLesson.module_position} (${nextLesson.module_title}) · Ready to start "${nextLesson.title}" (${doneSet.size}/${allLessons.length} saved).`,
            nextStepTitle: `Continue ${nextLesson.module_title}: ${nextLesson.title}`,
            nextHref: '/society/portal/#curriculum',
            ctaLabel: 'Continue lesson',
          };
        } else if (unsubmittedAssn) {
          nextAction = {
            admitted: true,
            stateLabel: 'Deliverable Due',
            admissionHeadline: 'Admitted & Enrolled — lessons finished',
            whereYouLeftOff: `All ${allLessons.length} lessons complete. ${unsubmittedAssn.title} has not been submitted yet.`,
            nextStepTitle: `Submit ${unsubmittedAssn.title}`,
            nextHref: '/society/portal/#assessments',
            ctaLabel: 'Submit deliverable',
          };
        } else {
          nextAction = {
            admitted: true,
            stateLabel: 'Under Assessment Review',
            admissionHeadline: 'Admitted & Enrolled — awaiting coursework approval',
            whereYouLeftOff: `All ${allLessons.length} lessons finished (${approvedCount}/${requiredAssns.length} deliverables approved). Certificate issues automatically once approved.`,
            nextStepTitle: 'Check reviewer feedback or cohort notices',
            nextHref: '/society/portal/#assessments',
            ctaLabel: 'View coursework status',
          };
        }
      } else {
        nextAction = {
          admitted: true,
          stateLabel: cert ? `Certificate ${cert.status}` : 'Completed',
          admissionHeadline: cert ? `Graduated · Certificate ${cert.status}` : 'Course completed',
          whereYouLeftOff: cert
            ? `Certificate ${cert.certificate_number} issued on ${cert.issued_at.slice(0, 10)}.`
            : 'All lessons and required assessments completed.',
          nextStepTitle: cert?.status === 'Valid' ? 'Download verified PDF certificate or share verification link' : 'Review completion record',
          nextHref: cert ? '/society/portal/#certificate' : '/society/status/',
          ctaLabel: cert?.status === 'Valid' ? 'Download certificate' : 'View certificate record',
        };
      }

      return {
        ...e,
        admitted,
        accessKey,
        progressSummary: {
          lessonsCompleted: doneSet.size,
          totalLessons: allLessons.length,
          nextLessonId: nextLesson?.id ?? null,
          nextLessonTitle: nextLesson?.title ?? null,
          nextModuleTitle: nextLesson?.module_title ?? null,
          lastLessonTitle: latestDoneLesson?.title ?? null,
          lastModuleTitle: latestDoneLesson?.module_title ?? null,
          lastSavedAt: latestDoneRow?.completed_at ?? e.last_activity_at ?? null,
          assessmentsTotal: requiredAssns.length,
          assessmentsApproved: approvedCount,
        },
        nextAction,
      };
    })
  );

  return c.json({
    user: {
      id: authUser.userId,
      email: authUser.email,
      emailVerified: authUser.emailVerified,
      fullName: authUser.fullName,
    },
    profile: profile ?? null,
    summary: enrichedEnrollments[0]?.nextAction ?? {
      admitted: false,
      stateLabel: 'New Account',
      admissionHeadline: 'No Society application on file yet',
      whereYouLeftOff: 'Signed in. Choose an open Society track to apply.',
      nextStepTitle: 'Apply to a PixelMint Society course cohort',
      nextHref: '/society/register/',
      ctaLabel: 'Apply for a course',
    },
    enrollments: enrichedEnrollments,
    examAttempts: attemptsRes.results ?? [],
    certificates: certsRes.results ?? [],
    notifications: notificationsRes.results ?? [],
  });
});

societyRoutes.put('/profile', async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const fullName = requireString(body.fullName, 'fullName', 120);
  const ts = nowIso();

  await c.env.DB.prepare(
    `INSERT INTO user_profiles
     (user_id, full_name, phone, city, institution, department, study_year, computer_access,
      github_url, linkedin_url, portfolio_url, instagram_url, consent_accepted, consent_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       full_name = excluded.full_name,
       phone = excluded.phone,
       city = excluded.city,
       institution = excluded.institution,
       department = excluded.department,
       study_year = excluded.study_year,
       computer_access = excluded.computer_access,
       github_url = excluded.github_url,
       linkedin_url = excluded.linkedin_url,
       portfolio_url = excluded.portfolio_url,
       instagram_url = excluded.instagram_url,
       consent_accepted = excluded.consent_accepted,
       consent_at = COALESCE(user_profiles.consent_at, excluded.consent_at),
       updated_at = excluded.updated_at`
  )
    .bind(
      authUser.userId,
      fullName,
      optionalString(body.phone, 40),
      optionalString(body.city, 120),
      optionalString(body.institution, 180),
      optionalString(body.department, 140),
      optionalString(body.studyYear, 40),
      body.computerAccess === 'yes' || body.computerAccess === 'no' ? body.computerAccess : null,
      optionalString(body.githubUrl, 400),
      optionalString(body.linkedinUrl, 400),
      optionalString(body.portfolioUrl, 400),
      optionalString(body.instagramUrl, 400),
      body.consentAccepted ? 1 : 0,
      body.consentAccepted ? ts : null,
      ts
    )
    .run();

  return c.json({ ok: true, fullName, updatedAt: ts });
});

societyRoutes.post('/applications', rateLimitMiddleware('society-apply', 10, 60_000), async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  await verifyTurnstileIfConfigured(
    c.env,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    c.req.header('CF-Connecting-IP')
  );

  const cohortId = requireString(body.cohortId, 'cohortId', 80);
  const fullName = requireString(body.fullName, 'fullName', 120);
  const experienceNote = optionalString(body.experienceNote, 3000);
  const submitNow = body.draft !== true;

  if (submitNow && body.consentAccepted !== true) {
    throw new HttpError(400, 'CONSENT_REQUIRED', 'Program consent must be accepted before submission.');
  }

  const cohort = await c.env.DB.prepare(
    `SELECT ch.id, ch.course_id, ch.status, ch.exam_required, ch.seat_limit, c.title AS course_title, c.published AS course_published
     FROM cohorts ch
     JOIN courses c ON c.id = ch.course_id
     WHERE ch.id = ? AND c.archived_at IS NULL`
  )
    .bind(cohortId)
    .first<{
      id: string;
      course_id: string;
      status: string;
      exam_required: number;
      seat_limit: number | null;
      course_title: string;
      course_published: number;
    }>();

  if (!cohort || cohort.course_published !== 1 || (cohort.status !== 'open' && cohort.status !== 'upcoming')) {
    throw new HttpError(400, 'COHORT_NOT_OPEN', 'Selected cohort is not currently open for applications.');
  }

  const existing = await c.env.DB.prepare(
    'SELECT id, status, student_handle FROM enrollments WHERE user_id = ? AND cohort_id = ?'
  )
    .bind(authUser.userId, cohort.id)
    .first<{ id: string; status: string; student_handle: string | null }>();

  const ts = nowIso();
  if (existing && existing.status !== 'Draft' && existing.status !== 'Information Required') {
    throw new HttpError(409, 'DUPLICATE_ENROLLMENT', 'An application already exists for this cohort.');
  }

  let waitlistState: 'standard' | 'waitlisted' = 'standard';
  if (submitNow && cohort.seat_limit !== null && cohort.seat_limit > 0) {
    const activeCountRow = await c.env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM enrollments WHERE cohort_id = ? AND status IN ('Approved', 'Enrolled', 'Completed', 'Certificate Issued') AND archived_at IS NULL"
    )
      .bind(cohort.id)
      .first<{ cnt: number }>();
    if ((activeCountRow?.cnt ?? 0) >= cohort.seat_limit) {
      waitlistState = 'waitlisted';
    }
  }

  const enrollmentId = existing?.id ?? randomId();
  const nextStatus = submitNow ? (cohort.exam_required === 1 ? 'Exam Pending' : 'Submitted') : 'Draft';
  const referenceCode = generateReferenceCode('PMS-SOC');
  const studentHandle = existing?.student_handle ?? (await assignUniqueMemberHandle(c.env.DB, 'society'));
  const declarations = JSON.stringify({
    consentAccepted: body.consentAccepted === true,
    honestyAccepted: body.honestyAccepted === true,
  });

  const notif = buildNotificationStatement(c.env.DB, {
    userId: authUser.userId,
    category: 'enrollment',
    title: submitNow ? 'Application received' : 'Draft application saved',
    body: submitNow
      ? `Your application for ${cohort.course_title} is recorded (${nextStatus}).`
      : `Draft saved for ${cohort.course_title}.`,
    linkPath: '/society/',
  });

  const stmts = [
    c.env.DB.prepare(
      `INSERT INTO user_profiles
       (user_id, full_name, phone, city, institution, department, study_year, computer_access, consent_accepted, consent_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         full_name = excluded.full_name,
         phone = COALESCE(excluded.phone, user_profiles.phone),
         city = COALESCE(excluded.city, user_profiles.city),
         institution = COALESCE(excluded.institution, user_profiles.institution),
         consent_accepted = MAX(user_profiles.consent_accepted, excluded.consent_accepted),
         consent_at = COALESCE(user_profiles.consent_at, excluded.consent_at),
         updated_at = excluded.updated_at`
    ).bind(
      authUser.userId,
      fullName,
      optionalString(body.phone, 40),
      optionalString(body.city, 120),
      optionalString(body.institution, 180),
      optionalString(body.department, 140),
      optionalString(body.studyYear, 40),
      body.computerAccess === 'yes' || body.computerAccess === 'no' ? body.computerAccess : null,
      body.consentAccepted ? 1 : 0,
      body.consentAccepted ? ts : null,
      ts
    ),
    existing
      ? c.env.DB.prepare(
          `UPDATE enrollments
           SET status = ?, experience_note = ?, declarations_json = ?, student_handle = COALESCE(student_handle, ?),
               policy_version = '2026-11-society-v1', policy_accepted_at = COALESCE(policy_accepted_at, ?),
               waitlist_state = ?, submitted_at = COALESCE(submitted_at, ?), last_activity_at = ?, updated_at = ?
           WHERE id = ? AND user_id = ?`
        ).bind(nextStatus, experienceNote, declarations, studentHandle, ts, waitlistState, submitNow ? ts : null, ts, ts, enrollmentId, authUser.userId)
      : c.env.DB.prepare(
          `INSERT INTO enrollments
           (id, reference_code, student_handle, user_id, course_id, cohort_id, status, experience_note, declarations_json,
            policy_version, policy_accepted_at, waitlist_state, submitted_at, last_activity_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-11-society-v1', ?, ?, ?, ?, ?, ?)`
        ).bind(
          enrollmentId,
          referenceCode,
          studentHandle,
          authUser.userId,
          cohort.course_id,
          cohort.id,
          nextStatus,
          experienceNote,
          declarations,
          ts,
          waitlistState,
          submitNow ? ts : null,
          ts,
          ts,
          ts
        ),
    notif.statement,
    c.env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, 'student', 'enrollment.upsert', 'enrollment', ?, ?, ?)`
    ).bind(
      randomId(),
      authUser.userId,
      enrollmentId,
      sanitizeAuditMetadata({ cohortId: cohort.id, status: nextStatus }),
      ts
    ),
  ];

  await c.env.DB.batch(stmts);
  const created = await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);

  if (submitNow) {
    const replyTo = resolveStudioReplyTo(c.env);
    const receiptTpl = buildSocietyApplicationReceiptEmail({
      siteUrl: c.env.PUBLIC_SITE_URL,
      replyTo,
      fullName,
      studentHandle,
      referenceCode: created.reference_code,
      courseTitle: created.course_title,
      cohortName: created.cohort_name,
      examRequired: cohort.exam_required === 1,
      waitlisted: waitlistState === 'waitlisted',
    });
    const adminTpl = buildStudioAdminNoticeEmail({
      consoleUrl: c.env.CONSOLE_URL,
      replyTo,
      programme: 'society',
      eventTitle: `New Society Application: ${created.course_title}`,
      referenceLabel: 'Student ID',
      referenceValue: studentHandle,
      summaryLine: `${studentHandle} (${created.reference_code}) submitted an application for ${created.course_title} (${created.cohort_name}).`,
      consolePath: '/society/',
    });
    await Promise.all([
      enqueueAndDispatchEmail(c.env, c.env.DB, {
        idempotencyKey: `society:receipt:${enrollmentId}`,
        recipientEmail: authUser.email,
        recipientType: 'student',
        userId: authUser.userId,
        notificationId: notif.id,
        programme: 'society',
        templateName: 'society_application_receipt',
        subject: receiptTpl.subject,
        htmlBody: receiptTpl.htmlBody,
        textBody: receiptTpl.textBody,
        metadata: { enrollmentId, studentHandle, referenceCode: created.reference_code },
      }),
      enqueueAndDispatchEmail(c.env, c.env.DB, {
        idempotencyKey: `studio:soc-apply:${enrollmentId}`,
        recipientEmail: replyTo,
        recipientType: 'studio_admin',
        programme: 'society',
        templateName: 'studio_admin_society_apply',
        subject: adminTpl.subject,
        htmlBody: adminTpl.htmlBody,
        textBody: adminTpl.textBody,
        metadata: { enrollmentId, studentHandle },
      }),
    ]);
  }

  return c.json({ ok: true, enrollment: created }, existing ? 200 : 201);
});

societyRoutes.post('/applications/:enrollmentId/documents', async (c) => {
  const authUser = c.get('authUser')!;
  const enrollmentId = c.req.param('enrollmentId');
  await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);

  const form = await c.req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') {
    throw new HttpError(400, 'FILE_REQUIRED', 'Document upload requires a file field.');
  }
  const uploadedFile = file as File;
  const bytes = new Uint8Array(await uploadedFile.arrayBuffer());
  const validated = validateUploadedFile(bytes, uploadedFile.type, ['png', 'jpeg', 'webp', 'pdf'], 10 * 1024 * 1024);

  const objectKey = buildServerObjectKey('society-docs', enrollmentId, validated.extension);
  const storage = createStorageAdapter(c.env, c.get('memoryStorage'));
  await storage.putObject(objectKey, bytes, validated.mimeType);

  const docId = randomId();
  const ts = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO application_documents
     (id, enrollment_id, user_id, object_key, original_filename, mime_type, size_bytes, review_status, uploaded_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  )
    .bind(
      docId,
      enrollmentId,
      authUser.userId,
      objectKey,
      (uploadedFile.name || 'document').slice(0, 140),
      validated.mimeType,
      validated.sizeBytes,
      ts
    )
    .run();

  return c.json({ ok: true, documentId: docId, mimeType: validated.mimeType, sizeBytes: validated.sizeBytes }, 201);
});

societyRoutes.get('/applications/:enrollmentId/documents/:docId', async (c) => {
  const authUser = c.get('authUser')!;
  const enrollmentId = c.req.param('enrollmentId');
  const docId = c.req.param('docId');

  const doc = await c.env.DB.prepare(
    'SELECT id, enrollment_id, user_id, object_key, mime_type FROM application_documents WHERE id = ? AND enrollment_id = ? AND archived_at IS NULL'
  )
    .bind(docId, enrollmentId)
    .first<{ id: string; enrollment_id: string; user_id: string; object_key: string; mime_type: string }>();

  if (!doc) {
    throw new HttpError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
  }

  if (doc.user_id !== authUser.userId) {
    const admin = await loadAdminContext(c);
    if (!hasPermission(admin.roles, 'society.review')) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to view this document.');
    }
  }

  const storage = createStorageAdapter(c.env, c.get('memoryStorage'));
  const obj = await storage.getObject(doc.object_key);
  if (!obj) {
    throw new HttpError(404, 'OBJECT_MISSING', 'Document binary missing from storage.');
  }

  return new Response(obj.bytes, {
    status: 200,
    headers: {
      'Content-Type': obj.contentType || doc.mime_type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

societyRoutes.post('/keys/verify', rateLimitMiddleware('key-verify', 15, 60_000), async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const enrollmentId = requireString(body.enrollmentId, 'enrollmentId', 80);
  const accessKey = requireString(body.accessKey, 'accessKey', 180);

  await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);
  const check = await verifyEnrollmentAccessKey(c.env, c.env.DB, authUser.userId, enrollmentId, accessKey);
  if (!check.valid) {
    throw new HttpError(403, 'INVALID_ACCESS_KEY', 'Access key is invalid, expired, or revoked.');
  }

  return c.json({
    ok: true,
    verified: true,
    keyPrefix: check.keyPrefix,
    maskedKey: maskAccessKey(check.keyPrefix ?? 'PMS-STU-0000'),
  });
});

societyRoutes.post('/keys/recover', rateLimitMiddleware('key-recover', 5, 300_000), async (c) => {
  const authUser = c.get('authUser')!;
  if (!authUser.emailVerified) {
    throw new HttpError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address before recovering an access key.');
  }

  const body = await parseJsonBody<Record<string, unknown>>(c);
  await verifyTurnstileIfConfigured(
    c.env,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    c.req.header('CF-Connecting-IP')
  );

  const enrollmentId = requireString(body.enrollmentId, 'enrollmentId', 80);
  const enrollment = await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);
  const eligible = ['Approved', 'Enrolled', 'Completed', 'Certificate Issued'];
  if (!eligible.includes(enrollment.status)) {
    throw new HttpError(
      403,
      'KEY_RECOVERY_INELIGIBLE',
      'Student access keys are only issued after enrollment approval.'
    );
  }

  const material = await createAccessKeyMaterial(c.env);
  const stmts = buildIssueAccessKeyStatements(c.env.DB, {
    material,
    userId: authUser.userId,
    enrollmentId,
    actorUserId: authUser.userId,
    actorRole: 'student',
    reason: 'student_lost_key_recovery',
    notifyTitle: 'New student access key generated',
    notifyBody: `Your previous access key for ${enrollment.course_title} was revoked and replaced with ${maskAccessKey(material.keyPrefix)}.`,
  });

  await c.env.DB.batch(stmts);
  return c.json({
    ok: true,
    keyId: material.keyId,
    keyPrefix: material.keyPrefix,
    maskedKey: maskAccessKey(material.keyPrefix),
    rawKey: material.rawKey,
    warning: 'Copy or download this access key now. It will never be displayed again.',
  });
});

societyRoutes.post('/exam/start', async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const enrollmentId = requireString(body.enrollmentId, 'enrollmentId', 80);
  const enrollment = await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);

  const exam = await c.env.DB.prepare(
    'SELECT * FROM entrance_exams WHERE cohort_id = ? AND published = 1 ORDER BY created_at DESC LIMIT 1'
  )
    .bind(enrollment.cohort_id)
    .first<{
      id: string;
      title: string;
      instructions: string;
      duration_minutes: number;
      question_count: number;
      pass_threshold_pct: number;
      max_attempts: number;
    }>();

  if (!exam) {
    throw new HttpError(404, 'EXAM_NOT_CONFIGURED', 'No entrance exam is published for this cohort.');
  }

  const existingAttempts = await c.env.DB.prepare(
    'SELECT * FROM exam_attempts WHERE enrollment_id = ? AND exam_id = ? ORDER BY attempt_no DESC'
  )
    .bind(enrollment.id, exam.id)
    .all<ExamAttemptRow>();

  const attempts = existingAttempts.results ?? [];
  const latest = attempts[0];
  if (latest) {
    const { attempt: resolved } = await finalizeAttemptIfExpired(c.env.DB, latest);
    if (resolved.submitted_at_ms === null) {
      const questions = await loadAttemptQuestionsForStudent(c.env.DB, resolved);
      return c.json({
        attemptId: resolved.id,
        examTitle: exam.title,
        instructions: exam.instructions,
        startedAtMs: resolved.started_at_ms,
        deadlineMs: resolved.deadline_ms,
        submittedAtMs: null,
        questions,
      });
    }
    if (attempts.length >= exam.max_attempts) {
      return c.json(
        {
          error: {
            code: 'EXAM_ALREADY_COMPLETED',
            message: 'Maximum exam attempts reached for this enrollment.',
          },
          attempt: {
            id: resolved.id,
            submittedAtMs: resolved.submitted_at_ms,
            scorePct: resolved.score_pct,
            passed: resolved.passed === 1,
          },
        },
        409
      );
    }
  }

  const poolRows = await c.env.DB.prepare(
    'SELECT id FROM exam_questions WHERE exam_id = ? AND active = 1'
  )
    .bind(exam.id)
    .all<{ id: string }>();

  const poolIds = (poolRows.results ?? []).map((r) => r.id);
  if (poolIds.length === 0) {
    throw new HttpError(500, 'EXAM_POOL_EMPTY', 'Entrance exam has no active questions configured.');
  }

  // Cryptographic Fisher-Yates shuffle without external bias
  for (let i = poolIds.length - 1; i > 0; i -= 1) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = (buf[0] ?? 0) % (i + 1);
    const tmp = poolIds[i]!;
    poolIds[i] = poolIds[j]!;
    poolIds[j] = tmp;
  }

  const chosenIds = poolIds.slice(0, Math.min(exam.question_count, poolIds.length));
  const startedAtMs = Date.now();
  const deadlineMs = startedAtMs + exam.duration_minutes * 60_000;
  const attemptId = randomId();
  const attemptNo = attempts.length + 1;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO exam_attempts
       (id, exam_id, enrollment_id, user_id, attempt_no, question_ids_json, started_at_ms, deadline_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(attemptId, exam.id, enrollment.id, authUser.userId, attemptNo, JSON.stringify(chosenIds), startedAtMs, deadlineMs),
    c.env.DB.prepare(
      `UPDATE enrollments
       SET status = CASE WHEN status IN ('Submitted', 'Under Review') THEN 'Exam Pending' ELSE status END,
           updated_at = ?
       WHERE id = ?`
    ).bind(nowIso(), enrollment.id),
  ]);

  const created = await c.env.DB.prepare('SELECT * FROM exam_attempts WHERE id = ?')
    .bind(attemptId)
    .first<ExamAttemptRow>();
  if (!created) {
    throw new HttpError(500, 'EXAM_START_FAILED', 'Could not initialize exam attempt.');
  }

  const questions = await loadAttemptQuestionsForStudent(c.env.DB, created);
  return c.json(
    {
      attemptId: created.id,
      examTitle: exam.title,
      instructions: exam.instructions,
      startedAtMs: created.started_at_ms,
      deadlineMs: created.deadline_ms,
      submittedAtMs: null,
      questions,
    },
    201
  );
});

societyRoutes.post('/exam/save', async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const attemptId = requireString(body.attemptId, 'attemptId', 80);
  const questionId = requireString(body.questionId, 'questionId', 80);
  const selectedIndex = body.selectedIndex;
  if (typeof selectedIndex !== 'number' || !Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 10) {
    throw new HttpError(400, 'INVALID_ANSWER_INDEX', 'selectedIndex must be a valid option integer.');
  }

  const attempt = await c.env.DB.prepare(
    'SELECT * FROM exam_attempts WHERE id = ? AND user_id = ?'
  )
    .bind(attemptId, authUser.userId)
    .first<ExamAttemptRow>();

  if (!attempt) {
    throw new HttpError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }

  const { attempt: current, expiredNow } = await finalizeAttemptIfExpired(c.env.DB, attempt);
  if (expiredNow || current.submitted_at_ms !== null) {
    throw new HttpError(409, 'EXAM_LOCKED', 'This exam attempt is already finalized and locked.');
  }
  if (current.deadline_ms !== null && Date.now() > current.deadline_ms + EXAM_GRACE_MS) {
    await gradeAndFinalizeAttempt(c.env.DB, current.id, { reason: 'deadline_expired' });
    throw new HttpError(409, 'EXAM_LOCKED', 'Exam deadline elapsed; answers were automatically graded.');
  }

  const qIds = safeJsonParse<string[]>(current.question_ids_json, []);
  if (!qIds.includes(questionId)) {
    throw new HttpError(400, 'INVALID_QUESTION', 'Question does not belong to this exam attempt.');
  }

  await c.env.DB.prepare(
    `INSERT INTO exam_answers (attempt_id, question_id, selected_index, saved_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(attempt_id, question_id) DO UPDATE SET
       selected_index = excluded.selected_index,
       saved_at = excluded.saved_at`
  )
    .bind(current.id, questionId, selectedIndex, nowIso())
    .run();

  return c.json({ ok: true, saved: true });
});

societyRoutes.post('/exam/finish', async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const attemptId = requireString(body.attemptId, 'attemptId', 80);

  const attempt = await c.env.DB.prepare(
    'SELECT * FROM exam_attempts WHERE id = ? AND user_id = ?'
  )
    .bind(attemptId, authUser.userId)
    .first<ExamAttemptRow>();

  if (!attempt) {
    throw new HttpError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
  }

  const graded = await gradeAndFinalizeAttempt(c.env.DB, attempt.id, { reason: 'student_submitted' });
  return c.json({
    ok: true,
    attemptId: graded.id,
    submittedAtMs: graded.submitted_at_ms,
    scorePct: graded.score_pct,
    passed: graded.passed === 1,
  });
});

societyRoutes.get('/portal/:enrollmentId', async (c) => {
  const authUser = c.get('authUser')!;
  const enrollmentId = c.req.param('enrollmentId');
  const enrollment = await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);

  const portalAllowed = ['Enrolled', 'Completed', 'Certificate Issued'];
  if (!portalAllowed.includes(enrollment.status)) {
    throw new HttpError(403, 'PORTAL_LOCKED', 'Learning portal unlocks once your enrollment is confirmed.');
  }

  const [modulesRes, lessonsRes, progressRes, assessmentsRes, subsRes, certRow, announcementsRes] =
    await Promise.all([
      c.env.DB.prepare(
        'SELECT id, position, title, summary FROM course_modules WHERE course_id = ? ORDER BY position ASC'
      )
        .bind(enrollment.course_id)
        .all<{ id: string; position: number; title: string; summary: string | null }>(),
      c.env.DB.prepare(
        `SELECT l.id, l.module_id, l.position, l.title, l.content_md, l.resource_object_key
         FROM course_lessons l
         JOIN course_modules m ON m.id = l.module_id
         WHERE m.course_id = ? AND l.published = 1
         ORDER BY m.position ASC, l.position ASC`
      )
        .bind(enrollment.course_id)
        .all<{
          id: string;
          module_id: string;
          position: number;
          title: string;
          content_md: string;
          resource_object_key: string | null;
        }>(),
      c.env.DB.prepare(
        'SELECT lesson_id, completed, completed_at FROM learning_progress WHERE enrollment_id = ? AND user_id = ?'
      )
        .bind(enrollment.id, authUser.userId)
        .all<{ lesson_id: string; completed: number; completed_at: string }>(),
      c.env.DB.prepare('SELECT * FROM assessments WHERE course_id = ?')
        .bind(enrollment.course_id)
        .all(),
      c.env.DB.prepare(
        'SELECT * FROM assessment_submissions WHERE enrollment_id = ? AND user_id = ?'
      )
        .bind(enrollment.id, authUser.userId)
        .all(),
      c.env.DB.prepare(
        'SELECT id, certificate_number, status, issued_at FROM certificates WHERE enrollment_id = ? AND user_id = ?'
      )
        .bind(enrollment.id, authUser.userId)
        .first(),
      c.env.DB.prepare(
        `SELECT id, title, body, created_at FROM announcements
         WHERE published = 1 AND (cohort_id = ? OR (cohort_id IS NULL AND scope IN ('society', 'global')))
         ORDER BY created_at DESC`
      )
        .bind(enrollment.cohort_id)
        .all(),
    ]);

  return c.json({
    enrollment: {
      id: enrollment.id,
      referenceCode: enrollment.reference_code,
      studentHandle: enrollment.student_handle ?? null,
      courseId: enrollment.course_id,
      courseTitle: enrollment.course_title,
      cohortId: enrollment.cohort_id,
      cohortName: enrollment.cohort_name,
      status: enrollment.status,
      liveMeetUrl: enrollment.live_meet_url,
    },
    modules: modulesRes.results ?? [],
    lessons: lessonsRes.results ?? [],
    progress: progressRes.results ?? [],
    assessments: assessmentsRes.results ?? [],
    assessmentSubmissions: subsRes.results ?? [],
    certificate: certRow ?? null,
    announcements: announcementsRes.results ?? [],
  });
});

societyRoutes.post('/portal/:enrollmentId/progress', async (c) => {
  const authUser = c.get('authUser')!;
  const enrollmentId = c.req.param('enrollmentId');
  const enrollment = await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);
  if (!['Enrolled', 'Completed', 'Certificate Issued'].includes(enrollment.status)) {
    throw new HttpError(403, 'PORTAL_LOCKED', 'Course progress requires an active enrollment.');
  }

  const body = await parseJsonBody<Record<string, unknown>>(c);
  const lessonId = requireString(body.lessonId, 'lessonId', 80);
  const completed = body.completed === false ? 0 : 1;

  const lesson = await c.env.DB.prepare(
    `SELECT l.id FROM course_lessons l
     JOIN course_modules m ON m.id = l.module_id
     WHERE l.id = ? AND m.course_id = ?`
  )
    .bind(lessonId, enrollment.course_id)
    .first<{ id: string }>();

  if (!lesson) {
    throw new HttpError(404, 'LESSON_NOT_FOUND', 'Lesson does not belong to this course.');
  }

  const ts = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO learning_progress (enrollment_id, user_id, lesson_id, completed, completed_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(enrollment_id, lesson_id) DO UPDATE SET
         completed = excluded.completed,
         completed_at = excluded.completed_at`
    ).bind(enrollment.id, authUser.userId, lessonId, completed, ts),
    c.env.DB.prepare('UPDATE enrollments SET last_activity_at = ?, updated_at = ? WHERE id = ?').bind(ts, ts, enrollment.id),
  ]);

  const certResult =
    completed === 1
      ? await maybeAutoIssueCertificate(c.env.DB, {
          enrollmentId: enrollment.id,
          actorUserId: authUser.userId,
          actorRole: 'student',
          reason: 'auto_completed_on_final_lesson',
          env: c.env,
        })
      : { issued: false, certificate: null };

  return c.json({
    ok: true,
    lessonId,
    completed: completed === 1,
    autoCertified: certResult.issued,
    certificate: certResult.certificate,
  });
});

societyRoutes.post('/portal/:enrollmentId/assessments/:assessmentId', async (c) => {
  const authUser = c.get('authUser')!;
  const enrollmentId = c.req.param('enrollmentId');
  const assessmentId = c.req.param('assessmentId');
  const enrollment = await loadOwnedEnrollment(c.env.DB, enrollmentId, authUser.userId);
  if (!['Enrolled', 'Completed', 'Certificate Issued'].includes(enrollment.status)) {
    throw new HttpError(403, 'PORTAL_LOCKED', 'Assessment submission requires active enrollment.');
  }

  const assessment = await c.env.DB.prepare(
    'SELECT id FROM assessments WHERE id = ? AND course_id = ?'
  )
    .bind(assessmentId, enrollment.course_id)
    .first<{ id: string }>();

  if (!assessment) {
    throw new HttpError(404, 'ASSESSMENT_NOT_FOUND', 'Assessment not found for this course.');
  }

  const body = await parseJsonBody<Record<string, unknown>>(c);
  const projectUrl = optionalString(body.projectUrl, 500);
  const notes = requireString(body.notes, 'notes', 3000);
  const ts = nowIso();
  const subId = randomId();

  await c.env.DB.prepare(
    `INSERT INTO assessment_submissions
     (id, assessment_id, enrollment_id, user_id, project_url, notes, review_status, submitted_at)
     VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?)
     ON CONFLICT(enrollment_id, assessment_id) DO UPDATE SET
       project_url = excluded.project_url,
       notes = excluded.notes,
       review_status = 'submitted',
       submitted_at = excluded.submitted_at`
  )
    .bind(subId, assessment.id, enrollment.id, authUser.userId, projectUrl, notes, ts)
    .run();

  return c.json({ ok: true, status: 'submitted', submittedAt: ts });
});

societyRoutes.post('/notifications/:id/read', async (c) => {
  const authUser = c.get('authUser')!;
  const notifId = c.req.param('id');
  const res = await c.env.DB.prepare(
    'UPDATE student_notifications SET read_at = COALESCE(read_at, ?) WHERE id = ? AND user_id = ?'
  )
    .bind(nowIso(), notifId, authUser.userId)
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
  }
  return c.json({ ok: true });
});

societyRoutes.get('/certificates/:certId/pdf', async (c) => {
  const authUser = c.get('authUser')!;
  const certId = c.req.param('certId');

  const cert = await c.env.DB.prepare('SELECT * FROM certificates WHERE id = ?')
    .bind(certId)
    .first<{
      id: string;
      certificate_number: string;
      user_id: string;
      holder_name: string;
      course_title: string;
      issuer_name: string;
      status: string;
      issued_at: string;
    }>();

  if (!cert) {
    throw new HttpError(404, 'CERTIFICATE_NOT_FOUND', 'Certificate was not found.');
  }

  if (cert.user_id !== authUser.userId) {
    const admin = await loadAdminContext(c);
    if (!hasPermission(admin.roles, 'society.certificates')) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to download this certificate.');
    }
  }

  if (cert.status !== 'Valid') {
    throw new HttpError(409, 'CERTIFICATE_NOT_VALID', 'Only valid certificates can be downloaded.');
  }

  const pdfBytes = generateCertificatePdf({
    certificateNumber: cert.certificate_number,
    holderName: cert.holder_name,
    courseTitle: cert.course_title,
    issuerName: cert.issuer_name,
    issuedAt: cert.issued_at,
    verifyBaseUrl: c.env.PUBLIC_VERIFY_BASE_URL ?? 'https://pixelmintstudiomvs.com/society/verify/',
  });

  return new Response(pdfBytes, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${cert.certificate_number}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
});
