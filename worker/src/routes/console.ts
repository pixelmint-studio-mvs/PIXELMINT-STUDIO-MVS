import { Hono } from 'hono';
import { requireAuth } from '../auth/firebase.js';
import { assertConsoleAuthMethod, getEffectivePermissions, hasPermission, requireAdminPermission } from '../auth/rbac.js';
import { issueCertificateAtomically, maybeAutoIssueCertificate } from '../certificates/auto-issue.js';
import { finalizeAttemptIfExpired, type ExamAttemptRow } from '../exams/engine.js';
import { classifyTalentEnvelope, decryptTalentEnvelope } from '../lib/talent-crypto.js';
import {
  generateReferenceCode,
  nowIso,
  randomBytes,
  randomId,
  sanitizeAuditMetadata,
  sha256Hex,
  toBase64Url,
} from '../lib/crypto.js';
import {
  csvEscape,
  optionalString,
  parseJsonBody,
  requireString,
  safeEmail,
  safeJsonParse,
  sanitizeSlug,
} from '../lib/http.js';
import {
  buildNotificationStatement,
  enqueueAndDispatchEmail,
  resolveStudioReplyTo,
  retryOutboxEntry,
} from '../notifications/service.js';
import {
  buildArenaModerationEmail,
  buildSocietyCertificateEmail,
  buildSocietyWelcomeEmail,
} from '../notifications/templates.js';
import {
  buildIssueAccessKeyStatements,
  createAccessKeyMaterial,
  maskAccessKey,
} from '../security/access-keys.js';
import { rateLimitMiddleware, verifyTurnstileIfConfigured, validateUploadedFile } from '../security/middleware.js';
import { buildServerObjectKey, createStorageAdapter } from '../storage/adapter.js';
import {
  ALLOWED_ENROLLMENT_TRANSITIONS,
  ENROLLMENT_STATUSES,
  HttpError,
  type EnrollmentStatus,
  type HonoAppEnv,
  type RoleCode,
} from '../types.js';

export const consoleRoutes = new Hono<HonoAppEnv>();

const VALID_ROLE_CODES: readonly RoleCode[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'SOCIETY_REVIEWER',
  'COURSE_MANAGER',
  'ARENA_MODERATOR',
  'CONTENT_EDITOR',
];

function auditStatement(
  db: HonoAppEnv['Bindings']['DB'],
  params: {
    actorUserId: string;
    actorRole: string;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Record<string, unknown>;
  }
) {
  return db
    .prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      randomId(),
      params.actorUserId,
      params.actorRole,
      params.action,
      params.targetType,
      params.targetId,
      sanitizeAuditMetadata(params.metadata ?? {}),
      nowIso()
    );
}

consoleRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('Pragma', 'no-cache');
  await next();
});
consoleRoutes.use('*', requireAuth({ requireVerifiedEmail: true }));
consoleRoutes.use('*', async (c, next) => {
  assertConsoleAuthMethod(c.get('authUser')?.signInProvider);
  await next();
});

consoleRoutes.post('/auth/bootstrap', rateLimitMiddleware('console-bootstrap', 5, 300_000), async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c).catch(() => ({} as Record<string, unknown>));
  await verifyTurnstileIfConfigured(
    c.env,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    c.req.header('CF-Connecting-IP')
  );

  const allowedOwner = c.env.OWNER_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  if (!allowedOwner) {
    throw new HttpError(500, 'BOOTSTRAP_UNCONFIGURED', 'OWNER_BOOTSTRAP_EMAIL secret is not configured.');
  }
  if (authUser.email !== allowedOwner) {
    throw new HttpError(403, 'BOOTSTRAP_FORBIDDEN', 'Only the designated studio owner may bootstrap admin access.');
  }

  const existing = await c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM admin_accounts').first<{ cnt: number }>();
  if ((existing?.cnt ?? 0) > 0) {
    throw new HttpError(409, 'ALREADY_BOOTSTRAPPED', 'Admin access has already been bootstrapped.');
  }

  const ts = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO admin_accounts (user_id, status, invited_by, mfa_enforced, last_login_at, created_at, updated_at)
       VALUES (?, 'active', ?, 1, ?, ?, ?)`
    ).bind(authUser.userId, authUser.userId, ts, ts, ts),
    c.env.DB.prepare(
      `INSERT INTO user_roles (user_id, role_code, granted_by, granted_at)
       VALUES (?, 'SUPER_ADMIN', ?, ?)`
    ).bind(authUser.userId, authUser.userId, ts),
    auditStatement(c.env.DB, {
      actorUserId: authUser.userId,
      actorRole: 'SUPER_ADMIN',
      action: 'admin.bootstrap',
      targetType: 'admin_account',
      targetId: authUser.userId,
      metadata: { role: 'SUPER_ADMIN' },
    }),
  ]);

  return c.json(
    {
      ok: true,
      userId: authUser.userId,
      roles: ['SUPER_ADMIN'],
      permissions: getEffectivePermissions(['SUPER_ADMIN']),
    },
    201
  );
});

consoleRoutes.get('/auth/session', rateLimitMiddleware('console-session', 30, 60_000), requireAdminPermission(), async (c) => {
  const authUser = c.get('authUser')!;
  const admin = c.get('adminCtx')!;
  const ts = nowIso();
  await c.env.DB.prepare('UPDATE admin_accounts SET last_login_at = ?, updated_at = ? WHERE user_id = ?')
    .bind(ts, ts, admin.userId)
    .run();

  return c.json({
    user: {
      userId: authUser.userId,
      email: authUser.email,
      fullName: authUser.fullName,
      mfaVerified: authUser.mfaVerified,
    },
    roles: admin.roles,
    primaryRole: admin.primaryRole,
    permissions: getEffectivePermissions(admin.roles),
  });
});

consoleRoutes.get('/dashboard', requireAdminPermission(), async (c) => {
  const admin = c.get('adminCtx')!;
  const db = c.env.DB;
  const [
    enrollmentStats,
    pendingDocs,
    activeKeys,
    validCerts,
    pendingArena,
    openChallenges,
    openInquiries,
    unreviewedTalent,
  ] = await Promise.all([
    db
      .prepare('SELECT status, COUNT(*) AS cnt FROM enrollments WHERE archived_at IS NULL GROUP BY status')
      .all<{ status: string; cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM application_documents WHERE review_status = 'pending' AND archived_at IS NULL")
      .first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM student_access_keys WHERE status = 'active'").first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM certificates WHERE status = 'Valid'").first<{ cnt: number }>(),
    db
      .prepare("SELECT COUNT(*) AS cnt FROM arena_submissions WHERE moderation_status = 'pending'")
      .first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM arena_challenges WHERE status = 'open'").first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) AS cnt FROM contact_inquiries WHERE status = 'new'").first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) AS cnt FROM talent_applications WHERE reviewed = 0').first<{ cnt: number }>(),
  ]);

  const byStatus: Record<string, number> = {};
  let totalEnrollments = 0;
  for (const row of enrollmentStats.results ?? []) {
    byStatus[row.status] = row.cnt;
    totalEnrollments += row.cnt;
  }

  let recentAudits: unknown[] = [];
  if (hasPermission(admin.roles, 'audit.read')) {
    const logs = await db
      .prepare('SELECT id, actor_user_id, actor_role, action, target_type, target_id, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 20')
      .all();
    recentAudits = logs.results ?? [];
  }

  return c.json({
    metrics: {
      totalEnrollments,
      enrollmentsByStatus: byStatus,
      pendingDocuments: pendingDocs?.cnt ?? 0,
      activeAccessKeys: activeKeys?.cnt ?? 0,
      validCertificates: validCerts?.cnt ?? 0,
      pendingArenaSubmissions: pendingArena?.cnt ?? 0,
      openArenaChallenges: openChallenges?.cnt ?? 0,
      newContactInquiries: openInquiries?.cnt ?? 0,
      unreviewedTalentApplications: unreviewedTalent?.cnt ?? 0,
    },
    recentAudits,
  });
});

// ==================== SOCIETY REVIEW & STUDENTS ====================

consoleRoutes.get('/society/enrollments', requireAdminPermission('society.review'), async (c) => {
  const statusFilter = c.req.query('status');
  const cohortFilter = c.req.query('cohortId');
  const search = c.req.query('q')?.trim().toLowerCase();

  const rows = await c.env.DB.prepare(
    `SELECT e.id, e.reference_code, e.student_handle, e.user_id, e.course_id, e.cohort_id, e.status,
            e.submitted_at, e.reviewed_at, e.enrolled_at, e.completed_at,
            u.email, p.full_name, c.title AS course_title, ch.name AS cohort_name,
            (SELECT key_prefix FROM student_access_keys k WHERE k.enrollment_id = e.id AND k.status = 'active' LIMIT 1) AS active_key_prefix,
            (SELECT score_pct FROM exam_attempts ex WHERE ex.enrollment_id = e.id ORDER BY attempt_no DESC LIMIT 1) AS latest_exam_score,
            (SELECT status FROM certificates cert WHERE cert.enrollment_id = e.id LIMIT 1) AS certificate_status
     FROM enrollments e
     JOIN users u ON u.id = e.user_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     JOIN courses c ON c.id = e.course_id
     JOIN cohorts ch ON ch.id = e.cohort_id
     WHERE e.archived_at IS NULL
     ORDER BY e.updated_at DESC`
  ).all<Record<string, unknown>>();

  const filtered = (rows.results ?? []).filter((r) => {
    if (statusFilter && r.status !== statusFilter) return false;
    if (cohortFilter && r.cohort_id !== cohortFilter) return false;
    if (search) {
      const hay = `${r.full_name ?? ''} ${r.email ?? ''} ${r.reference_code ?? ''} ${r.student_handle ?? ''} ${r.course_title ?? ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  return c.json({
    enrollments: filtered.map((r) => ({
      ...r,
      maskedKey: typeof r.active_key_prefix === 'string' ? maskAccessKey(r.active_key_prefix) : null,
    })),
  });
});

