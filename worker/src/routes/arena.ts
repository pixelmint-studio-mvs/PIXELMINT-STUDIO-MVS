import { Hono } from 'hono';
import { requireAuth } from '../auth/firebase.js';
import { loadAdminContext, hasPermission } from '../auth/rbac.js';
import { generateReferenceCode, nowIso, randomId, sanitizeAuditMetadata } from '../lib/crypto.js';
import { assignUniqueMemberHandle } from '../lib/handles.js';
import { optionalString, parseJsonBody, requireString, safeJsonParse } from '../lib/http.js';
import {
  buildNotificationStatement,
  enqueueAndDispatchEmail,
  resolveStudioReplyTo,
} from '../notifications/service.js';
import {
  buildArenaSubmissionReceiptEmail,
  buildArenaWelcomeEmail,
  buildStudioAdminNoticeEmail,
} from '../notifications/templates.js';
import {
  rateLimitMiddleware,
  verifyTurnstileIfConfigured,
} from '../security/middleware.js';
import { validateUploadedFile } from '../security/middleware.js';
import { buildServerObjectKey, createStorageAdapter } from '../storage/adapter.js';
import { HttpError, type HonoAppEnv } from '../types.js';

interface BriefEntry {
  id: string;
  theme: string;
  prompt: string;
}

function assertArenaChallengeWindowOpen(
  challenge: {
    status: string;
    starts_at?: string | null | undefined;
    ends_at?: string | null | undefined;
    timezone?: string | null | undefined;
  } | null,
  action: 'register' | 'submit'
): void {
  if (!challenge || challenge.status !== 'open') {
    throw new HttpError(
      action === 'register' ? 400 : 403,
      action === 'register' ? 'CHALLENGE_NOT_OPEN' : 'CHALLENGE_CLOSED',
      action === 'register'
        ? 'Selected Arena challenge is not open for registration.'
        : 'Submissions are not currently open for this challenge.'
    );
  }
  const tz = challenge.timezone ?? 'Asia/Kolkata';
  const nowMs = Date.now();
  if (challenge.starts_at) {
    const startMs = Date.parse(challenge.starts_at);
    if (Number.isFinite(startMs) && nowMs < startMs) {
      throw new HttpError(
        403,
        'CHALLENGE_NOT_STARTED',
        `This Arena challenge has not opened yet (opens ${challenge.starts_at} ${tz}).`
      );
    }
  }
  if (challenge.ends_at) {
    const endMs = Date.parse(challenge.ends_at);
    if (Number.isFinite(endMs) && nowMs > endMs) {
      throw new HttpError(
        403,
        'SUBMISSION_DEADLINE_PASSED',
        `The submission deadline for this challenge passed on ${challenge.ends_at} (${tz}).`
      );
    }
  }
}

export const arenaRoutes = new Hono<HonoAppEnv>();

arenaRoutes.use('*', requireAuth());

