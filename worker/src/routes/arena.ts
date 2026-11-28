import { Hono } from 'hono';
import { requireAuth } from '../auth/firebase.js';
import { loadAdminContext, hasPermission } from '../auth/rbac.js';
import { generateMemberHandle, generateReferenceCode, nowIso, randomId, sanitizeAuditMetadata } from '../lib/crypto.js';
import { optionalString, parseJsonBody, requireString, safeJsonParse } from '../lib/http.js';
import { buildNotificationStatement } from '../notifications/service.js';
import {
  rateLimitMiddleware,
  validateUploadedFile,
  verifyTurnstileIfConfigured,
} from '../security/middleware.js';
import { buildServerObjectKey, createStorageAdapter } from '../storage/adapter.js';
import { HttpError, type HonoAppEnv } from '../types.js';

interface BriefEntry {
  id: string;
  theme: string;
  prompt: string;
}

export const arenaRoutes = new Hono<HonoAppEnv>();

arenaRoutes.use('*', requireAuth());

arenaRoutes.get('/me', async (c) => {
  const authUser = c.get('authUser')!;
  const [regsRes, subsRes, reviewsRes, resultsRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT r.*, ch.title AS challenge_title, ch.slug AS challenge_slug, ch.status AS challenge_status
       FROM arena_registrations r
       JOIN arena_challenges ch ON ch.id = r.challenge_id
       WHERE r.user_id = ? AND r.archived_at IS NULL
       ORDER BY r.created_at DESC`
    )
      .bind(authUser.userId)
      .all(),
    c.env.DB.prepare(
      `SELECT id, registration_id, challenge_id, title, description, ai_disclosure, reference_url,
              mime_type, size_bytes, originality_confirmed, gallery_permission, display_credit,
              moderation_status, public_gallery_slug, submitted_at, moderated_at
       FROM arena_submissions
       WHERE user_id = ?
       ORDER BY submitted_at DESC`
    )
      .bind(authUser.userId)
      .all(),
    c.env.DB.prepare(
      `SELECT rv.id, rv.submission_id, rv.decision, rv.notes, rv.created_at
       FROM arena_reviews rv
       JOIN arena_submissions s ON s.id = rv.submission_id
       WHERE s.user_id = ?
       ORDER BY rv.created_at DESC`
    )
      .bind(authUser.userId)
      .all(),
    c.env.DB.prepare(
      `SELECT res.id, res.challenge_id, res.submission_id, res.placement_label, res.award_category, res.published_at
       FROM arena_results res
       JOIN arena_submissions s ON s.id = res.submission_id
       WHERE s.user_id = ? AND res.published = 1`
    )
      .bind(authUser.userId)
      .all(),
  ]);

  return c.json({
    registrations: regsRes.results ?? [],
    submissions: subsRes.results ?? [],
    reviews: reviewsRes.results ?? [],
    results: resultsRes.results ?? [],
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

  if (body.rulesAccepted !== true || body.disclosureAccepted !== true) {
    throw new HttpError(
      400,
      'TERMS_REQUIRED',
      'Challenge rules and AI disclosure honesty terms must both be accepted.'
    );
  }

  const challenge = await c.env.DB.prepare(
    'SELECT id, title, status, briefs_json FROM arena_challenges WHERE id = ?'
  )
    .bind(challengeId)
    .first<{ id: string; title: string; status: string; briefs_json: string | null }>();

  if (!challenge || challenge.status !== 'open') {
    throw new HttpError(400, 'CHALLENGE_NOT_OPEN', 'Selected Arena challenge is not open for registration.');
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
  const arenaHandle = generateMemberHandle('arena');
  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: authUser.userId,
    category: 'arena',
    title: 'Arena challenge brief assigned',
    body: chosenBrief
      ? `Your brief (${chosenBrief.theme}) for ${challenge.title} is ready.`
      : `Your registration for ${challenge.title} is confirmed.`,
    linkPath: '/arena/',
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
       (id, reference_code, challenge_id, user_id, participant_type, organisation, experience_note,
        assigned_brief_id, assigned_theme, assigned_prompt, rules_accepted, disclosure_accepted, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 'registered', ?)`
    ).bind(
      regId,
      referenceCode,
      challenge.id,
      authUser.userId,
      participantType,
      organisation,
      experienceNote,
      chosenBrief?.id ?? null,
      chosenBrief?.theme ?? null,
      chosenBrief?.prompt ?? null,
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
      sanitizeAuditMetadata({ challengeId: challenge.id, briefId: chosenBrief?.id ?? null }),
      ts
    ),
  ]);

  await c.env.DB.prepare(
    'UPDATE arena_registrations SET arena_handle = ? WHERE id = ? AND arena_handle IS NULL'
  )
    .bind(arenaHandle, regId)
    .run();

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
  const aiDisclosure = requireString(form.get('aiDisclosure'), 'aiDisclosure', 1500);
  const referenceUrl = optionalString(form.get('referenceUrl'), 500);
  const displayCredit = optionalString(form.get('displayCredit'), 120) ?? authUser.fullName;
  const originalityConfirmed = form.get('originalityConfirmed') === 'true' || form.get('originalityConfirmed') === '1';
  const galleryPermission = form.get('galleryPermission') === 'true' || form.get('galleryPermission') === '1';

  if (!originalityConfirmed) {
    throw new HttpError(400, 'ORIGINALITY_REQUIRED', 'Originality confirmation is required.');
  }

  const reg = await c.env.DB.prepare(
    `SELECT r.id, r.challenge_id, r.user_id, ch.status AS challenge_status
     FROM arena_registrations r
     JOIN arena_challenges ch ON ch.id = r.challenge_id
     WHERE r.id = ? AND r.user_id = ? AND r.archived_at IS NULL`
  )
    .bind(registrationId, authUser.userId)
    .first<{ id: string; challenge_id: string; user_id: string; challenge_status: string }>();

  if (!reg) {
    throw new HttpError(404, 'REGISTRATION_NOT_FOUND', 'Arena registration was not found.');
  }
  if (reg.challenge_status !== 'open') {
    throw new HttpError(403, 'CHALLENGE_CLOSED', 'Submissions are not currently open for this challenge.');
  }

  const file = form.get('file');
  if (!file || typeof file === 'string') {
    throw new HttpError(400, 'FILE_REQUIRED', 'Artwork image upload is required.');
  }
  const uploaded = file as File;
  const bytes = new Uint8Array(await uploaded.arrayBuffer());
  const validated = validateUploadedFile(bytes, uploaded.type, ['png', 'jpeg', 'webp'], 5 * 1024 * 1024);

  const objectKey = buildServerObjectKey('arena-private', reg.challenge_id, validated.extension);
  const storage = createStorageAdapter(c.env, c.get('memoryStorage'));
  await storage.putObject(objectKey, bytes, validated.mimeType);

  const existing = await c.env.DB.prepare(
    'SELECT id, moderation_status FROM arena_submissions WHERE registration_id = ?'
  )
    .bind(reg.id)
    .first<{ id: string; moderation_status: string }>();

  if (existing && existing.moderation_status === 'approved') {
    throw new HttpError(409, 'ALREADY_APPROVED', 'Approved submission cannot be overwritten.');
  }

  const submissionId = existing?.id ?? randomId();
  const ts = nowIso();
  const notif = buildNotificationStatement(c.env.DB, {
    userId: authUser.userId,
    category: 'arena',
    title: 'Arena entry submitted for moderation',
    body: `Your submission "${title}" is queued for Arena moderator review.`,
    linkPath: '/arena/',
  });

  await c.env.DB.batch([
    existing
      ? c.env.DB.prepare(
          `UPDATE arena_submissions
           SET title = ?, description = ?, ai_disclosure = ?, reference_url = ?,
               object_key = ?, mime_type = ?, size_bytes = ?, originality_confirmed = 1,
               gallery_permission = ?, display_credit = ?, moderation_status = 'pending',
               submitted_at = ?
           WHERE id = ? AND user_id = ?`
        ).bind(
          title,
          description,
          aiDisclosure,
          referenceUrl,
          objectKey,
          validated.mimeType,
          validated.sizeBytes,
          galleryPermission ? 1 : 0,
          displayCredit,
          ts,
          submissionId,
          authUser.userId
        )
      : c.env.DB.prepare(
          `INSERT INTO arena_submissions
           (id, registration_id, challenge_id, user_id, title, description, ai_disclosure, reference_url,
            object_key, mime_type, size_bytes, originality_confirmed, gallery_permission, display_credit,
            moderation_status, submitted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 'pending', ?)`
        ).bind(
          submissionId,
          reg.id,
          reg.challenge_id,
          authUser.userId,
          title,
          description,
          aiDisclosure,
          referenceUrl,
          objectKey,
          validated.mimeType,
          validated.sizeBytes,
          galleryPermission ? 1 : 0,
          displayCredit,
          ts
        ),
    c.env.DB.prepare("UPDATE arena_registrations SET status = 'submitted' WHERE id = ?").bind(reg.id),
    notif.statement,
    c.env.DB.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
       VALUES (?, ?, 'participant', 'arena.submitted', 'arena_submission', ?, ?, ?)`
    ).bind(
      randomId(),
      authUser.userId,
      submissionId,
      sanitizeAuditMetadata({ challengeId: reg.challenge_id, mimeType: validated.mimeType, sizeBytes: validated.sizeBytes }),
      ts
    ),
  ]);

  return c.json(
    {
      ok: true,
      submissionId,
      moderationStatus: 'pending',
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
    },
    existing ? 200 : 201
  );
});

arenaRoutes.get('/submissions/:submissionId/file', async (c) => {
  const authUser = c.get('authUser')!;
  const submissionId = c.req.param('submissionId');

  const sub = await c.env.DB.prepare(
    'SELECT id, user_id, object_key, mime_type FROM arena_submissions WHERE id = ?'
  )
    .bind(submissionId)
    .first<{ id: string; user_id: string; object_key: string; mime_type: string }>();

  if (!sub) {
    throw new HttpError(404, 'SUBMISSION_NOT_FOUND', 'Arena submission not found.');
  }

  if (sub.user_id !== authUser.userId) {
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