consoleRoutes.get('/society/enrollments/:id', requireAdminPermission('society.review'), async (c) => {
  const enrollmentId = c.req.param('id');
  const enrollment = await c.env.DB.prepare(
    `SELECT e.*, u.email, u.email_verified, u.auth_uid, p.*, c.title AS course_title, ch.name AS cohort_name
     FROM enrollments e
     JOIN users u ON u.id = e.user_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     JOIN courses c ON c.id = e.course_id
     JOIN cohorts ch ON ch.id = e.cohort_id
     WHERE e.id = ?`
  )
    .bind(enrollmentId)
    .first<Record<string, unknown>>();

  if (!enrollment) {
    throw new HttpError(404, 'ENROLLMENT_NOT_FOUND', 'Enrollment record not found.');
  }

  const openAttempts = await c.env.DB.prepare(
    'SELECT * FROM exam_attempts WHERE enrollment_id = ? AND submitted_at_ms IS NULL'
  )
    .bind(enrollmentId)
    .all<ExamAttemptRow>();
  for (const att of openAttempts.results ?? []) {
    await finalizeAttemptIfExpired(c.env.DB, att);
  }

  const [docsRes, keysRes, attemptsRes, progressRes, subsRes, certRow, auditRes] = await Promise.all([
    c.env.DB.prepare(
      'SELECT id, original_filename, mime_type, size_bytes, review_status, uploaded_at FROM application_documents WHERE enrollment_id = ? AND archived_at IS NULL'
    )
      .bind(enrollmentId)
      .all(),
    c.env.DB.prepare(
      'SELECT id, key_prefix, key_algorithm, status, issued_by, issued_at, expires_at, revoked_by, revoked_at, revoke_reason FROM student_access_keys WHERE enrollment_id = ? ORDER BY issued_at DESC'
    )
      .bind(enrollmentId)
      .all<{
        id: string;
        key_prefix: string;
        key_algorithm: string;
        status: string;
        issued_by: string | null;
        issued_at: string;
        expires_at: string | null;
        revoked_by: string | null;
        revoked_at: string | null;
        revoke_reason: string | null;
      }>(),
    c.env.DB.prepare('SELECT * FROM exam_attempts WHERE enrollment_id = ? ORDER BY attempt_no DESC')
      .bind(enrollmentId)
      .all(),
    c.env.DB.prepare('SELECT lesson_id, completed, completed_at FROM learning_progress WHERE enrollment_id = ?')
      .bind(enrollmentId)
      .all(),
    c.env.DB.prepare(
      `SELECT s.*, a.title AS assessment_title, a.kind
       FROM assessment_submissions s
       JOIN assessments a ON a.id = s.assessment_id
       WHERE s.enrollment_id = ?`
    )
      .bind(enrollmentId)
      .all(),
    c.env.DB.prepare('SELECT * FROM certificates WHERE enrollment_id = ?').bind(enrollmentId).first(),
    c.env.DB.prepare(
      "SELECT id, actor_user_id, actor_role, action, metadata_json, created_at FROM audit_logs WHERE target_id = ? ORDER BY created_at DESC LIMIT 30"
    )
      .bind(enrollmentId)
      .all(),
  ]);

  return c.json({
    enrollment,
    documents: docsRes.results ?? [],
    accessKeys: (keysRes.results ?? []).map((k) => ({
      ...k,
      maskedKey: maskAccessKey(k.key_prefix),
    })),
    examAttempts: attemptsRes.results ?? [],
    learningProgress: progressRes.results ?? [],
    assessmentSubmissions: subsRes.results ?? [],
    certificate: certRow ?? null,
    auditHistory: auditRes.results ?? [],
  });
});

consoleRoutes.patch('/society/enrollments/:id/status', requireAdminPermission('society.review'), async (c) => {
  const admin = c.get('adminCtx')!;
  const enrollmentId = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const nextStatus = requireString(body.status, 'status', 60) as EnrollmentStatus;

  if (!ENROLLMENT_STATUSES.includes(nextStatus)) {
    throw new HttpError(400, 'INVALID_STATUS', 'Unsupported enrollment status value.');
  }

  const existing = await c.env.DB.prepare(
    'SELECT id, user_id, status FROM enrollments WHERE id = ? AND archived_at IS NULL'
  )
    .bind(enrollmentId)
    .first<{ id: string; user_id: string; status: EnrollmentStatus }>();

  if (!existing) {
    throw new HttpError(404, 'ENROLLMENT_NOT_FOUND', 'Enrollment not found.');
  }

  const allowedNext = ALLOWED_ENROLLMENT_TRANSITIONS[existing.status] ?? [];
  const forceTransition = body.forceTransition === true;
  if (nextStatus !== existing.status && !allowedNext.includes(nextStatus)) {
    if (!forceTransition || !hasPermission(admin.roles, 'audit.read')) {
      throw new HttpError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Cannot transition enrollment directly from ${existing.status} to ${nextStatus}.`
      );
    }
  }

  const reviewNotes = optionalString(body.reviewNotes, 2000);
  const reason = optionalString(body.reason, 1000);
  const liveUpiVerified = body.liveUpiVerified === true ? 1 : 0;
  const liveMeetUrl = optionalString(body.liveMeetUrl, 500);
  const ts = nowIso();

  const notif = buildNotificationStatement(c.env.DB, {
    userId: existing.user_id,
    category: 'enrollment',
    title: `Enrollment status: ${nextStatus}`,
    body: reason ?? `Your PixelMint Society application moved to ${nextStatus}.`,
    linkPath: '/society/',
  });

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE enrollments
       SET status = ?,
           reviewer_id = ?,
           reviewed_at = ?,
           review_notes = COALESCE(?, review_notes),
           rejection_or_info_reason = COALESCE(?, rejection_or_info_reason),
           live_upi_verified = CASE WHEN ? = 1 THEN 1 ELSE live_upi_verified END,
           live_meet_url = COALESCE(?, live_meet_url),
           admitted_at = CASE WHEN ? IN ('Approved', 'Enrolled') THEN COALESCE(admitted_at, ?) ELSE admitted_at END,
           waitlist_state = CASE WHEN ? IN ('Approved', 'Enrolled') THEN 'standard' ELSE waitlist_state END,
           enrolled_at = CASE WHEN ? = 'Enrolled' THEN COALESCE(enrolled_at, ?) ELSE enrolled_at END,
           completed_at = CASE WHEN ? = 'Completed' THEN COALESCE(completed_at, ?) ELSE completed_at END,
           last_activity_at = ?,
           updated_at = ?
       WHERE id = ?`
    ).bind(
      nextStatus,
      admin.userId,
      ts,
      reviewNotes,
      reason,
      liveUpiVerified,
      liveMeetUrl,
      nextStatus,
      ts,
      nextStatus,
      nextStatus,
      ts,
      nextStatus,
      ts,
      ts,
      ts,
      existing.id
    ),
    notif.statement,
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'enrollment.status.change',
      targetType: 'enrollment',
      targetId: existing.id,
      metadata: { from: existing.status, to: nextStatus, forceTransition },
    }),
  ]);

  let certResult: { issued: boolean; certificate: unknown } = { issued: false, certificate: null };
  if (nextStatus === 'Completed') {
    certResult = await maybeAutoIssueCertificate(c.env.DB, {
      enrollmentId: existing.id,
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      reason: 'auto_completed_on_status',
      env: c.env,
    });
  }

  if (nextStatus === 'Approved' || nextStatus === 'Enrolled') {
    const info = await c.env.DB.prepare(
      `SELECT e.reference_code, e.student_handle, e.live_meet_url, u.email, p.full_name, c.title AS course_title, ch.name AS cohort_name
       FROM enrollments e
       JOIN users u ON u.id = e.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       JOIN courses c ON c.id = e.course_id
       JOIN cohorts ch ON ch.id = e.cohort_id
       WHERE e.id = ?`
    )
      .bind(existing.id)
      .first<{
        reference_code: string;
        student_handle: string | null;
        live_meet_url: string | null;
        email: string;
        full_name: string | null;
        course_title: string;
        cohort_name: string;
      }>();

    if (info?.email) {
      const tpl = buildSocietyWelcomeEmail({
        siteUrl: c.env.PUBLIC_SITE_URL,
        replyTo: resolveStudioReplyTo(c.env),
        fullName: info.full_name ?? 'Student',
        studentHandle: info.student_handle ?? info.reference_code,
        referenceCode: info.reference_code,
        courseTitle: info.course_title,
        cohortName: info.cohort_name,
        status: nextStatus,
      });
      await enqueueAndDispatchEmail(c.env, c.env.DB, {
        idempotencyKey: `society:welcome:${existing.id}:${nextStatus}`,
        recipientEmail: info.email,
        recipientType: 'student',
        userId: existing.user_id,
        notificationId: notif.id,
        programme: 'society',
        templateName: 'society_welcome',
        subject: tpl.subject,
        htmlBody: tpl.htmlBody,
        textBody: tpl.textBody,
        metadata: { enrollmentId: existing.id, status: nextStatus },
      });
    }
  }

  return c.json({
    ok: true,
    status: certResult.issued ? 'Certificate Issued' : nextStatus,
    updatedAt: ts,
    autoCertified: certResult.issued,
    certificate: certResult.certificate,
  });
});