arenaRoutes.get('/me', async (c) => {
  const authUser = c.get('authUser')!;
  const [regsRes, subsRes, reviewsRes, resultsRes, notifRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT r.*, ch.title AS challenge_title, ch.slug AS challenge_slug, ch.status AS challenge_status,
              ch.ends_at AS challenge_ends_at, ch.timezone AS challenge_timezone,
              ch.allowed_tools_json, ch.deliverables_json, ch.judging_criteria_json, ch.rules_md
       FROM arena_registrations r
       JOIN arena_challenges ch ON ch.id = r.challenge_id
       WHERE r.user_id = ? AND r.archived_at IS NULL
       ORDER BY r.created_at DESC`
    )
      .bind(authUser.userId)
      .all(),
    c.env.DB.prepare(
      `SELECT id, registration_id, challenge_id, title, description,
              COALESCE(tools_used, ai_disclosure) AS tools_used, licensed_assets_disclosure,
              human_created_confirmed, policy_version, submission_state, draft_saved_at,
              submission_version, ai_disclosure, reference_url,
              mime_type, size_bytes, originality_confirmed, gallery_permission, display_credit,
              moderation_status, appeal_note, appeal_status, appeal_at, appeal_response,
              public_gallery_slug, submitted_at, moderated_at
       FROM arena_submissions
       WHERE user_id = ?
       ORDER BY submitted_at DESC`
    )
      .bind(authUser.userId)
      .all(),
    c.env.DB.prepare(
      `SELECT rv.id, rv.submission_id, rv.decision,
              COALESCE(rv.entrant_feedback, rv.notes) AS notes,
              COALESCE(rv.rubric_breakdown_json, rv.scores_json) AS rubric_json,
              rv.scores_json, rv.created_at
       FROM arena_reviews rv
       JOIN arena_submissions s ON s.id = rv.submission_id
       WHERE s.user_id = ?
       ORDER BY rv.created_at DESC`
    )
      .bind(authUser.userId)
      .all(),
    c.env.DB.prepare(
      `SELECT res.id, res.challenge_id, res.submission_id, res.placement_label, res.award_category, res.jury_citation, res.published_at
       FROM arena_results res
       JOIN arena_submissions s ON s.id = res.submission_id
       WHERE s.user_id = ? AND res.published = 1`
    )
      .bind(authUser.userId)
      .all(),
    c.env.DB.prepare(
      `SELECT id, category, title, body, link_path, email_status, created_at
       FROM student_notifications
       WHERE user_id = ? AND category = 'arena'
       ORDER BY created_at DESC LIMIT 20`
    )
      .bind(authUser.userId)
      .all(),
  ]);

  return c.json({
    registrations: regsRes.results ?? [],
    submissions: subsRes.results ?? [],
    reviews: reviewsRes.results ?? [],
    results: resultsRes.results ?? [],
    notifications: notifRes.results ?? [],
  });
});

arenaRoutes.post('/register', rateLimitMiddleware('arena-register', 10, 60_000), async (c) => {
  const authUser = c.get('authUser')!;
  const body = await parseJsonBody<Record<string, unknown>>(c);
  await verifyTurnstileIfConfigured(
    c.env,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    c.req.header('CF-Connecting-IP')
  );

  const challengeId = requireString(body.challengeId, 'challengeId', 80);
  const fullName = requireString(body.fullName, 'fullName', 120);
  const participantType = requireString(body.participantType, 'participantType', 80);
  const organisation = optionalString(body.organisation, 160);
  const experienceNote = optionalString(body.experienceNote, 2000);

  const challenge = await c.env.DB.prepare(
    'SELECT id, title, status, briefs_json, starts_at, ends_at, timezone, human_only_enforced FROM arena_challenges WHERE id = ?'
  )
    .bind(challengeId)
    .first<{
      id: string;
      title: string;
      status: string;
      briefs_json: string | null;
      starts_at: string | null;
      ends_at: string | null;
      timezone: string | null;
      human_only_enforced: number | null;
    }>();

  assertArenaChallengeWindowOpen(challenge, 'register');
  if (!challenge) {
    throw new HttpError(400, 'CHALLENGE_NOT_OPEN', 'Selected Arena challenge is not open for registration.');
  }
  const humanRequired = (challenge.human_only_enforced ?? 1) === 1;
  if (body.rulesAccepted !== true || (humanRequired && body.humanOnlyAccepted !== true)) {
    throw new HttpError(
      400,
      'TERMS_REQUIRED',
      'Competition rules and the 100% human-created pledge must both be accepted.'
    );
  }

  const existing = await c.env.DB.prepare(
    'SELECT id FROM arena_registrations WHERE challenge_id = ? AND user_id = ?'
  )
    .bind(challenge.id, authUser.userId)
    .first<{ id: string }>();

  if (existing) {
    throw new HttpError(409, 'ALREADY_REGISTERED', 'You are already registered for this challenge.');
  }

  const briefs = safeJsonParse<BriefEntry[]>(challenge.briefs_json, []);
  let chosenBrief: BriefEntry | null = null;
  if (briefs.length > 0) {
    const countRows = await c.env.DB.prepare(
      'SELECT assigned_brief_id, COUNT(*) AS cnt FROM arena_registrations WHERE challenge_id = ? GROUP BY assigned_brief_id'
    )
      .bind(challenge.id)
      .all<{ assigned_brief_id: string | null; cnt: number }>();

    const usageMap = new Map<string, number>();
    for (const row of countRows.results ?? []) {
      if (row.assigned_brief_id) usageMap.set(row.assigned_brief_id, row.cnt);
    }

    const sorted = [...briefs].sort((a, b) => (usageMap.get(a.id) ?? 0) - (usageMap.get(b.id) ?? 0));
    chosenBrief = sorted[0] ?? null;
  }

  const regId = randomId();
  const referenceCode = generateReferenceCode('PMS-ARENA');
  const arenaHandle = await assignUniqueMemberHandle(c.env.DB, 'arena');
  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: authUser.userId,
    category: 'arena',
    title: 'Arena challenge brief assigned',
    body: chosenBrief
      ? `Your human-created design brief (${chosenBrief.theme}) for ${challenge.title} is ready.`
      : `Your registration for ${challenge.title} is confirmed.`,
    linkPath: '/arena/submit/',
  });

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO user_profiles (user_id, full_name, institution, consent_accepted, consent_at, updated_at)
       VALUES (?, ?, ?, 1, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         full_name = excluded.full_name,
         institution = COALESCE(excluded.institution, user_profiles.institution),
         updated_at = excluded.updated_at`
    ).bind(authUser.userId, fullName, organisation, ts, ts),
    c.env.DB.prepare(
      `INSERT INTO arena_registrations
       (id, reference_code, arena_handle, challenge_id, user_id, participant_type, organisation, experience_note,
        assigned_brief_id, assigned_theme, assigned_prompt, rules_accepted, disclosure_accepted,
        policy_version, policy_accepted_at, human_only_accepted, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, '2026-11-arena-human-v1', ?, 1, 'registered', ?)`
    ).bind(
      regId,
      referenceCode,
      arenaHandle,
      challenge.id,
      authUser.userId,
      participantType,
      organisation,
      experienceNote,
      chosenBrief?.id ?? null,
      chosenBrief?.theme ?? null,
      chosenBrief?.prompt ?? null,
      ts,
      ts
    ),
    notif.statement,
    c.env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, 'participant', 'arena.registered', 'arena_registration', ?, ?, ?)`
    ).bind(
      randomId(),
      authUser.userId,
      regId,
      sanitizeAuditMetadata({ challengeId: challenge.id, briefId: chosenBrief?.id ?? null, policyVersion: '2026-11-arena-human-v1' }),
      ts
    ),
  ]);

  const replyTo = resolveStudioReplyTo(c.env);
  const welcomeTpl = buildArenaWelcomeEmail({
    siteUrl: c.env.PUBLIC_SITE_URL,
    replyTo,
    fullName,
    arenaHandle,
    referenceCode,
    challengeTitle: challenge.title,
    assignedTheme: chosenBrief?.theme ?? null,
    assignedPrompt: chosenBrief?.prompt ?? null,
    endsAt: challenge.ends_at,
    timezone: challenge.timezone ?? 'Asia/Kolkata',
  });
  const adminTpl = buildStudioAdminNoticeEmail({
    consoleUrl: c.env.CONSOLE_URL,
    replyTo,
    programme: 'arena',
    eventTitle: `New Arena Registration: ${challenge.title}`,
    referenceLabel: 'Entrant ID',
    referenceValue: arenaHandle,
    summaryLine: `Entrant ${arenaHandle} (${referenceCode}) registered for ${challenge.title} and received an assigned brief.`,
    consolePath: '/arena/',
  });

  await Promise.all([
    enqueueAndDispatchEmail(c.env, c.env.DB, {
      idempotencyKey: `arena:welcome:${regId}`,
      recipientEmail: authUser.email,
      recipientType: 'entrant',
      userId: authUser.userId,
      notificationId: notif.id,
      programme: 'arena',
      templateName: 'arena_welcome',
      subject: welcomeTpl.subject,
      htmlBody: welcomeTpl.htmlBody,
      textBody: welcomeTpl.textBody,
      metadata: { referenceCode, arenaHandle, challengeId: challenge.id },
    }),
    enqueueAndDispatchEmail(c.env, c.env.DB, {
      idempotencyKey: `studio:arena-reg:${regId}`,
      recipientEmail: replyTo,
      recipientType: 'studio_admin',
      programme: 'arena',
      templateName: 'studio_admin_arena_reg',
      subject: adminTpl.subject,
      htmlBody: adminTpl.htmlBody,
      textBody: adminTpl.textBody,
      metadata: { referenceCode, arenaHandle },
    }),
  ]);

  return c.json(
    {
      ok: true,
      registration: {
        id: regId,
        referenceCode,
        arenaHandle,
        challengeId: challenge.id,
        assignedBriefId: chosenBrief?.id ?? null,
        assignedTheme: chosenBrief?.theme ?? null,
        assignedPrompt: chosenBrief?.prompt ?? null,
        endsAt: challenge.ends_at,
        timezone: challenge.timezone ?? 'Asia/Kolkata',
      },
    },
    201
  );
});

arenaRoutes.post('/submit', rateLimitMiddleware('arena-submit', 8, 60_000), async (c) => {
  const authUser = c.get('authUser')!;
  const form = await c.req.formData();

  const registrationId = requireString(form.get('registrationId'), 'registrationId', 80);
  const title = requireString(form.get('title'), 'title', 160);
  const description = requireString(form.get('description'), 'description', 3000);
  const toolsUsed = requireString(
    form.get('toolsUsed') ?? form.get('aiDisclosure'),
    'toolsUsed',
    1500
  );
  const licensedAssetsDisclosure =
    optionalString(form.get('licensedAssetsDisclosure'), 1200) ?? 'None — 100% original elements';
  const referenceUrl = optionalString(form.get('referenceUrl'), 500);
  const displayCredit = optionalString(form.get('displayCredit'), 120) ?? authUser.fullName;
  const originalityConfirmed = form.get('originalityConfirmed') === 'true' || form.get('originalityConfirmed') === '1';
  const explicitHumanConfirmed =
    form.get('humanCreatedConfirmed') === 'true' || form.get('humanCreatedConfirmed') === '1';
  const galleryPermission = form.get('galleryPermission') === 'true' || form.get('galleryPermission') === '1';
  const submissionState = form.get('submissionState') === 'draft' ? 'draft' : 'submitted';

  const reg = await c.env.DB.prepare(
    `SELECT r.id, r.challenge_id, r.user_id, r.arena_handle, r.reference_code,
            ch.status AS challenge_status, ch.title AS challenge_title,
            ch.starts_at, ch.ends_at, ch.timezone, ch.human_only_enforced
     FROM arena_registrations r
     JOIN arena_challenges ch ON ch.id = r.challenge_id
     WHERE r.id = ? AND r.user_id = ? AND r.archived_at IS NULL`
  )
    .bind(registrationId, authUser.userId)
    .first<{
      id: string;
      challenge_id: string;
      user_id: string;
      arena_handle: string | null;
      reference_code: string;
      challenge_status: string;
      challenge_title: string;
      starts_at: string | null;
      ends_at: string | null;
      timezone: string | null;
      human_only_enforced: number | null;
    }>();

  if (!reg) {
    throw new HttpError(404, 'REGISTRATION_NOT_FOUND', 'Arena registration was not found.');
  }

  assertArenaChallengeWindowOpen(
    {
      status: reg.challenge_status,
      starts_at: reg.starts_at,
      ends_at: reg.ends_at,
      timezone: reg.timezone,
    },
    'submit'
  );

  const requireHumanPledge = (reg.human_only_enforced ?? 1) === 1;
  if (!originalityConfirmed || (requireHumanPledge && !explicitHumanConfirmed)) {
    throw new HttpError(
      400,
      'ORIGINALITY_REQUIRED',
      'Originality and explicit 100% human-created confirmation are required for this challenge.'
    );
  }

  const existing = await c.env.DB.prepare(
    'SELECT id, moderation_status, object_key, mime_type, size_bytes, submission_version FROM arena_submissions WHERE registration_id = ?'
  )
    .bind(reg.id)
    .first<{
      id: string;
      moderation_status: string;
      object_key: string;
      mime_type: string;
      size_bytes: number;
      submission_version: number | null;
    }>();

  if (existing && existing.moderation_status === 'approved') {
    throw new HttpError(409, 'ALREADY_APPROVED', 'Approved submission cannot be overwritten.');
  }

  const file = form.get('file');
  let objectKey = existing?.object_key ?? '';
  let mimeType = existing?.mime_type ?? '';
  let sizeBytes = existing?.size_bytes ?? 0;

  if (file && typeof file !== 'string' && (file as File).size > 0) {
    const uploaded = file as File;
    const bytes = new Uint8Array(await uploaded.arrayBuffer());
    const validated = validateUploadedFile(bytes, uploaded.type, ['png', 'jpeg', 'webp'], 5 * 1024 * 1024);
    objectKey = buildServerObjectKey('arena-private', reg.challenge_id, validated.extension);
    mimeType = validated.mimeType;
    sizeBytes = validated.sizeBytes;
    const storage = createStorageAdapter(c.env, c.get('memoryStorage'));
    await storage.putObject(objectKey, bytes, validated.mimeType);
  } else if (!existing) {
    throw new HttpError(400, 'FILE_REQUIRED', 'Artwork image upload (PNG, JPEG, or WebP) is required.');
  }

  const submissionId = existing?.id ?? randomId();
  const nextVersion = existing ? (existing.submission_version ?? 1) + 1 : 1;
  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: authUser.userId,
    category: 'arena',
    title: submissionState === 'draft' ? 'Arena draft saved' : 'Arena entry submitted for jury moderation',
    body:
      submissionState === 'draft'
        ? `Draft "${title}" saved (version ${nextVersion}). Submit before deadline to enter judging.`
        : `Your human-created entry "${title}" is queued for PixelMint Creative Arena jury review.`,
    linkPath: '/arena/submit/',
  });

  await c.env.DB.batch([
    existing
      ? c.env.DB.prepare(
          `UPDATE arena_submissions
           SET title = ?, description = ?, ai_disclosure = ?, tools_used = ?, licensed_assets_disclosure = ?,
               reference_url = ?, object_key = ?, mime_type = ?, size_bytes = ?,
               originality_confirmed = 1, human_created_confirmed = 1, policy_version = '2026-11-arena-human-v1',
               submission_state = ?, draft_saved_at = CASE WHEN ? = 'draft' THEN ? ELSE draft_saved_at END,
               submission_version = ?, gallery_permission = ?, display_credit = ?,
               moderation_status = 'pending', submitted_at = ?
           WHERE id = ? AND user_id = ?`
        ).bind(
          title,
          description,
          toolsUsed,
          toolsUsed,
          licensedAssetsDisclosure,
          referenceUrl,
          objectKey,
          mimeType,
          sizeBytes,
          submissionState,
          submissionState,
          ts,
          nextVersion,
          galleryPermission ? 1 : 0,
          displayCredit,
          ts,
          submissionId,
          authUser.userId
        )
      : c.env.DB.prepare(
          `INSERT INTO arena_submissions
           (id, registration_id, challenge_id, user_id, title, description, ai_disclosure, tools_used,
            licensed_assets_disclosure, reference_url, object_key, mime_type, size_bytes,
            originality_confirmed, human_created_confirmed, policy_version, submission_state,
            draft_saved_at, submission_version, gallery_permission, display_credit, moderation_status, submitted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, '2026-11-arena-human-v1', ?, ?, ?, ?, ?, 'pending', ?)`
        ).bind(
          submissionId,
          reg.id,
          reg.challenge_id,
          authUser.userId,
          title,
          description,
          toolsUsed,
          toolsUsed,
          licensedAssetsDisclosure,
          referenceUrl,
          objectKey,
          mimeType,
          sizeBytes,
          submissionState,
          submissionState === 'draft' ? ts : null,
          nextVersion,
          galleryPermission ? 1 : 0,
          displayCredit,
          ts
        ),
    c.env.DB.prepare('UPDATE arena_registrations SET status = ? WHERE id = ?').bind(
      submissionState === 'draft' ? 'draft' : 'submitted',
      reg.id
    ),
    notif.statement,
    c.env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, 'participant', 'arena.submitted', 'arena_submission', ?, ?, ?)`
    ).bind(
      randomId(),
      authUser.userId,
      submissionId,
      sanitizeAuditMetadata({
        challengeId: reg.challenge_id,
        submissionState,
        version: nextVersion,
        mimeType,
        sizeBytes,
      }),
      ts
    ),
  ]);

  if (submissionState === 'submitted') {
    const replyTo = resolveStudioReplyTo(c.env);
    const handleLabel = reg.arena_handle ?? reg.reference_code ?? submissionId;
    const entrantTpl = buildArenaSubmissionReceiptEmail({
      siteUrl: c.env.PUBLIC_SITE_URL,
      replyTo,
      fullName: authUser.fullName,
      arenaHandle: reg.arena_handle,
      referenceCode: reg.reference_code,
      challengeTitle: reg.challenge_title,
      submissionTitle: title,
      submissionVersion: nextVersion,
      toolsUsed,
      endsAt: reg.ends_at,
      timezone: reg.timezone ?? 'Asia/Kolkata',
    });
    const adminTpl = buildStudioAdminNoticeEmail({
      consoleUrl: c.env.CONSOLE_URL,
      replyTo,
      programme: 'arena',
      eventTitle: `Arena Submission Ready for Moderation: ${title}`,
      referenceLabel: 'Entrant ID',
      referenceValue: handleLabel,
      summaryLine: `${handleLabel} uploaded submission v${nextVersion} ("${title}") under 100% human-created rules.`,
      consolePath: '/arena/',
    });
    await Promise.all([
      enqueueAndDispatchEmail(c.env, c.env.DB, {
        idempotencyKey: `arena:submission-receipt:${submissionId}:v${nextVersion}`,
        recipientEmail: authUser.email,
        recipientType: 'entrant',
        userId: authUser.userId,
        notificationId: notif.id,
        programme: 'arena',
        templateName: 'arena_submission_receipt',
        subject: entrantTpl.subject,
        htmlBody: entrantTpl.htmlBody,
        textBody: entrantTpl.textBody,
        metadata: { submissionId, version: nextVersion },
      }),
      enqueueAndDispatchEmail(c.env, c.env.DB, {
        idempotencyKey: `studio:arena-submit:${submissionId}:v${nextVersion}`,
        recipientEmail: replyTo,
        recipientType: 'studio_admin',
        programme: 'arena',
        templateName: 'studio_admin_arena_submit',
        subject: adminTpl.subject,
        htmlBody: adminTpl.htmlBody,
        textBody: adminTpl.textBody,
        metadata: { submissionId, version: nextVersion },
      }),
    ]);
  }

  return c.json(
    {
      ok: true,
      submissionId,
      submissionState,
      submissionVersion: nextVersion,
      moderationStatus: 'pending',
      mimeType,
      sizeBytes,
    },
    existing ? 200 : 201
  );
});

