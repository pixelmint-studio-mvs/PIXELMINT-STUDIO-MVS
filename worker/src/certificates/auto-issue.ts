import type { D1Database } from '@cloudflare/workers-types';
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
  dispatchQueuedOutboxEntry,
  resolveStudioReplyTo,
} from '../notifications/service.js';
import { buildSocietyCertificateEmail } from '../notifications/templates.js';
import type { Env } from '../types.js';

export interface AutoCertificateResult {
  issued: boolean;
  recovered: boolean;
  certificate: {
    id: string;
    certificate_number: string;
    enrollment_id: string;
    status: string;
    issued_at: string;
    auto_issued: number;
  } | null;
}

/**
 * Atomically issues or recovers a single certificate together with enrollment completion,
 * student notification (`notif-cert-<enrollmentId>`), audit log (`audit-cert-<enrollmentId>`),
 * and transactional email outbox (`society:cert:<enrollmentId>`) inside one `db.batch()`.
 */
export async function issueCertificateAtomically(
  db: D1Database,
  params: {
    enrollmentId: string;
    actorUserId: string;
    actorRole: string;
    holderName?: string | undefined;
    courseTitle?: string | undefined;
    issuerName?: string | undefined;
    autoIssued: boolean;
    reason?: string | undefined;
    auditAction?: 'cert.auto_issue' | 'cert.issue' | undefined;
    adminOverride?: boolean | undefined;
    env?: Env | undefined;
  }
): Promise<AutoCertificateResult> {
  const enrollment = await db
    .prepare(
      `SELECT e.id, e.user_id, e.course_id, e.status, e.student_handle, u.email, p.full_name, c.title AS course_title
       FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       JOIN users u ON u.id = e.user_id
       LEFT JOIN user_profiles p ON p.user_id = e.user_id
       WHERE e.id = ? AND e.archived_at IS NULL`
    )
    .bind(params.enrollmentId)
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
    return { issued: false, recovered: false, certificate: null };
  }

  const preexistingCert = await db
    .prepare('SELECT id, certificate_number, enrollment_id, status, issued_at, auto_issued FROM certificates WHERE enrollment_id = ?')
    .bind(enrollment.id)
    .first<AutoCertificateResult['certificate']>();

  const candidateId = randomId();
  const candidateNumber = generateReferenceCode('PMS');
  const verificationTokenHash = await sha256Hex(toBase64Url(randomBytes(32)));
  const holderName = params.holderName?.trim() || enrollment.full_name?.trim() || 'PixelMint Graduate';
  const courseTitle = params.courseTitle?.trim() || enrollment.course_title;
  const issuerName = params.issuerName?.trim() || 'PixelMint Society';
  const ts = nowIso();
  const reason = params.reason ?? (params.autoIssued ? 'auto_completed' : 'manual_issue');
  const notifId = `notif-cert-${enrollment.id}`;
  const auditId = `audit-cert-${enrollment.id}`;
  const outboxId = `outbox-cert-${enrollment.id}`;
  const outboxIdemKey = `society:cert:${enrollment.id}`;
  const replyTo = params.env ? resolveStudioReplyTo(params.env) : 'pixelmintstudiomvs@gmail.com';
  const auditAction = params.auditAction ?? (params.autoIssued ? 'cert.auto_issue' : 'cert.issue');

  // Render template shell with an SQLite token placeholder replaced against the committed `certificates` row
  const templatePlaceholder = '__PMS_CERT_NUMBER_TOKEN__';
  const renderedTpl = buildSocietyCertificateEmail({
    siteUrl: params.env?.PUBLIC_SITE_URL,
    replyTo,
    fullName: holderName,
    studentHandle: enrollment.student_handle,
    courseTitle,
    certificateNumber: templatePlaceholder,
  });

  const outboxMetaTemplate = sanitizeAuditMetadata({
    enrollmentId: enrollment.id,
    adminOverride: Boolean(params.adminOverride),
    reason,
  });

  const statements = [
    db
      .prepare(
        `INSERT INTO certificates
         (id, certificate_number, verification_token_hash, enrollment_id, user_id, course_id,
          holder_name, course_title, issuer_name, status, issued_by, issued_at, auto_issued, issued_reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Valid', ?, ?, ?, ?)
         ON CONFLICT(enrollment_id) DO NOTHING`
      )
      .bind(
        candidateId,
        candidateNumber,
        verificationTokenHash,
        enrollment.id,
        enrollment.user_id,
        enrollment.course_id,
        holderName,
        courseTitle,
        issuerName,
        params.actorUserId,
        ts,
        params.autoIssued ? 1 : 0,
        reason
      ),
    db
      .prepare(
        `UPDATE enrollments
         SET status = 'Certificate Issued',
             completed_at = COALESCE(completed_at, ?),
             updated_at = ?,
             last_activity_at = ?
         WHERE id = ? AND status IN ('Enrolled', 'Completed', 'Approved')`
      )
      .bind(ts, ts, ts, enrollment.id),
    db
      .prepare(
        `INSERT INTO student_notifications
         (id, user_id, category, title, body, link_path, email_status, created_at)
         SELECT
           ?,
           cert.user_id,
           'certificate',
           'Certificate issued',
           'Congratulations — you completed ' || cert.course_title || '. Certificate ' || cert.certificate_number || ' is now verified and ready to download.',
           '/society/verify/?ref=' || cert.certificate_number,
           'in_app_only',
           ?
         FROM certificates cert
         WHERE cert.enrollment_id = ?
         ON CONFLICT(id) DO NOTHING`
      )
      .bind(notifId, ts, enrollment.id),
    db
      .prepare(
        `INSERT INTO audit_logs
         (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
         SELECT
           ?,
           ?,
           ?,
           ?,
           'certificate',
           cert.id,
           ?,
           ?
         FROM certificates cert
         WHERE cert.enrollment_id = ?
         ON CONFLICT(id) DO NOTHING`
      )
      .bind(auditId, params.actorUserId, params.actorRole, auditAction, outboxMetaTemplate, ts, enrollment.id),
  ];

  if (enrollment.email) {
    statements.push(
      db
        .prepare(
          `INSERT INTO email_outbox
           (id, idempotency_key, recipient_email, recipient_type, user_id, notification_id,
            programme, template_name, subject, html_body, text_body, reply_to, status, attempts, metadata_json, created_at, updated_at)
           SELECT
             ?,
             ?,
             ?,
             'student',
             cert.user_id,
             ?,
             'society',
             'society_certificate_issued',
             REPLACE(?, ?, cert.certificate_number),
             REPLACE(?, ?, cert.certificate_number),
             REPLACE(?, ?, cert.certificate_number),
             ?,
             'queued',
             0,
             ?,
             ?,
             ?
           FROM certificates cert
           WHERE cert.enrollment_id = ?
           ON CONFLICT(idempotency_key) DO NOTHING`
        )
        .bind(
          outboxId,
          outboxIdemKey,
          enrollment.email,
          notifId,
          renderedTpl.subject,
          templatePlaceholder,
          renderedTpl.htmlBody,
          templatePlaceholder,
          renderedTpl.textBody,
          templatePlaceholder,
          replyTo,
          outboxMetaTemplate,
          ts,
          ts,
          enrollment.id
        )
    );
  }

  const batchResults = await db.batch(statements);
  const certChanges = batchResults[0]?.meta?.changes ?? 0;
  const healChanges = batchResults.slice(1).reduce((acc, r) => acc + (r.meta?.changes ?? 0), 0);

  const cert = await db
    .prepare('SELECT id, certificate_number, enrollment_id, status, issued_at, auto_issued FROM certificates WHERE enrollment_id = ?')
    .bind(enrollment.id)
    .first<AutoCertificateResult['certificate']>();

  if (cert && params.env && enrollment.email) {
    const outboxRow = await db
      .prepare('SELECT id, status FROM email_outbox WHERE idempotency_key = ?')
      .bind(outboxIdemKey)
      .first<{ id: string; status: string }>();
    if (outboxRow && outboxRow.status === 'queued') {
      await dispatchQueuedOutboxEntry(params.env, db, outboxRow.id);
    }
  }

  const newlyIssued = certChanges > 0 && cert?.id === candidateId;
  const recovered = Boolean(preexistingCert) && healChanges > 0;
  return { issued: newlyIssued, recovered, certificate: cert ?? null };
}