consoleRoutes.post(
  '/society/assessments/:submissionId/review',
  requireAdminPermission('society.review'),
  async (c) => {
    const admin = c.get('adminCtx')!;
    const submissionId = c.req.param('submissionId');
    const body = await parseJsonBody<Record<string, unknown>>(c);
    const reviewStatus = requireString(body.reviewStatus, 'reviewStatus', 40);
    if (reviewStatus !== 'approved' && reviewStatus !== 'changes_requested') {
      throw new HttpError(400, 'INVALID_REVIEW_STATUS', 'reviewStatus must be approved or changes_requested.');
    }
    const feedback = optionalString(body.feedback, 2000);

    const sub = await c.env.DB.prepare(
      'SELECT id, user_id, enrollment_id FROM assessment_submissions WHERE id = ?'
    )
      .bind(submissionId)
      .first<{ id: string; user_id: string; enrollment_id: string }>();

    if (!sub) {
      throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Assessment submission not found.');
    }

    const ts = nowIso();
    const notif = buildNotificationStatement(c.env.DB, {
      userId: sub.user_id,
      category: 'assessment',
      title: `Assessment review: ${reviewStatus}`,
      body: feedback ?? 'Your submitted coursework assessment was reviewed.',
      linkPath: '/society/',
    });

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE assessment_submissions
         SET review_status = ?, feedback = ?, reviewed_by = ?, reviewed_at = ?
         WHERE id = ?`
      ).bind(reviewStatus, feedback, admin.userId, ts, sub.id),
      notif.statement,
      auditStatement(c.env.DB, {
        actorUserId: admin.userId,
        actorRole: admin.primaryRole,
        action: 'assessment.reviewed',
        targetType: 'assessment_submission',
        targetId: sub.id,
        metadata: { enrollmentId: sub.enrollment_id, reviewStatus },
      }),
    ]);

    const certResult =
      reviewStatus === 'approved'
        ? await maybeAutoIssueCertificate(c.env.DB, {
            enrollmentId: sub.enrollment_id,
            actorUserId: admin.userId,
            actorRole: admin.primaryRole,
            reason: 'auto_completed_on_assessment_approval',
            env: c.env,
          })
        : { issued: false, certificate: null };

    return c.json({
      ok: true,
      reviewStatus,
      autoCertified: certResult.issued,
      certificate: certResult.certificate,
    });
  }
);

consoleRoutes.post(
  '/society/exams/attempts/:attemptId/override',
  requireAdminPermission('society.exam.override'),
  async (c) => {
    const admin = c.get('adminCtx')!;
    const attemptId = c.req.param('attemptId');
    const body = await parseJsonBody<Record<string, unknown>>(c);
    const reason = requireString(body.reason, 'reason', 1000);
    const passed = body.passed === true ? 1 : 0;
    const scorePct =
      typeof body.scorePct === 'number' && Number.isFinite(body.scorePct)
        ? Math.max(0, Math.min(100, Math.round(body.scorePct)))
        : null;

    const att = await c.env.DB.prepare(
      'SELECT id, enrollment_id, user_id, score_pct FROM exam_attempts WHERE id = ?'
    )
      .bind(attemptId)
      .first<{ id: string; enrollment_id: string; user_id: string; score_pct: number | null }>();

    if (!att) {
      throw new HttpError(404, 'ATTEMPT_NOT_FOUND', 'Exam attempt not found.');
    }

    const ts = nowIso();
    const notif = buildNotificationStatement(c.env.DB, {
      userId: att.user_id,
      category: 'exam',
      title: 'Exam result reviewed by committee',
      body: `Reviewer updated your entrance exam evaluation (${passed === 1 ? 'Passed' : 'Not passed'}).`,
      linkPath: '/society/',
    });

    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE exam_attempts
         SET passed = ?, score_pct = COALESCE(?, score_pct), override_notes = ?, reviewed_by = ?,
             submitted_at_ms = COALESCE(submitted_at_ms, ?)
         WHERE id = ?`
      ).bind(passed, scorePct, reason, admin.userId, Date.now(), att.id),
      c.env.DB.prepare(
        `UPDATE enrollments
         SET status = CASE WHEN ? = 1 AND status IN ('Exam Pending', 'Exam Completed', 'Submitted', 'Under Review') THEN 'Approved' ELSE status END,
             updated_at = ?
         WHERE id = ?`
      ).bind(passed, ts, att.enrollment_id),
      notif.statement,
      auditStatement(c.env.DB, {
        actorUserId: admin.userId,
        actorRole: admin.primaryRole,
        action: 'exam.override',
        targetType: 'exam_attempt',
        targetId: att.id,
        metadata: { enrollmentId: att.enrollment_id, passed, scorePct: scorePct ?? att.score_pct, reason },
      }),
    ]);

    return c.json({ ok: true, passed: passed === 1 });
  }
);

// ==================== ACCESS KEYS ====================

consoleRoutes.post('/society/keys/issue', requireAdminPermission('society.keys'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const enrollmentId = requireString(body.enrollmentId, 'enrollmentId', 80);
  const reason = optionalString(body.reason, 400) ?? 'admin_issued';
  const expiresAt = optionalString(body.expiresAt, 80);

  const enrollment = await c.env.DB.prepare(
    `SELECT e.id, e.user_id, e.status, c.title AS course_title
     FROM enrollments e
     JOIN courses c ON c.id = e.course_id
     WHERE e.id = ? AND e.archived_at IS NULL`
  )
    .bind(enrollmentId)
    .first<{ id: string; user_id: string; status: string; course_title: string }>();

  if (!enrollment) {
    throw new HttpError(404, 'ENROLLMENT_NOT_FOUND', 'Enrollment not found.');
  }

  const material = await createAccessKeyMaterial(c.env);
  const stmts = buildIssueAccessKeyStatements(c.env.DB, {
    material,
    userId: enrollment.user_id,
    enrollmentId: enrollment.id,
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    reason,
    expiresAt,
    notifyTitle: 'Student access key issued',
    notifyBody: `An access key (${maskAccessKey(material.keyPrefix)}) was issued for ${enrollment.course_title}.`,
  });

  await c.env.DB.batch(stmts);
  return c.json(
    {
      ok: true,
      keyId: material.keyId,
      keyPrefix: material.keyPrefix,
      maskedKey: maskAccessKey(material.keyPrefix),
      rawKey: material.rawKey,
      warning: 'Shown once only. Deliver securely or have the student recover it inside their signed-in portal.',
    },
    201
  );
});

consoleRoutes.post('/society/keys/:keyId/revoke', requireAdminPermission('society.keys'), async (c) => {
  const admin = c.get('adminCtx')!;
  const keyId = c.req.param('keyId');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const reason = requireString(body.reason, 'reason', 500);

  const keyRow = await c.env.DB.prepare(
    "SELECT id, user_id, enrollment_id, key_prefix FROM student_access_keys WHERE id = ? AND status = 'active'"
  )
    .bind(keyId)
    .first<{ id: string; user_id: string; enrollment_id: string; key_prefix: string }>();

  if (!keyRow) {
    throw new HttpError(404, 'ACTIVE_KEY_NOT_FOUND', 'Active access key not found.');
  }

  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: keyRow.user_id,
    category: 'access_key',
    title: 'Student access key revoked',
    body: `Access key ${maskAccessKey(keyRow.key_prefix)} was revoked by administration.`,
    linkPath: '/society/',
  });

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE student_access_keys
       SET status = 'revoked', revoked_by = ?, revoked_at = ?, revoke_reason = ?
       WHERE id = ?`
    ).bind(admin.userId, ts, reason, keyRow.id),
    notif.statement,
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'key.revoke',
      targetType: 'student_access_key',
      targetId: keyRow.id,
      metadata: { enrollmentId: keyRow.enrollment_id, keyPrefix: keyRow.key_prefix, reason },
    }),
  ]);

  return c.json({ ok: true, revokedAt: ts });
});

// ==================== CERTIFICATES ====================

consoleRoutes.post('/society/certificates/issue', requireAdminPermission('society.certificates'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const enrollmentId = requireString(body.enrollmentId, 'enrollmentId', 80);
  const adminOverride = body.adminOverride === true;
  const overrideReason = optionalString(body.overrideReason, 500);

  const enrollment = await c.env.DB.prepare(
    `SELECT e.id, e.user_id, e.course_id, e.status, e.student_handle, u.email, p.full_name, c.title AS course_title
     FROM enrollments e
     JOIN courses c ON c.id = e.course_id
     JOIN users u ON u.id = e.user_id
     LEFT JOIN user_profiles p ON p.user_id = e.user_id
     WHERE e.id = ? AND e.archived_at IS NULL`
  )
    .bind(enrollmentId)
    .first<{
      id: string;
      user_id: string;
      course_id: string;
      status: string;
      student_handle: string | null;
      email: string;
      full_name: string | null;
      course_title: string;
    }>();

  if (!enrollment) {
    throw new HttpError(404, 'ENROLLMENT_NOT_FOUND', 'Enrollment not found.');
  }

  if (!['Enrolled', 'Completed', 'Certificate Issued'].includes(enrollment.status)) {
    throw new HttpError(
      409,
      'ENROLLMENT_INELIGIBLE',
      'Enrollment must be Enrolled or Completed before issuing a certificate.'
    );
  }

  const existingCert = await c.env.DB.prepare('SELECT id, status FROM certificates WHERE enrollment_id = ?')
    .bind(enrollment.id)
    .first<{ id: string; status: string }>();
  if (existingCert) {
    throw new HttpError(409, 'CERTIFICATE_ALREADY_EXISTS', 'A certificate lineage already exists; use reissue.');
  }

  const canBypass = adminOverride && Boolean(overrideReason) && hasPermission(admin.roles, 'audit.read');
  if (!canBypass) {
    const [lessonCounts, assessmentCounts] = await Promise.all([
      c.env.DB.prepare(
        `SELECT
           (SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id = ? AND l.published = 1) AS total_lessons,
           (SELECT COUNT(*) FROM learning_progress lp WHERE lp.enrollment_id = ? AND lp.completed = 1) AS completed_lessons`
      )
        .bind(enrollment.course_id, enrollment.id)
        .first<{ total_lessons: number; completed_lessons: number }>(),
      c.env.DB.prepare(
        `SELECT
           (SELECT COUNT(*) FROM assessments a WHERE a.course_id = ? AND a.required = 1) AS total_required,
           (SELECT COUNT(*) FROM assessment_submissions s JOIN assessments a ON a.id = s.assessment_id WHERE s.enrollment_id = ? AND a.required = 1 AND s.review_status = 'approved') AS approved_count`
      )
        .bind(enrollment.course_id, enrollment.id)
        .first<{ total_required: number; approved_count: number }>(),
    ]);

    if ((lessonCounts?.total_lessons ?? 0) > 0 && (lessonCounts?.completed_lessons ?? 0) < (lessonCounts?.total_lessons ?? 0)) {
      throw new HttpError(409, 'COURSE_INCOMPLETE', 'Student has not completed all required published lessons.');
    }
    if ((assessmentCounts?.total_required ?? 0) > 0 && (assessmentCounts?.approved_count ?? 0) < (assessmentCounts?.total_required ?? 0)) {
      throw new HttpError(409, 'ASSESSMENTS_INCOMPLETE', 'Required assessments must be approved before certification.');
    }
  }

  const holderName = optionalString(body.holderName, 140) ?? enrollment.full_name ?? 'PixelMint Graduate';
  const courseTitle = optionalString(body.courseTitle, 180) ?? enrollment.course_title;
  const issuerName = optionalString(body.issuerName, 140) ?? 'PixelMint Society';

  const result = await issueCertificateAtomically(c.env.DB, {
    enrollmentId: enrollment.id,
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    holderName,
    courseTitle,
    issuerName,
    autoIssued: false,
    reason: canBypass ? `manual_override: ${overrideReason}` : 'manual_verified_issue',
    auditAction: 'cert.issue',
    adminOverride: canBypass,
    env: c.env,
  });

  if (!result.certificate) {
    throw new HttpError(500, 'CERTIFICATE_ISSUE_FAILED', 'Certificate could not be issued.');
  }

  return c.json(
    {
      ok: true,
      certificateId: result.certificate.id,
      certificateNumber: result.certificate.certificate_number,
      status: result.certificate.status,
      issuedAt: result.certificate.issued_at,
    },
    201
  );
});

consoleRoutes.post('/society/certificates/:id/revoke', requireAdminPermission('society.certificates'), async (c) => {
  const admin = c.get('adminCtx')!;
  const certId = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const reason = requireString(body.reason, 'reason', 500);

  const cert = await c.env.DB.prepare('SELECT id, certificate_number, user_id, status FROM certificates WHERE id = ?')
    .bind(certId)
    .first<{ id: string; certificate_number: string; user_id: string; status: string }>();
  if (!cert) {
    throw new HttpError(404, 'CERTIFICATE_NOT_FOUND', 'Certificate not found.');
  }

  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: cert.user_id,
    category: 'certificate',
    title: 'Certificate revoked',
    body: `Certificate ${cert.certificate_number} was marked Revoked.`,
    linkPath: '/society/',
  });

  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE certificates SET status = 'Revoked', revoked_by = ?, revoked_at = ?, revoke_reason = ? WHERE id = ?"
    ).bind(admin.userId, ts, reason, cert.id),
    notif.statement,
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cert.revoke',
      targetType: 'certificate',
      targetId: cert.id,
      metadata: { certificateNumber: cert.certificate_number, reason },
    }),
  ]);

  return c.json({ ok: true, status: 'Revoked', revokedAt: ts });
});

consoleRoutes.post('/society/certificates/:id/reissue', requireAdminPermission('society.certificates'), async (c) => {
  const admin = c.get('adminCtx')!;
  const certId = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const rotateNumber = body.rotateNumber === true;

  const cert = await c.env.DB.prepare(
    'SELECT id, certificate_number, user_id, holder_name, course_title FROM certificates WHERE id = ?'
  )
    .bind(certId)
    .first<{
      id: string;
      certificate_number: string;
      user_id: string;
      holder_name: string;
      course_title: string;
    }>();
  if (!cert) {
    throw new HttpError(404, 'CERTIFICATE_NOT_FOUND', 'Certificate not found.');
  }

  const holderName = optionalString(body.holderName, 140) ?? cert.holder_name;
  const courseTitle = optionalString(body.courseTitle, 180) ?? cert.course_title;
  const nextNumber = rotateNumber ? generateReferenceCode('PMS') : cert.certificate_number;
  const newTokenHash = await sha256Hex(toBase64Url(randomBytes(32)));
  const ts = nowIso();

  const statements = [
    c.env.DB.prepare(
      `UPDATE certificates
       SET certificate_number = ?, holder_name = ?, course_title = ?, verification_token_hash = ?,
           status = 'Valid', revoked_by = NULL, revoked_at = NULL, revoke_reason = NULL,
           issued_at = ?, reissue_count = reissue_count + 1
       WHERE id = ?`
    ).bind(nextNumber, holderName, courseTitle, newTokenHash, ts, cert.id),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cert.reissue',
      targetType: 'certificate',
      targetId: cert.id,
      metadata: {
        previousCertificateNumber: cert.certificate_number,
        certificateNumber: nextNumber,
        rotateNumber,
      },
    }),
  ];

  if (rotateNumber && nextNumber !== cert.certificate_number) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO superseded_certificates (certificate_number, current_certificate_id, superseded_at)
         VALUES (?, ?, ?)
         ON CONFLICT(certificate_number) DO UPDATE SET
           current_certificate_id = excluded.current_certificate_id,
           superseded_at = excluded.superseded_at`
      ).bind(cert.certificate_number, cert.id, ts)
    );
  }

  await c.env.DB.batch(statements);

  return c.json({
    ok: true,
    status: 'Valid',
    certificateNumber: nextNumber,
    supersededNumber: rotateNumber ? cert.certificate_number : null,
    reissuedAt: ts,
  });
});