arenaRoutes.post('/submissions/:submissionId/appeal', rateLimitMiddleware('arena-appeal', 6, 300_000), async (c) => {
  const authUser = c.get('authUser')!;
  const submissionId = c.req.param('submissionId');
  const body = await parseJsonBody<Record<string, unknown>>(c);
  const appealNote = requireString(body.appealNote, 'appealNote', 1500);

  const sub = await c.env.DB.prepare(
    'SELECT id, user_id, title, moderation_status FROM arena_submissions WHERE id = ?'
  )
    .bind(submissionId)
    .first<{ id: string; user_id: string; title: string; moderation_status: string }>();

  if (!sub || sub.user_id !== authUser.userId) {
    throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Arena submission not found.');
  }
  if (!['changes_requested', 'rejected'].includes(sub.moderation_status)) {
    throw new HttpError(
      409,
      'APPEAL_INELIGIBLE',
      'Appeals or clarifications apply to submissions marked changes_requested or rejected.'
    );
  }

  const ts = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE arena_submissions SET appeal_note = ?, appeal_status = 'submitted', appeal_at = ? WHERE id = ?"
    ).bind(appealNote, ts, sub.id),
    c.env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, 'participant', 'arena.appeal.submitted', 'arena_submission', ?, ?, ?)`
    ).bind(randomId(), authUser.userId, sub.id, sanitizeAuditMetadata({ title: sub.title }), ts),
  ]);

  return c.json({ ok: true, appealStatus: 'submitted', appealAt: ts });
});

arenaRoutes.get('/submissions/:submissionId/file', async (c) => {
  const authUser = c.get('authUser')!;
  const submissionId = c.req.param('submissionId');

  const sub = await c.env.DB.prepare(
    'SELECT id, user_id, object_key, mime_type, submission_state FROM arena_submissions WHERE id = ?'
  )
    .bind(submissionId)
    .first<{ id: string; user_id: string; object_key: string; mime_type: string; submission_state: string | null }>();

  if (!sub) {
    throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Arena submission not found.');
  }

  if (sub.user_id !== authUser.userId) {
    if (sub.submission_state === 'draft') {
      throw new HttpError(403, 'DRAFT_PRIVATE', 'Private drafts belong strictly to their creator until submitted.');
    }
    const admin = await loadAdminContext(c);
    if (!hasPermission(admin.roles, 'arena.moderate')) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to view this private artwork.');
    }
  }

  const storage = createStorageAdapter(c.env, c.get('memoryStorage'));
  const obj = await storage.getObject(sub.object_key);
  if (!obj) {
    throw new HttpError(404, 'OBJECT_MISSING', 'Artwork file missing from storage.');
  }

  return new Response(obj.bytes, {
    status: 200,
    headers: {
      'Content-Type': obj.contentType || sub.mime_type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