/**
 * Checks whether an active or completed Society enrollment has finished all published lessons
 * and all required approved assessments, issuing or recovering its certificate atomically.
 */
export async function maybeAutoIssueCertificate(
  db: D1Database,
  params: {
    enrollmentId: string;
    actorUserId: string;
    actorRole: string;
    reason?: string;
    env?: Env;
  }
): Promise<AutoCertificateResult> {
  const enrollment = await db
    .prepare(
      `SELECT id, course_id, status
       FROM enrollments
       WHERE id = ? AND archived_at IS NULL`
    )
    .bind(params.enrollmentId)
    .first<{ id: string; course_id: string; status: string }>();

  if (!enrollment) {
    return { issued: false, recovered: false, certificate: null };
  }

  const existing = await db
    .prepare('SELECT id, certificate_number, enrollment_id, status, issued_at, auto_issued FROM certificates WHERE enrollment_id = ?')
    .bind(enrollment.id)
    .first<AutoCertificateResult['certificate']>();

  if (existing) {
    // Reconcile any partially committed enrollment status, notification, audit, or queued email
    return issueCertificateAtomically(db, {
      enrollmentId: enrollment.id,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      autoIssued: true,
      reason: params.reason ?? 'recovery_reconciled',
      env: params.env,
    });
  }

  if (!['Enrolled', 'Completed'].includes(enrollment.status)) {
    return { issued: false, recovered: false, certificate: null };
  }

  const [lessonCounts, assessmentCounts] = await Promise.all([
    db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM course_lessons l JOIN course_modules m ON m.id = l.module_id WHERE m.course_id = ? AND l.published = 1) AS total_lessons,
           (SELECT COUNT(*) FROM learning_progress lp JOIN course_lessons l ON l.id = lp.lesson_id JOIN course_modules m ON m.id = l.module_id WHERE lp.enrollment_id = ? AND lp.completed = 1 AND m.course_id = ? AND l.published = 1) AS completed_lessons`
      )
      .bind(enrollment.course_id, enrollment.id, enrollment.course_id)
      .first<{ total_lessons: number; completed_lessons: number }>(),
    db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM assessments a WHERE a.course_id = ? AND a.required = 1) AS total_required,
           (SELECT COUNT(*) FROM assessment_submissions s JOIN assessments a ON a.id = s.assessment_id WHERE s.enrollment_id = ? AND a.course_id = ? AND a.required = 1 AND s.review_status = 'approved') AS approved_count`
      )
      .bind(enrollment.course_id, enrollment.id, enrollment.course_id)
      .first<{ total_required: number; approved_count: number }>(),
  ]);

  const totalLessons = lessonCounts?.total_lessons ?? 0;
  const completedLessons = lessonCounts?.completed_lessons ?? 0;
  const totalRequired = assessmentCounts?.total_required ?? 0;
  const approvedCount = assessmentCounts?.approved_count ?? 0;

  const hasRequirements = totalLessons > 0 || totalRequired > 0;
  const lessonsDone = totalLessons === 0 || completedLessons >= totalLessons;
  const assessmentsDone = totalRequired === 0 || approvedCount >= totalRequired;

  if (!hasRequirements || !lessonsDone || !assessmentsDone) {
    return { issued: false, recovered: false, certificate: null };
  }

  return issueCertificateAtomically(db, {
    enrollmentId: enrollment.id,
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    autoIssued: true,
    reason: params.reason ?? 'auto_completed',
    env: params.env,
  });
}