// ==================== COURSES, COHORTS & EXAMS AUTHORING ====================

consoleRoutes.get('/society/courses', requireAdminPermission('society.courses'), async (c) => {
  const [courses, cohorts, exams] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM courses ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT * FROM cohorts ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT * FROM entrance_exams ORDER BY created_at DESC').all(),
  ]);
  return c.json({
    courses: courses.results ?? [],
    cohorts: cohorts.results ?? [],
    exams: exams.results ?? [],
  });
});

consoleRoutes.post('/society/courses', requireAdminPermission('society.courses'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const title = requireString(body.title, 'title', 160);
  const id = sanitizeSlug(optionalString(body.id, 64) ?? title) || randomId();
  const slug = sanitizeSlug(optionalString(body.slug, 80) ?? id);
  const description = requireString(body.description, 'description', 3000);
  const outcomes = Array.isArray(body.outcomes) ? body.outcomes : [];
  const capstoneBrief = optionalString(body.capstoneBrief, 2000) ?? '';
  const ts = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO courses
       (id, slug, title, description, outcomes_json, capstone_brief, self_weeks, live_weeks, live_price_inr,
        mode, eligibility, verified, published, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      slug,
      title,
      description,
      JSON.stringify(outcomes),
      capstoneBrief,
      typeof body.selfWeeks === 'number' ? body.selfWeeks : null,
      typeof body.liveWeeks === 'number' ? body.liveWeeks : null,
      typeof body.livePriceInr === 'number' ? body.livePriceInr : null,
      optionalString(body.mode, 40) ?? 'self-paced',
      optionalString(body.eligibility, 400),
      body.verified === true ? 1 : 0,
      body.published === true ? 1 : 0,
      ts,
      ts
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'course.create',
      targetType: 'course',
      targetId: id,
    }),
  ]);

  return c.json({ ok: true, id, slug }, 201);
});

consoleRoutes.put('/society/courses/:id', requireAdminPermission('society.courses'), async (c) => {
  const admin = c.get('adminCtx')!;
  const id = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const ts = nowIso();

  const res = await c.env.DB.prepare(
    `UPDATE courses
     SET title = COALESCE(?, title),
         description = COALESCE(?, description),
         outcomes_json = COALESCE(?, outcomes_json),
         capstone_brief = COALESCE(?, capstone_brief),
         verified = COALESCE(?, verified),
         published = COALESCE(?, published),
         updated_at = ?
     WHERE id = ?`
  )
    .bind(
      optionalString(body.title, 160),
      optionalString(body.description, 3000),
      Array.isArray(body.outcomes) ? JSON.stringify(body.outcomes) : null,
      optionalString(body.capstoneBrief, 2000),
      typeof body.verified === 'boolean' ? (body.verified ? 1 : 0) : null,
      typeof body.published === 'boolean' ? (body.published ? 1 : 0) : null,
      ts,
      id
    )
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }

  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'course.update',
    targetType: 'course',
    targetId: id,
  }).run();

  return c.json({ ok: true, updatedAt: ts });
});

consoleRoutes.patch('/society/cohorts/:id', requireAdminPermission('society.courses'), async (c) => {
  const admin = c.get('adminCtx')!;
  const id = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const status = optionalString(body.status, 30);
  if (status && !['upcoming', 'open', 'closed', 'completed', 'archived'].includes(status)) {
    throw new HttpError(400, 'INVALID_COHORT_STATUS', 'Unsupported cohort status.');
  }
  const res = await c.env.DB.prepare(
    `UPDATE cohorts
     SET name = COALESCE(?, name),
         status = COALESCE(?, status),
         exam_required = COALESCE(?, exam_required)
     WHERE id = ?`
  )
    .bind(
      optionalString(body.name, 140),
      status,
      typeof body.examRequired === 'boolean' ? (body.examRequired ? 1 : 0) : null,
      id
    )
    .run();
  if ((res.meta?.changes ?? 0) === 0) {
    throw new HttpError(404, 'COHORT_NOT_FOUND', 'Cohort not found.');
  }
  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'cohort.update',
    targetType: 'cohort',
    targetId: id,
    metadata: { status: status ?? undefined },
  }).run();
  return c.json({ ok: true });
});

consoleRoutes.post('/society/courses/:courseId/modules', requireAdminPermission('society.courses'), async (c) => {
  const courseId = c.req.param('courseId');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const title = requireString(body.title, 'title', 160);
  const position = typeof body.position === 'number' && Number.isInteger(body.position) ? body.position : 1;
  const id = optionalString(body.id, 80) ?? randomId();
  await c.env.DB.prepare(
    `INSERT INTO course_modules (id, course_id, position, title, summary)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, summary = excluded.summary`
  )
    .bind(id, courseId, position, title, optionalString(body.summary, 600))
    .run();
  return c.json({ ok: true, id }, 201);
});

consoleRoutes.post('/society/modules/:moduleId/lessons', requireAdminPermission('society.courses'), async (c) => {
  const moduleId = c.req.param('moduleId');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const title = requireString(body.title, 'title', 160);
  const contentMd = requireString(body.contentMd, 'contentMd', 8000);
  const position = typeof body.position === 'number' && Number.isInteger(body.position) ? body.position : 1;
  const id = optionalString(body.id, 80) ?? randomId();
  await c.env.DB.prepare(
    `INSERT INTO course_lessons (id, module_id, position, title, content_md, published)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, content_md = excluded.content_md, published = excluded.published`
  )
    .bind(id, moduleId, position, title, contentMd, body.published === false ? 0 : 1)
    .run();
  return c.json({ ok: true, id }, 201);
});

consoleRoutes.get('/society/exams/:examId', requireAdminPermission('society.courses'), async (c) => {
  const examId = c.req.param('examId');
  const [exam, questions] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM entrance_exams WHERE id = ?').bind(examId).first(),
    c.env.DB.prepare('SELECT * FROM exam_questions WHERE exam_id = ?').bind(examId).all(),
  ]);
  if (!exam) throw new HttpError(404, 'EXAM_NOT_FOUND', 'Entrance exam not found.');
  return c.json({ exam, questions: questions.results ?? [] });
});

consoleRoutes.post('/society/announcements', requireAdminPermission('society.courses'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const scope = requireString(body.scope, 'scope', 20);
  if (!['society', 'arena', 'global'].includes(scope)) {
    throw new HttpError(400, 'INVALID_SCOPE', 'Scope must be society, arena, or global.');
  }
  const id = randomId();
  const ts = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO announcements (id, scope, cohort_id, title, body, published, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      scope,
      optionalString(body.cohortId, 80),
      requireString(body.title, 'title', 160),
      requireString(body.body, 'body', 3000),
      body.published === false ? 0 : 1,
      admin.userId,
      ts
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'announcement.create',
      targetType: 'announcement',
      targetId: id,
    }),
  ]);
  return c.json({ ok: true, id }, 201);
});

consoleRoutes.post('/society/enrollments/:id/notify', requireAdminPermission('society.review'), async (c) => {
  const admin = c.get('adminCtx')!;
  const enrollmentId = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const title = requireString(body.title, 'title', 160);
  const message = requireString(body.body, 'body', 2000);

  const enr = await c.env.DB.prepare('SELECT id, user_id FROM enrollments WHERE id = ? AND archived_at IS NULL')
    .bind(enrollmentId)
    .first<{ id: string; user_id: string }>();
  if (!enr) throw new HttpError(404, 'ENROLLMENT_NOT_FOUND', 'Enrollment not found.');

  const notif = buildNotificationStatement(c.env.DB, {
    userId: enr.user_id,
    category: 'admin_notice',
    title,
    body: message,
    linkPath: '/society/',
  });
  await c.env.DB.batch([
    notif.statement,
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'enrollment.notify',
      targetType: 'enrollment',
      targetId: enr.id,
    }),
  ]);
  return c.json({ ok: true, notificationId: notif.id }, 201);
});

consoleRoutes.post('/society/documents/:docId/review', requireAdminPermission('society.review'), async (c) => {
  const admin = c.get('adminCtx')!;
  const docId = c.req.param('docId');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const reviewStatus = requireString(body.reviewStatus, 'reviewStatus', 30);
  if (!['pending', 'approved', 'rejected'].includes(reviewStatus)) {
    throw new HttpError(400, 'INVALID_REVIEW_STATUS', 'reviewStatus must be pending, approved, or rejected.');
  }
  const res = await c.env.DB.prepare('UPDATE application_documents SET review_status = ? WHERE id = ?')
    .bind(reviewStatus, docId)
    .run();
  if ((res.meta?.changes ?? 0) === 0) throw new HttpError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'document.review',
    targetType: 'application_document',
    targetId: docId,
    metadata: { reviewStatus },
  }).run();
  return c.json({ ok: true, reviewStatus });
});

consoleRoutes.get('/society/certificates', requireAdminPermission('society.certificates'), async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT cert.*, e.reference_code
     FROM certificates cert
     JOIN enrollments e ON e.id = cert.enrollment_id
     ORDER BY cert.issued_at DESC LIMIT 200`
  ).all();
  return c.json({ certificates: rows.results ?? [] });
});

consoleRoutes.post('/society/cohorts', requireAdminPermission('society.courses'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const courseId = requireString(body.courseId, 'courseId', 80);
  const name = requireString(body.name, 'name', 140);
  const id = optionalString(body.id, 80) ?? randomId();
  const status = optionalString(body.status, 30) ?? 'open';
  const examRequired = body.examRequired === false ? 0 : 1;
  const ts = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO cohorts (id, course_id, name, status, exam_required, opens_at, closes_at, starts_at, ends_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      id,
      courseId,
      name,
      status,
      examRequired,
      optionalString(body.opensAt, 60),
      optionalString(body.closesAt, 60),
      optionalString(body.startsAt, 60),
      optionalString(body.endsAt, 60),
      ts
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cohort.create',
      targetType: 'cohort',
      targetId: id,
      metadata: { courseId, status },
    }),
  ]);

  return c.json({ ok: true, id }, 201);
});

consoleRoutes.post('/society/exams', requireAdminPermission('society.courses'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const id = optionalString(body.id, 80) ?? randomId();
  const cohortId = optionalString(body.cohortId, 80);
  const title = requireString(body.title, 'title', 160);
  const instructions = requireString(body.instructions, 'instructions', 2000);
  const durationMinutes = typeof body.durationMinutes === 'number' ? Math.max(1, body.durationMinutes) : 15;
  const questionCount = typeof body.questionCount === 'number' ? Math.max(1, body.questionCount) : 30;
  const passThresholdPct = typeof body.passThresholdPct === 'number' ? Math.max(1, Math.min(100, body.passThresholdPct)) : 60;
  const ts = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO entrance_exams
       (id, cohort_id, title, instructions, duration_minutes, question_count, pass_threshold_pct, published, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, cohortId, title, instructions, durationMinutes, questionCount, passThresholdPct, body.published === false ? 0 : 1, ts, ts),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'exam.create',
      targetType: 'entrance_exam',
      targetId: id,
    }),
  ]);

  return c.json({ ok: true, id }, 201);
});

consoleRoutes.post('/society/exams/:examId/questions', requireAdminPermission('society.courses'), async (c) => {
  const examId = c.req.param('examId');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const prompt = requireString(body.prompt, 'prompt', 1000);
  if (!Array.isArray(body.choices) || body.choices.length < 2) {
    throw new HttpError(400, 'INVALID_CHOICES', 'At least 2 choices are required.');
  }
  const correctIndex = body.correctIndex;
  if (typeof correctIndex !== 'number' || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= body.choices.length) {
    throw new HttpError(400, 'INVALID_CORRECT_INDEX', 'correctIndex must match an available choice.');
  }
  const id = randomId();
  await c.env.DB.prepare(
    'INSERT INTO exam_questions (id, exam_id, prompt, choices_json, correct_index, active) VALUES (?, ?, ?, ?, ?, 1)'
  )
    .bind(id, examId, prompt, JSON.stringify(body.choices), correctIndex)
    .run();

  return c.json({ ok: true, id }, 201);
});

// ==================== ARENA MODERATION & RESULTS ====================

consoleRoutes.get('/arena/submissions', requireAdminPermission('arena.moderate'), async (c) => {
  const status = c.req.query('status');
  const [rows, revRows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT s.*, ch.title AS challenge_title, u.email, p.full_name, r.reference_code, r.arena_handle
       FROM arena_submissions s
       JOIN arena_challenges ch ON ch.id = s.challenge_id
       JOIN arena_registrations r ON r.id = s.registration_id
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE COALESCE(s.submission_state, 'submitted') = 'submitted'
       ORDER BY s.submitted_at DESC`
    ).all<Record<string, unknown>>(),
    c.env.DB.prepare(
      `SELECT submission_id, decision, notes, entrant_feedback, jury_private_notes, rubric_breakdown_json, created_at
       FROM arena_reviews
       ORDER BY created_at DESC`
    ).all<{
      submission_id: string;
      decision: string;
      notes: string | null;
      entrant_feedback: string | null;
      jury_private_notes: string | null;
      rubric_breakdown_json: string | null;
      created_at: string;
    }>(),
  ]);

  const latestReviewBySub = new Map<string, Record<string, unknown>>();
  for (const rv of revRows.results ?? []) {
    if (!latestReviewBySub.has(rv.submission_id)) {
      latestReviewBySub.set(rv.submission_id, rv);
    }
  }

  const filtered = (rows.results ?? [])
    .filter((r) => !status || r.moderation_status === status)
    .map((r) => ({
      ...r,
      latest_review: latestReviewBySub.get(String(r.id)) ?? null,
    }));
  return c.json({ submissions: filtered });
});

consoleRoutes.post('/arena/challenges', requireAdminPermission('arena.moderate'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const title = requireString(body.title, 'title', 160);
  const id = optionalString(body.id, 80) ?? randomId();
  const slug = sanitizeSlug(optionalString(body.slug, 80) ?? title);
  const description = requireString(body.description, 'description', 3000);
  const category = requireString(body.category, 'category', 100);
  const status = optionalString(body.status, 30) ?? 'open';
  const timezone = optionalString(body.timezone, 60) ?? 'Asia/Kolkata';
  const ts = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO arena_challenges
       (id, slug, title, description, category, rules_md, judging_criteria_json, status, briefs_json,
        starts_at, ends_at, timezone, allowed_tools_json, deliverables_json, policy_version, human_only_enforced, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '2026-11-arena-human-v1', 1, ?, ?)`
    ).bind(
      id,
      slug,
      title,
      description,
      category,
      optionalString(body.rulesMd, 6000) ??
        '100% human-created, human-judged competition. No generative AI final imagery or automated layouts.',
      JSON.stringify(Array.isArray(body.judgingCriteria) ? body.judgingCriteria : []),
      status,
      Array.isArray(body.briefs) ? JSON.stringify(body.briefs) : null,
      optionalString(body.startsAt, 60),
      optionalString(body.endsAt, 60),
      timezone,
      JSON.stringify(Array.isArray(body.allowedTools) ? body.allowedTools : []),
      JSON.stringify(Array.isArray(body.deliverables) ? body.deliverables : []),
      ts,
      ts
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'arena.challenge.create',
      targetType: 'arena_challenge',
      targetId: id,
    }),
  ]);

  return c.json({ ok: true, id, slug }, 201);
});

consoleRoutes.post('/arena/submissions/:id/moderate', requireAdminPermission('arena.moderate'), async (c) => {
  const admin = c.get('adminCtx')!;
  const submissionId = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const decision = requireString(body.decision, 'decision', 40);
  if (decision !== 'approve' && decision !== 'request_changes' && decision !== 'reject') {
    throw new HttpError(400, 'INVALID_DECISION', 'decision must be approve, request_changes, or reject.');
  }

  const entrantFeedback = optionalString(body.entrantFeedback ?? body.notes, 2000);
  const juryPrivateNotes = optionalString(body.juryPrivateNotes, 2000);
  const rubricPayload = body.rubricBreakdown ?? body.scores;
  const scoresJson = rubricPayload ? JSON.stringify(rubricPayload) : null;
  const appealResponse = optionalString(body.appealResponse, 1500);

  const sub = await c.env.DB.prepare(
    'SELECT id, challenge_id, user_id, title, object_key, mime_type, gallery_permission, appeal_status, submission_state FROM arena_submissions WHERE id = ?'
  )
    .bind(submissionId)
    .first<{
      id: string;
      challenge_id: string;
      user_id: string;
      title: string;
      object_key: string;
      mime_type: string;
      gallery_permission: number;
      appeal_status: string | null;
      submission_state: string | null;
    }>();

  if (!sub) {
    throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Arena submission not found.');
  }
  if (sub.submission_state === 'draft' || sub.submission_state === 'withdrawn') {
    throw new HttpError(
      409,
      'DRAFT_NOT_SUBMITTED',
      'Private drafts and withdrawn entries cannot be moderated or published.'
    );
  }

  const moderationStatus =
    decision === 'approve'
      ? 'approved'
      : decision === 'request_changes'
        ? 'changes_requested'
        : 'rejected';

  let publicObjectKey: string | null = null;
  let publicGallerySlug: string | null = null;
  if (moderationStatus === 'approved' && sub.gallery_permission === 1) {
    const ext = sub.mime_type === 'image/png' ? 'png' : sub.mime_type === 'image/webp' ? 'webp' : 'jpg';
    publicObjectKey = buildServerObjectKey('arena-public', sub.challenge_id, ext);
    publicGallerySlug = `${sanitizeSlug(sub.title)}-${sub.id.slice(0, 6)}`;
    const storage = createStorageAdapter(c.env, c.get('memoryStorage'));
    const orig = await storage.getObject(sub.object_key);
    if (orig) {
      await storage.putObject(publicObjectKey, orig.bytes, orig.contentType || sub.mime_type);
    }
  }

  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: sub.user_id,
    category: 'arena',
    title: `Arena submission: ${moderationStatus}`,
    body: entrantFeedback ?? `Your human-created entry "${sub.title}" has been ${moderationStatus}.`,
    linkPath: '/arena/submit/',
  });

  const nextAppealStatus =
    appealResponse || sub.appeal_status === 'submitted' ? 'resolved' : (sub.appeal_status ?? 'none');

  const reviewId = randomId();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO arena_reviews
       (id, submission_id, reviewer_id, decision, notes, entrant_feedback, jury_private_notes, scores_json, rubric_breakdown_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      reviewId,
      sub.id,
      admin.userId,
      decision,
      entrantFeedback,
      entrantFeedback,
      juryPrivateNotes,
      scoresJson,
      scoresJson,
      ts
    ),
    c.env.DB.prepare(
      `UPDATE arena_submissions
       SET moderation_status = ?,
           public_gallery_slug = COALESCE(?, public_gallery_slug),
           public_object_key = COALESCE(?, public_object_key),
           appeal_status = ?,
           appeal_response = COALESCE(?, appeal_response),
           moderated_at = ?,
           moderated_by = ?
       WHERE id = ?`
    ).bind(
      moderationStatus,
      publicGallerySlug,
      publicObjectKey,
      nextAppealStatus,
      appealResponse,
      ts,
      admin.userId,
      sub.id
    ),
    notif.statement,
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'arena.moderate',
      targetType: 'arena_submission',
      targetId: sub.id,
      metadata: { decision, moderationStatus, hasRubric: Boolean(scoresJson) },
    }),
  ]);

  const entrantInfo = await c.env.DB.prepare(
    `SELECT u.email, p.full_name, rg.arena_handle
     FROM users u
     LEFT JOIN user_profiles p ON p.user_id = u.id
     LEFT JOIN arena_registrations rg ON rg.challenge_id = ? AND rg.user_id = u.id
     WHERE u.id = ?`
  )
    .bind(sub.challenge_id, sub.user_id)
    .first<{ email: string; full_name: string | null; arena_handle: string | null }>();

  if (entrantInfo?.email) {
    const modTpl = buildArenaModerationEmail({
      siteUrl: c.env.PUBLIC_SITE_URL,
      replyTo: resolveStudioReplyTo(c.env),
      fullName: entrantInfo.full_name ?? 'Entrant',
      arenaHandle: entrantInfo.arena_handle,
      submissionTitle: sub.title,
      moderationStatus,
      entrantFeedback,
    });
    await enqueueAndDispatchEmail(c.env, c.env.DB, {
      idempotencyKey: `arena:moderate:${reviewId}`,
      recipientEmail: entrantInfo.email,
      recipientType: 'entrant',
      userId: sub.user_id,
      notificationId: notif.id,
      programme: 'arena',
      templateName: 'arena_moderation_update',
      subject: modTpl.subject,
      htmlBody: modTpl.htmlBody,
      textBody: modTpl.textBody,
      metadata: { submissionId: sub.id, decision },
    });
  }

  return c.json({ ok: true, moderationStatus, publicGallerySlug });
});

consoleRoutes.patch('/arena/submissions/:id/appeal', requireAdminPermission('arena.moderate'), async (c) => {
  const admin = c.get('adminCtx')!;
  const submissionId = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const appealStatus = requireString(body.appealStatus, 'appealStatus', 40);
  if (!['under_review', 'resolved'].includes(appealStatus)) {
    throw new HttpError(400, 'INVALID_APPEAL_STATUS', 'appealStatus must be under_review or resolved.');
  }
  const appealResponse = requireString(body.appealResponse, 'appealResponse', 1500);

  const sub = await c.env.DB.prepare('SELECT id, user_id, title FROM arena_submissions WHERE id = ?')
    .bind(submissionId)
    .first<{ id: string; user_id: string; title: string }>();
  if (!sub) {
    throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Arena submission not found.');
  }

  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: sub.user_id,
    category: 'arena',
    title: `Arena appeal ${appealStatus}`,
    body: appealResponse,
    linkPath: '/arena/submit/',
  });

  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE arena_submissions SET appeal_status = ?, appeal_response = ? WHERE id = ?'
    ).bind(appealStatus, appealResponse, sub.id),
    notif.statement,
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'arena.appeal.respond',
      targetType: 'arena_submission',
      targetId: sub.id,
      metadata: { appealStatus },
    }),
  ]);

  return c.json({ ok: true, appealStatus });
});

consoleRoutes.post('/arena/results', requireAdminPermission('arena.moderate'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const submissionId = requireString(body.submissionId, 'submissionId', 80);
  const placementLabel = requireString(body.placementLabel, 'placementLabel', 100);
  const awardCategory = optionalString(body.awardCategory, 120);
  const juryCitation = optionalString(body.juryCitation, 600);
  const published = body.published === false ? 0 : 1;

  const sub = await c.env.DB.prepare(
    'SELECT id, challenge_id, moderation_status, submission_state FROM arena_submissions WHERE id = ?'
  )
    .bind(submissionId)
    .first<{ id: string; challenge_id: string; moderation_status: string; submission_state: string | null }>();

  if (!sub || sub.submission_state === 'draft' || sub.submission_state === 'withdrawn') {
    throw new HttpError(409, 'DRAFT_NOT_SUBMITTED', 'Draft or withdrawn entries cannot receive Arena awards.');
  }
  if (sub.moderation_status !== 'approved') {
    throw new HttpError(409, 'SUBMISSION_NOT_APPROVED', 'Only approved submissions can receive Arena results.');
  }

  const resultId = randomId();
  const ts = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO arena_results (id, challenge_id, submission_id, placement_label, award_category, jury_citation, published, approved_by, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(submission_id) DO UPDATE SET
         placement_label = excluded.placement_label,
         award_category = excluded.award_category,
         jury_citation = COALESCE(excluded.jury_citation, arena_results.jury_citation),
         published = excluded.published,
         approved_by = excluded.approved_by,
         published_at = excluded.published_at`
    ).bind(
      resultId,
      sub.challenge_id,
      sub.id,
      placementLabel,
      awardCategory,
      juryCitation,
      published,
      admin.userId,
      published ? ts : null
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'arena.result.publish',
      targetType: 'arena_submission',
      targetId: sub.id,
      metadata: { placementLabel, published, hasCitation: Boolean(juryCitation) },
    }),
  ]);

  return c.json({ ok: true, resultId, published: published === 1 });
});

// ==================== WEBSITE CMS & INQUIRIES ====================

consoleRoutes.put('/cms/settings/:key', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const key = requireString(c.req.param('key'), 'key', 100);
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const ts = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO site_settings (key, value_json, updated_by, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    ).bind(key, JSON.stringify(body.value ?? {}), admin.userId, ts),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cms.setting.update',
      targetType: 'site_setting',
      targetId: key,
    }),
  ]);

  return c.json({ ok: true, key, updatedAt: ts });
});

consoleRoutes.put('/cms/testimonials/:id', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const id = requireString(c.req.param('id'), 'id', 80);
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const authorName = requireString(body.authorName, 'authorName', 140);
  const quote = requireString(body.quote, 'quote', 1500);
  const verified = body.verified === true ? 1 : 0;
  const published = verified === 1 && body.published === true ? 1 : 0;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO testimonials (id, author_name, designation, organisation, quote, verified, published)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         author_name = excluded.author_name,
         designation = excluded.designation,
         organisation = excluded.organisation,
         quote = excluded.quote,
         verified = excluded.verified,
         published = excluded.published`
    ).bind(
      id,
      authorName,
      optionalString(body.designation, 140),
      optionalString(body.organisation, 140),
      quote,
      verified,
      published
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cms.testimonial.upsert',
      targetType: 'testimonial',
      targetId: id,
      metadata: { verified, published },
    }),
  ]);

  return c.json({ ok: true, id, verified: verified === 1, published: published === 1 });
});

consoleRoutes.put('/cms/statistics/:id', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const id = requireString(c.req.param('id'), 'id', 80);
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const label = requireString(body.label, 'label', 120);
  const value = requireString(body.value, 'value', 80);
  const verified = body.verified === true ? 1 : 0;
  const published = verified === 1 && body.published === true ? 1 : 0;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO statistics (id, label, value, verified, published)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         label = excluded.label,
         value = excluded.value,
         verified = excluded.verified,
         published = excluded.published`
    ).bind(id, label, value, verified, published),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cms.statistic.upsert',
      targetType: 'statistic',
      targetId: id,
      metadata: { verified, published },
    }),
  ]);

  return c.json({ ok: true, id, verified: verified === 1, published: published === 1 });
});

consoleRoutes.get('/cms/inquiries', requireAdminPermission('cms.write'), async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT id, payload_json, status, created_at FROM contact_inquiries ORDER BY created_at DESC LIMIT 100'
  ).all<{ id: string; payload_json: string; status: string; created_at: string }>();

  return c.json({
    inquiries: (rows.results ?? []).map((r) => ({
      id: r.id,
      status: r.status,
      createdAt: r.created_at,
      payload: safeJsonParse(r.payload_json, {}),
    })),
  });
});

consoleRoutes.get('/cms/talent', requireAdminPermission('cms.write'), async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT reference, envelope, received, delivery, attempts, reviewed FROM talent_applications ORDER BY received DESC LIMIT 100'
  ).all<{
    reference: string;
    envelope: string;
    received: string;
    delivery: string;
    attempts: number;
    reviewed: number;
  }>();
  const legacyPlaintextReferences: string[] = [];
  const applications = (rows.results ?? []).map((r) => {
    const envelopeFormat = classifyTalentEnvelope(r.envelope);
    if (envelopeFormat === 'legacy_plaintext') {
      legacyPlaintextReferences.push(r.reference);
    }
    return {
      reference: r.reference,
      received: r.received,
      delivery: r.delivery,
      attempts: r.attempts,
      reviewed: r.reviewed,
      envelopeFormat,
    };
  });
  return c.json({
    applications,
    legacyPlaintextCount: legacyPlaintextReferences.length,
    legacyPlaintextReferences,
  });
});

consoleRoutes.post('/cms/talent/:ref/decrypt', requireAdminPermission('talent.decrypt'), async (c) => {
  const admin = c.get('adminCtx')!;
  const reference = c.req.param('ref');
  const row = await c.env.DB.prepare(
    'SELECT reference, envelope, received, reviewed FROM talent_applications WHERE reference = ?'
  )
    .bind(reference)
    .first<{ reference: string; envelope: string; received: string; reviewed: number }>();

  if (!row) {
    throw new HttpError(404, 'TALENT_NOT_FOUND', 'Talent application not found.');
  }

  const payload = await decryptTalentEnvelope(c.env, row.envelope);
  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'cms.talent.decrypted',
    targetType: 'talent_application',
    targetId: reference,
    metadata: { envelopeFormat: 'sealed_v1' },
  }).run();

  return c.json({
    ok: true,
    reference: row.reference,
    received: row.received,
    reviewed: row.reviewed === 1,
    payload,
  });
});

consoleRoutes.patch('/cms/inquiries/:id', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const id = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const status = requireString(body.status, 'status', 30);
  if (!['new', 'in_progress', 'closed', 'archived'].includes(status)) {
    throw new HttpError(400, 'INVALID_STATUS', 'Unsupported inquiry status.');
  }
  const res = await c.env.DB.prepare('UPDATE contact_inquiries SET status = ? WHERE id = ?')
    .bind(status, id)
    .run();
  if ((res.meta?.changes ?? 0) === 0) throw new HttpError(404, 'INQUIRY_NOT_FOUND', 'Inquiry not found.');
  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'cms.inquiry.status',
    targetType: 'contact_inquiry',
    targetId: id,
    metadata: { status },
  }).run();
  return c.json({ ok: true, status });
});

consoleRoutes.patch('/cms/talent/:ref', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const reference = c.req.param('ref');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const reviewed = body.reviewed === true ? 1 : 0;
  const res = await c.env.DB.prepare('UPDATE talent_applications SET reviewed = ? WHERE reference = ?')
    .bind(reviewed, reference)
    .run();
  if ((res.meta?.changes ?? 0) === 0) throw new HttpError(404, 'TALENT_NOT_FOUND', 'Talent application not found.');
  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'cms.talent.reviewed',
    targetType: 'talent_application',
    targetId: reference,
    metadata: { reviewed },
  }).run();
  return c.json({ ok: true, reviewed: reviewed === 1 });
});

consoleRoutes.get('/cms/overview', requireAdminPermission('cms.write'), async (c) => {
  const [settings, pages, projects, showcase, faqs, testimonials, statistics] = await Promise.all([
    c.env.DB.prepare('SELECT key, value_json, updated_at FROM site_settings').all(),
    c.env.DB.prepare('SELECT slug, title, sections_json, status, updated_at FROM site_pages').all(),
    c.env.DB.prepare('SELECT * FROM projects ORDER BY sort_order ASC, name ASC').all(),
    c.env.DB.prepare('SELECT * FROM showcase_items ORDER BY sort_order ASC').all(),
    c.env.DB.prepare('SELECT * FROM faqs ORDER BY sort_order ASC').all(),
    c.env.DB.prepare('SELECT * FROM testimonials ORDER BY id ASC').all(),
    c.env.DB.prepare('SELECT * FROM statistics ORDER BY id ASC').all(),
  ]);
  return c.json({
    settings: settings.results ?? [],
    pages: pages.results ?? [],
    projects: projects.results ?? [],
    showcase: showcase.results ?? [],
    faqs: faqs.results ?? [],
    testimonials: testimonials.results ?? [],
    statistics: statistics.results ?? [],
  });
});

consoleRoutes.put('/cms/faqs/:id', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const id = sanitizeSlug(c.req.param('id')) || randomId();
  const body = await parseJsonBody<Record<string, unknown>>(c);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO faqs (id, category, question, answer, sort_order, published)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         category = excluded.category, question = excluded.question, answer = excluded.answer,
         sort_order = excluded.sort_order, published = excluded.published`
    ).bind(
      id,
      requireString(body.category, 'category', 80),
      requireString(body.question, 'question', 500),
      requireString(body.answer, 'answer', 3000),
      typeof body.sortOrder === 'number' ? body.sortOrder : 0,
      body.published === false ? 0 : 1
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cms.faq.upsert',
      targetType: 'faq',
      targetId: id,
    }),
  ]);
  return c.json({ ok: true, id });
});

consoleRoutes.put('/cms/projects/:slug', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const slug = sanitizeSlug(c.req.param('slug'));
  if (!slug) throw new HttpError(400, 'INVALID_SLUG', 'Project slug required.');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const ts = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO projects
       (slug, name, kind, categories_json, description, context, live_url, tech_json, media_path, gallery_path,
        is_concept, featured_home, sort_order, published, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(slug) DO UPDATE SET
         name = excluded.name, kind = excluded.kind, categories_json = excluded.categories_json,
         description = excluded.description, context = excluded.context, live_url = excluded.live_url,
         is_concept = excluded.is_concept, featured_home = excluded.featured_home,
         sort_order = excluded.sort_order, published = excluded.published, updated_at = excluded.updated_at`
    ).bind(
      slug,
      requireString(body.name, 'name', 140),
      requireString(body.kind, 'kind', 80),
      JSON.stringify(Array.isArray(body.categories) ? body.categories : []),
      requireString(body.description, 'description', 2000),
      optionalString(body.context, 2000) ?? '',
      optionalString(body.liveUrl, 400),
      JSON.stringify(Array.isArray(body.tech) ? body.tech : []),
      optionalString(body.mediaPath, 240),
      optionalString(body.galleryPath, 240),
      body.isConcept ? 1 : 0,
      body.featuredHome ? 1 : 0,
      typeof body.sortOrder === 'number' ? body.sortOrder : 0,
      body.published === false ? 0 : 1,
      ts
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'cms.project.upsert',
      targetType: 'project',
      targetId: slug,
    }),
  ]);
  return c.json({ ok: true, slug, updatedAt: ts });
});

consoleRoutes.get('/arena/challenges', requireAdminPermission('arena.moderate'), async (c) => {
  const [challenges, results] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM arena_challenges ORDER BY created_at DESC').all(),
    c.env.DB.prepare('SELECT * FROM arena_results ORDER BY published_at DESC').all(),
  ]);
  return c.json({
    challenges: challenges.results ?? [],
    results: results.results ?? [],
  });
});

consoleRoutes.patch('/arena/challenges/:id', requireAdminPermission('arena.moderate'), async (c) => {
  const admin = c.get('adminCtx')!;
  const id = c.req.param('id');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const status = optionalString(body.status, 30);
  if (status && !['upcoming', 'open', 'closed', 'judging', 'completed', 'archived'].includes(status)) {
    throw new HttpError(400, 'INVALID_STATUS', 'Unsupported challenge status.');
  }
  const ts = nowIso();
  const res = await c.env.DB.prepare(
    `UPDATE arena_challenges
     SET status = COALESCE(?, status),
         title = COALESCE(?, title),
         description = COALESCE(?, description),
         updated_at = ?
     WHERE id = ?`
  )
    .bind(status, optionalString(body.title, 160), optionalString(body.description, 3000), ts, id)
    .run();
  if ((res.meta?.changes ?? 0) === 0) throw new HttpError(404, 'CHALLENGE_NOT_FOUND', 'Arena challenge not found.');
  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'arena.challenge.update',
    targetType: 'arena_challenge',
    targetId: id,
    metadata: { status: status ?? undefined },
  }).run();
  return c.json({ ok: true, updatedAt: ts });
});

// ==================== EXPORTS, AUDIT LOGS & ADMIN RBAC ====================

consoleRoutes.get('/exports/enrollments.csv', requireAdminPermission('export.csv'), async (c) => {
  const admin = c.get('adminCtx')!;
  const rows = await c.env.DB.prepare(
    `SELECT e.reference_code, e.student_handle, p.full_name, u.email, c.title AS course_title, ch.name AS cohort_name,
            e.status, e.submitted_at, e.enrolled_at, e.completed_at
     FROM enrollments e
     JOIN users u ON u.id = e.user_id
     LEFT JOIN user_profiles p ON p.user_id = u.id
     JOIN courses c ON c.id = e.course_id
     JOIN cohorts ch ON ch.id = e.cohort_id
     WHERE e.archived_at IS NULL
     ORDER BY e.created_at DESC`
  ).all<Record<string, unknown>>();

  const header = ['Reference', 'Student ID', 'Full Name', 'Email', 'Course', 'Cohort', 'Status', 'Submitted At', 'Enrolled At', 'Completed At'];
  const lines = [header.map(csvEscape).join(',')];
  for (const r of rows.results ?? []) {
    lines.push(
      [
        r.reference_code,
        r.student_handle,
        r.full_name,
        r.email,
        r.course_title,
        r.cohort_name,
        r.status,
        r.submitted_at,
        r.enrolled_at,
        r.completed_at,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  await auditStatement(c.env.DB, {
    actorUserId: admin.userId,
    actorRole: admin.primaryRole,
    action: 'export.csv',
    targetType: 'enrollments',
    targetId: 'all',
    metadata: { rowCount: rows.results?.length ?? 0 },
  }).run();

  return new Response(`${lines.join('\n')}\n`, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="pixelmint-society-enrollments.csv"',
      'Cache-Control': 'no-store',
    },
  });
});

consoleRoutes.get('/emails/outbox', requireAdminPermission('cms.write'), async (c) => {
  const status = c.req.query('status');
  const rows = await c.env.DB.prepare(
    `SELECT id, idempotency_key, recipient_email, recipient_type, programme, template_name,
            subject, text_body, html_body, reply_to, status, attempts, next_retry_at,
            provider, provider_message_id, last_error, created_at, sent_at
     FROM email_outbox
     ORDER BY created_at DESC
     LIMIT 120`
  ).all<Record<string, unknown>>();
  const filtered = (rows.results ?? []).filter((r) => !status || r.status === status);
  return c.json({ entries: filtered });
});

consoleRoutes.post('/emails/outbox/:id/retry', requireAdminPermission('cms.write'), async (c) => {
  const admin = c.get('adminCtx')!;
  const outboxId = c.req.param('id');
  const result = await retryOutboxEntry(c.env, c.env.DB, outboxId);
  if (!result) {
    throw new HttpError(404, 'OUTBOX_ENTRY_NOT_FOUND', 'Email outbox record not found.');
  }
  await c.env.DB.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
     VALUES (?, ?, ?, 'email.retry', 'email_outbox', ?, ?, ?)`
  )
    .bind(
      randomId(),
      admin.userId,
      admin.primaryRole,
      outboxId,
      sanitizeAuditMetadata({ status: result.status }),
      nowIso()
    )
    .run();
  return c.json({ ok: true, ...result });
});

consoleRoutes.get('/audit-logs', requireAdminPermission('audit.read'), async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 200'
  ).all();
  return c.json({ logs: rows.results ?? [] });
});

consoleRoutes.get('/admins', requireAdminPermission('admin.manage'), async (c) => {
  const [accounts, rolesRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT a.user_id, u.email, p.full_name, a.status, a.mfa_enforced, a.last_login_at, a.created_at
       FROM admin_accounts a
       JOIN users u ON u.id = a.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       ORDER BY a.created_at ASC`
    ).all<{
      user_id: string;
      email: string;
      full_name: string | null;
      status: string;
      mfa_enforced: number;
      last_login_at: string | null;
      created_at: string;
    }>(),
    c.env.DB.prepare('SELECT user_id, role_code FROM user_roles').all<{ user_id: string; role_code: RoleCode }>(),
  ]);

  const roleMap = new Map<string, RoleCode[]>();
  for (const r of rolesRes.results ?? []) {
    const arr = roleMap.get(r.user_id) ?? [];
    arr.push(r.role_code);
    roleMap.set(r.user_id, arr);
  }

  return c.json({
    admins: (accounts.results ?? []).map((a) => ({
      ...a,
      roles: roleMap.get(a.user_id) ?? [],
    })),
  });
});

consoleRoutes.post('/admins/invite', requireAdminPermission('admin.manage'), async (c) => {
  const admin = c.get('adminCtx')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const email = safeEmail(body.email, 'email');
  const fullName = requireString(body.fullName, 'fullName', 120);
  const requestedRoles = Array.isArray(body.roles) ? body.roles : [];
  const roles = requestedRoles.filter((r): r is RoleCode => typeof r === 'string' && VALID_ROLE_CODES.includes(r as RoleCode));
  if (roles.length === 0) {
    throw new HttpError(400, 'ROLES_REQUIRED', 'At least one valid RBAC role is required.');
  }

  const ts = nowIso();
  const existingUser = await c.env.DB.prepare('SELECT id FROM users WHERE LOWER(email) = ?')
    .bind(email)
    .first<{ id: string }>();

  const targetUserId = existingUser?.id ?? randomId();
  const stmts = [];

  if (!existingUser) {
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO users (id, auth_provider, auth_uid, email, email_verified, account_status, created_at, updated_at)
         VALUES (?, 'firebase', NULL, ?, 0, 'active', ?, ?)`
      ).bind(targetUserId, email, ts, ts),
      c.env.DB.prepare(
        'INSERT INTO user_profiles (user_id, full_name, consent_accepted, updated_at) VALUES (?, ?, 0, ?)'
      ).bind(targetUserId, fullName, ts)
    );
  }

  stmts.push(
    c.env.DB.prepare(
      `INSERT INTO admin_accounts (user_id, status, invited_by, mfa_enforced, created_at, updated_at)
       VALUES (?, 'active', ?, 1, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         status = 'active',
         updated_at = excluded.updated_at`
    ).bind(targetUserId, admin.userId, ts, ts),
    c.env.DB.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(targetUserId),
    ...roles.map((roleCode) =>
      c.env.DB.prepare(
        'INSERT INTO user_roles (user_id, role_code, granted_by, granted_at) VALUES (?, ?, ?, ?)'
      ).bind(targetUserId, roleCode, admin.userId, ts)
    ),
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'admin.invite',
      targetType: 'admin_account',
      targetId: targetUserId,
      metadata: { roles },
    })
  );

  await c.env.DB.batch(stmts);
  return c.json({ ok: true, userId: targetUserId, roles }, 201);
});

consoleRoutes.patch('/admins/:userId', requireAdminPermission('admin.manage'), async (c) => {
  const admin = c.get('adminCtx')!;
  const targetUserId = c.req.param('userId');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const status = optionalString(body.status, 30);
  const roles = Array.isArray(body.roles)
    ? body.roles.filter((r): r is RoleCode => typeof r === 'string' && VALID_ROLE_CODES.includes(r as RoleCode))
    : null;

  const isDisabling = status === 'suspended' || status === 'revoked';
  const removingSuper = roles !== null && !roles.includes('SUPER_ADMIN');
  if (isDisabling || removingSuper) {
    const otherSupers = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt
       FROM admin_accounts a
       JOIN user_roles r ON r.user_id = a.user_id
       WHERE a.status = 'active' AND r.role_code = 'SUPER_ADMIN' AND a.user_id != ?`
    )
      .bind(targetUserId)
      .first<{ cnt: number }>();

    if ((otherSupers?.cnt ?? 0) === 0) {
      throw new HttpError(409, 'LAST_SUPER_ADMIN', 'Cannot remove or suspend the last active SUPER_ADMIN.');
    }
  }

  const ts = nowIso();
  const stmts = [];
  if (status && ['invited', 'active', 'suspended', 'revoked'].includes(status)) {
    stmts.push(
      c.env.DB.prepare('UPDATE admin_accounts SET status = ?, updated_at = ? WHERE user_id = ?')
        .bind(status, ts, targetUserId)
    );
  }
  if (roles && roles.length > 0) {
    stmts.push(
      c.env.DB.prepare('DELETE FROM user_roles WHERE user_id = ?').bind(targetUserId),
      ...roles.map((r) =>
        c.env.DB.prepare(
          'INSERT INTO user_roles (user_id, role_code, granted_by, granted_at) VALUES (?, ?, ?, ?)'
        ).bind(targetUserId, r, admin.userId, ts)
      )
    );
  }
  if (stmts.length === 0) {
    throw new HttpError(400, 'NO_CHANGES', 'Specify status or roles to update.');
  }

  stmts.push(
    auditStatement(c.env.DB, {
      actorUserId: admin.userId,
      actorRole: admin.primaryRole,
      action: 'admin.update',
      targetType: 'admin_account',
      targetId: targetUserId,
      metadata: { status: status ?? undefined, roles: roles ?? undefined },
    })
  );

  await c.env.DB.batch(stmts);
  return c.json({ ok: true, updatedAt: ts });
});

consoleRoutes.post('/cms/image', requireAdminPermission('cms.write'), async c => {
  const form=await c.req.formData();
  const source=requireString(form.get('source'),'source',260);
  if (!/^\/(brand|programmes|hero|projects|invitations|editorial|media)\/[a-zA-Z0-9_./-]+\.(webp|avif|png|jpe?g)$/i.test(source) || source.includes('..'))
    throw new HttpError(400,'IMAGE_SOURCE','Choose an existing studio image.');
  const file=form.get('image');
  if(!file || typeof file==='string' || file.size>3*1024*1024) throw new HttpError(400,'IMAGE_SIZE','Choose a PNG, JPEG or WebP under 3 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const validated=validateUploadedFile(bytes,file.type,['png','jpeg','webp'],3*1024*1024);
  const alt=requireString(form.get('alt'),'alt',220);
  const asset=randomId();
  const key='site-media/published/'+asset;
  const storage=createStorageAdapter(c.env,c.get('memoryStorage'));
  const previous=await c.env.DB.prepare('SELECT asset_id FROM website_images WHERE source=?').bind(source).first<{asset_id:string}>();
  await storage.putObject(key,bytes,validated.mimeType);
  try {
    await c.env.DB.prepare('INSERT INTO website_images VALUES(?,?,?,?,?,?) ON CONFLICT(source) DO UPDATE SET asset_id=excluded.asset_id,mime=excluded.mime,alt=excluded.alt,updated_by=excluded.updated_by,updated_at=excluded.updated_at')
      .bind(source,asset,validated.mimeType,alt,c.get('adminCtx')!.userId,nowIso()).run();
  } catch(error){await storage.deleteObject(key);throw error;}
  if(previous) await storage.deleteObject('site-media/published/'+previous.asset_id);
  return c.json({ok:true});
});
consoleRoutes.post('/cms/image/restore', requireAdminPermission('cms.write'), async c => {
  const b=await parseJsonBody<Record<string,unknown>>(c);
  const old=await c.env.DB.prepare('DELETE FROM website_images WHERE source=? RETURNING asset_id')
    .bind(requireString(b.source,'source',260)).first<{asset_id:string}>();
  if(old) await createStorageAdapter(c.env,c.get('memoryStorage')).deleteObject('site-media/published/'+old.asset_id);
  return c.json({ok:true});
});
