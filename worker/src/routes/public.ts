import { Hono } from 'hono';
import { nowIso, randomId, sanitizeAuditMetadata } from '../lib/crypto.js';
import { optionalString, parseJsonBody, requireString, safeEmail, safeJsonParse } from '../lib/http.js';
import { getTalentPublicKeyBundle, parseSealedTalentEnvelope } from '../lib/talent-crypto.js';
import {
  enqueueAndDispatchEmail,
  processEmailWebhookEvent,
  resolveStudioReplyTo,
  verifyResendWebhookSignature,
} from '../notifications/service.js';
import { buildClientReceiptEmail, buildStudioAdminNoticeEmail } from '../notifications/templates.js';
import { rateLimitMiddleware, verifyTurnstileIfConfigured } from '../security/middleware.js';
import { createStorageAdapter } from '../storage/adapter.js';
import { HttpError, type HonoAppEnv } from '../types.js';

export const publicRoutes = new Hono<HonoAppEnv>();

publicRoutes.get('/health', (c) => {
  return c.json({
    ok: true,
    service: 'pixelmint-studio-api',
    environment: c.env.ENVIRONMENT ?? 'development',
    storageProvider: c.env.STORAGE_PROVIDER ?? (c.env.STORAGE ? 'r2' : 'memory'),
    timestamp: nowIso(),
  });
});

publicRoutes.get('/public/content', async (c) => {
  const db = c.env.DB;
  const [settingsRes, pagesRes, projectsRes, showcaseRes, faqsRes, testimonialsRes, statsRes] =
    await Promise.all([
      db.prepare('SELECT key, value_json, updated_at FROM site_settings').all<{
        key: string;
        value_json: string;
        updated_at: string;
      }>(),
      db
        .prepare("SELECT slug, title, sections_json, updated_at FROM site_pages WHERE status = 'published'")
        .all<{ slug: string; title: string; sections_json: string; updated_at: string }>(),
      db
        .prepare(
          'SELECT slug, name, kind, categories_json, description, context, live_url, tech_json, media_path, gallery_path, is_concept, featured_home, sort_order FROM projects WHERE published = 1 ORDER BY sort_order ASC, name ASC'
        )
        .all<{
          slug: string;
          name: string;
          kind: string;
          categories_json: string;
          description: string;
          context: string;
          live_url: string | null;
          tech_json: string;
          media_path: string | null;
          gallery_path: string | null;
          is_concept: number;
          featured_home: number;
          sort_order: number;
        }>(),
      db
        .prepare(
          'SELECT slug, title, category, asset_path, caption, featured, verified_client_approved, sort_order FROM showcase_items WHERE published = 1 ORDER BY sort_order ASC'
        )
        .all<{
          slug: string;
          title: string;
          category: string;
          asset_path: string;
          caption: string | null;
          featured: number;
          verified_client_approved: number;
          sort_order: number;
        }>(),
      db
        .prepare('SELECT id, category, question, answer, sort_order FROM faqs WHERE published = 1 ORDER BY sort_order ASC')
        .all<{ id: string; category: string; question: string; answer: string; sort_order: number }>(),
      // Strictly gate testimonials and statistics on BOTH verified = 1 AND published = 1
      db
        .prepare(
          'SELECT id, author_name, designation, organisation, quote FROM testimonials WHERE verified = 1 AND published = 1'
        )
        .all<{
          id: string;
          author_name: string;
          designation: string | null;
          organisation: string | null;
          quote: string;
        }>(),
      db
        .prepare('SELECT id, label, value FROM statistics WHERE verified = 1 AND published = 1')
        .all<{ id: string; label: string; value: string }>(),
    ]);

  const settings: Record<string, unknown> = {};
  for (const row of settingsRes.results ?? []) {
    settings[row.key] = safeJsonParse(row.value_json, {});
  }

  return c.json({
    settings,
    pages: (pagesRes.results ?? []).map((p) => ({
      slug: p.slug,
      title: p.title,
      sections: safeJsonParse(p.sections_json, []),
      updatedAt: p.updated_at,
    })),
    projects: (projectsRes.results ?? []).map((p) => ({
      slug: p.slug,
      name: p.name,
      kind: p.kind,
      categories: safeJsonParse<string[]>(p.categories_json, []),
      description: p.description,
      context: p.context,
      liveUrl: p.live_url,
      tech: safeJsonParse<string[]>(p.tech_json, []),
      mediaPath: p.media_path,
      galleryPath: p.gallery_path,
      isConcept: p.is_concept === 1,
      featuredHome: p.featured_home === 1,
    })),
    showcase: (showcaseRes.results ?? []).map((s) => ({
      slug: s.slug,
      title: s.title,
      category: s.category,
      assetPath: s.asset_path,
      caption: s.caption,
      featured: s.featured === 1,
      verifiedClientApproved: s.verified_client_approved === 1,
    })),
    faqs: faqsRes.results ?? [],
    testimonials: testimonialsRes.results ?? [],
    statistics: statsRes.results ?? [],
  });
});

publicRoutes.get('/public/society/courses', async (c) => {
  const db = c.env.DB;
  const [coursesRes, modulesRes, lessonsRes, cohortsRes, announcementsRes] = await Promise.all([
    db
      .prepare(
        'SELECT id, slug, title, description, outcomes_json, capstone_brief, self_weeks, live_weeks, live_price_inr, mode, eligibility, verified FROM courses WHERE published = 1 AND archived_at IS NULL ORDER BY id ASC'
      )
      .all<{
        id: string;
        slug: string;
        title: string;
        description: string;
        outcomes_json: string;
        capstone_brief: string;
        self_weeks: number | null;
        live_weeks: number | null;
        live_price_inr: number | null;
        mode: string;
        eligibility: string | null;
        verified: number;
      }>(),
    db
      .prepare('SELECT id, course_id, position, title, summary FROM course_modules ORDER BY position ASC')
      .all<{ id: string; course_id: string; position: number; title: string; summary: string | null }>(),
    db
      .prepare(
        'SELECT id, module_id, position, title FROM course_lessons WHERE published = 1 ORDER BY position ASC'
      )
      .all<{ id: string; module_id: string; position: number; title: string }>(),
    db
      .prepare(
        "SELECT id, course_id, name, status, exam_required, opens_at, closes_at, starts_at, ends_at FROM cohorts WHERE status != 'archived' ORDER BY created_at DESC"
      )
      .all<{
        id: string;
        course_id: string;
        name: string;
        status: string;
        exam_required: number;
        opens_at: string | null;
        closes_at: string | null;
        starts_at: string | null;
        ends_at: string | null;
      }>(),
    db
      .prepare(
        "SELECT id, scope, cohort_id, title, body, created_at FROM announcements WHERE published = 1 AND scope IN ('society', 'global') ORDER BY created_at DESC LIMIT 20"
      )
      .all<{
        id: string;
        scope: string;
        cohort_id: string | null;
        title: string;
        body: string;
        created_at: string;
      }>(),
  ]);

  const lessonsByModule = new Map<string, Array<{ id: string; position: number; title: string }>>();
  for (const l of lessonsRes.results ?? []) {
    const arr = lessonsByModule.get(l.module_id) ?? [];
    arr.push({ id: l.id, position: l.position, title: l.title });
    lessonsByModule.set(l.module_id, arr);
  }

  const modulesByCourse = new Map<
    string,
    Array<{ id: string; position: number; title: string; summary: string | null; lessons: Array<{ id: string; position: number; title: string }> }>
  >();
  for (const m of modulesRes.results ?? []) {
    const arr = modulesByCourse.get(m.course_id) ?? [];
    arr.push({
      id: m.id,
      position: m.position,
      title: m.title,
      summary: m.summary,
      lessons: lessonsByModule.get(m.id) ?? [],
    });
    modulesByCourse.set(m.course_id, arr);
  }

  const cohortsByCourse = new Map<string, unknown[]>();
  for (const ch of cohortsRes.results ?? []) {
    const arr = cohortsByCourse.get(ch.course_id) ?? [];
    arr.push({
      id: ch.id,
      name: ch.name,
      status: ch.status,
      examRequired: ch.exam_required === 1,
      opensAt: ch.opens_at,
      closesAt: ch.closes_at,
      startsAt: ch.starts_at,
      endsAt: ch.ends_at,
    });
    cohortsByCourse.set(ch.course_id, arr);
  }

  return c.json({
    courses: (coursesRes.results ?? []).map((course) => ({
      id: course.id,
      slug: course.slug,
      title: course.title,
      description: course.description,
      outcomes: safeJsonParse<string[]>(course.outcomes_json, []),
      capstoneBrief: course.capstone_brief,
      selfWeeks: course.self_weeks,
      liveWeeks: course.live_weeks,
      livePriceInr: course.live_price_inr,
      mode: course.mode,
      eligibility: course.eligibility,
      verified: course.verified === 1,
      modules: modulesByCourse.get(course.id) ?? [],
      cohorts: cohortsByCourse.get(course.id) ?? [],
    })),
    announcements: announcementsRes.results ?? [],
  });
});

publicRoutes.get('/public/society/verify', rateLimitMiddleware('cert-verify', 30, 60_000), async (c) => {
  const ref = (c.req.query('ref') ?? '').trim().toUpperCase();
  if (!ref) {
    throw new HttpError(400, 'MISSING_REFERENCE', 'Certificate number reference is required.');
  }

  const cert = await c.env.DB.prepare(
    `SELECT certificate_number, holder_name, course_title, issuer_name, status, issued_at, revoked_at, revoke_reason, reissue_count
     FROM certificates
     WHERE UPPER(certificate_number) = ?`
  )
    .bind(ref)
    .first<{
      certificate_number: string;
      holder_name: string;
      course_title: string;
      issuer_name: string;
      status: 'Valid' | 'Revoked' | 'Superseded';
      issued_at: string;
      revoked_at: string | null;
      revoke_reason: string | null;
      reissue_count: number;
    }>();

  if (!cert) {
    const superseded = await c.env.DB.prepare(
      `SELECT sc.certificate_number, sc.superseded_at, cur.certificate_number AS replaced_by_number, cur.status AS current_status
       FROM superseded_certificates sc
       JOIN certificates cur ON cur.id = sc.current_certificate_id
       WHERE UPPER(sc.certificate_number) = ?`
    )
      .bind(ref)
      .first<{
        certificate_number: string;
        superseded_at: string;
        replaced_by_number: string;
        current_status: string;
      }>();

    if (superseded) {
      return c.json({
        status: 'Superseded',
        certificateNumber: superseded.certificate_number,
        supersededAt: superseded.superseded_at,
        replacedByCertificateNumber: superseded.current_status === 'Valid' ? superseded.replaced_by_number : null,
      });
    }
    return c.json({ status: 'Not found', certificateNumber: ref });
  }

  if (cert.status === 'Revoked') {
    // Public security policy: revoked records conceal personal holder details.
    return c.json({
      status: 'Revoked',
      certificateNumber: cert.certificate_number,
      revokedAt: cert.revoked_at,
      revokeReason: cert.revoke_reason ?? 'Revoked by PixelMint Society administration.',
    });
  }

  return c.json({
    status: cert.status,
    certificateNumber: cert.certificate_number,
    holderName: cert.holder_name,
    courseTitle: cert.course_title,
    issuerName: cert.issuer_name,
    issuedAt: cert.issued_at,
    reissueCount: cert.reissue_count,
  });
});

publicRoutes.get('/public/arena/challenges', async (c) => {
  // Never emit briefs_json to unauthenticated public routes.
  const rows = await c.env.DB.prepare(
    `SELECT id, slug, title, description, category, rules_md, judging_criteria_json, status, starts_at, ends_at,
            timezone, allowed_tools_json, deliverables_json, policy_version, human_only_enforced
     FROM arena_challenges
     WHERE status != 'archived'
     ORDER BY created_at DESC`
  ).all<{
    id: string;
    slug: string;
    title: string;
    description: string;
    category: string;
    rules_md: string | null;
    judging_criteria_json: string;
    status: string;
    starts_at: string | null;
    ends_at: string | null;
    timezone: string | null;
    allowed_tools_json: string | null;
    deliverables_json: string | null;
    policy_version: string | null;
    human_only_enforced: number | null;
  }>();

  return c.json({
    challenges: (rows.results ?? []).map((ch) => ({
      id: ch.id,
      slug: ch.slug,
      title: ch.title,
      description: ch.description,
      category: ch.category,
      rulesMd: ch.rules_md,
      judgingCriteria: safeJsonParse<unknown[]>(ch.judging_criteria_json, []),
      status: ch.status,
      startsAt: ch.starts_at,
      endsAt: ch.ends_at,
      timezone: ch.timezone ?? 'Asia/Kolkata',
      allowedTools: safeJsonParse<string[]>(ch.allowed_tools_json, []),
      deliverables: safeJsonParse<string[]>(ch.deliverables_json, []),
      policyVersion: ch.policy_version ?? '2026-11-arena-human-v1',
      humanOnlyEnforced: (ch.human_only_enforced ?? 1) === 1,
    })),
  });
});

publicRoutes.get('/public/arena/gallery', async (c) => {
  const challengeId = c.req.query('challengeId');
  const baseFilter =
    "s.moderation_status = 'approved' AND COALESCE(s.submission_state, 'submitted') = 'submitted' AND s.gallery_permission = 1";
  const query = challengeId
    ? `SELECT s.id, s.challenge_id, ch.title AS challenge_title, s.title, s.description,
              COALESCE(s.tools_used, s.ai_disclosure) AS tools_used, s.licensed_assets_disclosure,
              s.human_created_confirmed, s.policy_version, s.ai_disclosure,
              s.display_credit, rg.arena_handle, s.public_gallery_slug, s.submitted_at,
              r.placement_label, r.award_category, r.jury_citation
       FROM arena_submissions s
       JOIN arena_challenges ch ON ch.id = s.challenge_id
       LEFT JOIN arena_registrations rg ON rg.id = s.registration_id
       LEFT JOIN arena_results r ON r.submission_id = s.id AND r.published = 1
       WHERE ${baseFilter} AND s.challenge_id = ?
       ORDER BY s.moderated_at DESC`
    : `SELECT s.id, s.challenge_id, ch.title AS challenge_title, s.title, s.description,
              COALESCE(s.tools_used, s.ai_disclosure) AS tools_used, s.licensed_assets_disclosure,
              s.human_created_confirmed, s.policy_version, s.ai_disclosure,
              s.display_credit, rg.arena_handle, s.public_gallery_slug, s.submitted_at,
              r.placement_label, r.award_category, r.jury_citation
       FROM arena_submissions s
       JOIN arena_challenges ch ON ch.id = s.challenge_id
       LEFT JOIN arena_registrations rg ON rg.id = s.registration_id
       LEFT JOIN arena_results r ON r.submission_id = s.id AND r.published = 1
       WHERE ${baseFilter}
       ORDER BY s.moderated_at DESC`;

  const res = challengeId
    ? await c.env.DB.prepare(query).bind(challengeId).all()
    : await c.env.DB.prepare(query).all();

  const items = (res.results ?? []) as Array<{
    id: string;
    challenge_id: string;
    challenge_title: string;
    title: string;
    description: string;
    tools_used: string;
    licensed_assets_disclosure: string | null;
    human_created_confirmed: number;
    policy_version: string | null;
    ai_disclosure: string;
    display_credit: string | null;
    arena_handle: string | null;
    public_gallery_slug: string | null;
    submitted_at: string;
    placement_label: string | null;
    award_category: string | null;
    jury_citation: string | null;
  }>;

  return c.json({
    items: items.map((item) => ({
      id: item.id,
      challengeId: item.challenge_id,
      challengeTitle: item.challenge_title,
      title: item.title,
      description: item.description,
      toolsUsed: item.tools_used,
      licensedAssetsDisclosure: item.licensed_assets_disclosure,
      humanCreatedConfirmed: item.human_created_confirmed === 1,
      policyVersion: item.policy_version ?? '2026-11-arena-human-v1',
      aiDisclosure: item.ai_disclosure,
      displayCredit: item.display_credit || item.arena_handle || 'Anonymous entrant',
      creatorHandle: item.arena_handle ?? null,
      slug: item.public_gallery_slug,
      mediaUrl: `/api/v1/public/arena/media/${encodeURIComponent(item.id)}`,
      submittedAt: item.submitted_at,
      placementLabel: item.placement_label ?? null,
      awardCategory: item.award_category ?? null,
      juryCitation: item.jury_citation ?? null,
    })),
  });
});

publicRoutes.get('/public/arena/media/:submissionId', async (c) => {
  const submissionId = c.req.param('submissionId');
  const sub = await c.env.DB.prepare(
    `SELECT object_key, public_object_key, mime_type
     FROM arena_submissions
     WHERE id = ?
       AND moderation_status = 'approved'
       AND COALESCE(submission_state, 'submitted') = 'submitted'
       AND gallery_permission = 1`
  )
    .bind(submissionId)
    .first<{ object_key: string; public_object_key: string | null; mime_type: string }>();

  if (!sub) {
    throw new HttpError(404, 'MEDIA_NOT_FOUND', 'Approved gallery artwork not found.');
  }

  const adapter = createStorageAdapter(c.env, c.get('memoryStorage'));
  const obj = await adapter.getObject(sub.public_object_key ?? sub.object_key);
  if (!obj) {
    throw new HttpError(404, 'MEDIA_OBJECT_MISSING', 'Artwork file could not be loaded.');
  }

  return new Response(obj.bytes, {
    status: 200,
    headers: {
      'Content-Type': obj.contentType || sub.mime_type,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

publicRoutes.get('/public/arena/results', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT r.id, r.challenge_id, ch.title AS challenge_title, r.submission_id,
            s.title AS submission_title, s.display_credit, rg.arena_handle, s.gallery_permission,
            r.placement_label, r.award_category, r.jury_citation, r.published_at
     FROM arena_results r
     JOIN arena_challenges ch ON ch.id = r.challenge_id
     JOIN arena_submissions s ON s.id = r.submission_id
     LEFT JOIN arena_registrations rg ON rg.id = s.registration_id
     WHERE r.published = 1
       AND s.moderation_status = 'approved'
       AND COALESCE(s.submission_state, 'submitted') = 'submitted'
     ORDER BY r.published_at DESC`
  ).all<{
    id: string;
    challenge_id: string;
    challenge_title: string;
    submission_id: string;
    submission_title: string;
    display_credit: string | null;
    arena_handle: string | null;
    gallery_permission: number;
    placement_label: string;
    award_category: string | null;
    jury_citation: string | null;
    published_at: string | null;
  }>();

  return c.json({
    results: (rows.results ?? []).map((r) => ({
      id: r.id,
      challengeId: r.challenge_id,
      challengeTitle: r.challenge_title,
      submissionId: r.submission_id,
      submissionTitle: r.submission_title,
      displayCredit: r.display_credit || r.arena_handle || 'Awarded participant',
      creatorHandle: r.arena_handle ?? null,
      placementLabel: r.placement_label,
      awardCategory: r.award_category,
      juryCitation: r.jury_citation ?? null,
      publishedAt: r.published_at,
      mediaUrl: r.gallery_permission === 1 ? `/api/v1/public/arena/media/${encodeURIComponent(r.submission_id)}` : null,
    })),
  });
});

publicRoutes.post('/public/contact', rateLimitMiddleware('contact', 8, 60_000), async (c) => {
  const body = await parseJsonBody<Record<string, unknown>>(c);
  await verifyTurnstileIfConfigured(
    c.env,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    c.req.header('CF-Connecting-IP')
  );

  const name = requireString(body.name, 'name', 120);
  const email = safeEmail(body.email, 'email');
  const message = requireString(body.message, 'message', 3000);
  const company = optionalString(body.company, 140);
  const service = optionalString(body.service, 160);
  const timeline = optionalString(body.timeline, 120);
  const sourcePage = optionalString(body.sourcePage, 160);

  const id = randomId();
  const ts = nowIso();
  const payload = {
    name,
    email,
    company,
    service,
    timeline,
    sourcePage,
    message,
  };

  await c.env.DB.prepare(
    `INSERT INTO contact_inquiries (id, payload_json, status, policy_version, policy_accepted_at, created_at)
     VALUES (?, ?, 'new', '2026-11-studio-v1', ?, ?)`
  )
    .bind(id, JSON.stringify(payload), ts, ts)
    .run();

  const replyTo = resolveStudioReplyTo(c.env);
  const adminTpl = buildStudioAdminNoticeEmail({
    consoleUrl: c.env.CONSOLE_URL,
    replyTo,
    programme: 'studio',
    eventTitle: `New Project Inquiry (${service ?? 'General'})`,
    referenceLabel: 'Inquiry ID',
    referenceValue: id,
    summaryLine: `A new project brief arrived on ${sourcePage ?? '/contact/'}. Open the Console Inquiries view to inspect details and respond.`,
    consolePath: '/inquiries/',
  });
  await enqueueAndDispatchEmail(c.env, c.env.DB, {
    idempotencyKey: `studio:contact:${id}`,
    recipientEmail: replyTo,
    recipientType: 'studio_admin',
    programme: 'studio',
    templateName: 'studio_admin_contact_inquiry',
    subject: adminTpl.subject,
    htmlBody: adminTpl.htmlBody,
    textBody: adminTpl.textBody,
    metadata: { inquiryId: id, sourcePage },
  });

  const receipt=buildClientReceiptEmail({name, service:service ?? 'Studio project', reference:id, replyTo, site:c.env.PUBLIC_SITE_URL});
  await enqueueAndDispatchEmail(c.env,c.env.DB,{
    idempotencyKey:'client:inquiry:'+id, recipientEmail:email, recipientType:'contact', programme:'studio',
    templateName:'client_inquiry_receipt', subject:receipt.subject, htmlBody:receipt.htmlBody, textBody:receipt.textBody,
  });

  return c.json(
    {
      ok: true,
      inquiryId: id,
      message: 'Your inquiry has been received by PixelMint Studio MVS.',
    },
    201
  );
});

publicRoutes.get('/public/talent/key', async (c) => {
  const bundle = await getTalentPublicKeyBundle(c.env);
  return c.json({ ok: true, ...bundle });
});

publicRoutes.post('/public/talent', rateLimitMiddleware('talent', 6, 60_000), async (c) => {
  const body = await parseJsonBody<Record<string, unknown>>(c);
  await verifyTurnstileIfConfigured(
    c.env,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    c.req.header('CF-Connecting-IP')
  );

  for (const field of ['name', 'email', 'portfolio', 'portfolioUrl', 'note', 'message']) {
    if (body[field] !== undefined && body[field] !== null && String(body[field]).trim() !== '') {
      throw new HttpError(
        400,
        'PLAINTEXT_TALENT_REJECTED',
        'Plaintext applicant fields are not accepted; encrypt application data client-side into a sealed envelope.'
      );
    }
  }

  if (typeof body.envelope !== 'string') {
    throw new HttpError(
      400,
      'ENCRYPTED_ENVELOPE_REQUIRED',
      'A client-encrypted sealed envelope is required for talent intake.'
    );
  }
  const sealedEnvelope = parseSealedTalentEnvelope(body.envelope);
  if (!sealedEnvelope) {
    throw new HttpError(
      400,
      'INVALID_ENCRYPTED_ENVELOPE',
      'Talent intake requires a valid v1 RSA-OAEP-256/A256GCM encrypted envelope without plaintext fields.'
    );
  }

  const reference = optionalString(body.reference, 80) ?? `TAL-${Date.now()}`;
  const envelopeRaw = JSON.stringify(sealedEnvelope);

  const ts = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO talent_applications (reference, envelope, received, delivery, attempts, reviewed, policy_version, policy_accepted_at)
     VALUES (?, ?, ?, 'stored', 0, 0, '2026-11-studio-v1', ?)`
  )
    .bind(reference, envelopeRaw, ts, ts)
    .run();

  await c.env.DB.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
     VALUES (?, NULL, 'public', 'talent.submitted', 'talent_application', ?, ?, ?)`
  )
    .bind(randomId(), reference, sanitizeAuditMetadata({ reference, envelopeFormat: 'sealed_v1' }), ts)
    .run();

  const replyTo = resolveStudioReplyTo(c.env);
  const adminTpl = buildStudioAdminNoticeEmail({
    consoleUrl: c.env.CONSOLE_URL,
    replyTo,
    programme: 'studio',
    eventTitle: 'New Encrypted Talent Application Received',
    referenceLabel: 'Talent Reference',
    referenceValue: reference,
    summaryLine: `A client-encrypted talent intake envelope (${reference}) was stored in D1. Authorized staff can inspect and decrypt it inside PixelMint Console.`,
    consolePath: '/inquiries/',
  });
  await enqueueAndDispatchEmail(c.env, c.env.DB, {
    idempotencyKey: `studio:talent:${reference}`,
    recipientEmail: replyTo,
    recipientType: 'studio_admin',
    programme: 'studio',
    templateName: 'studio_admin_talent_application',
    subject: adminTpl.subject,
    htmlBody: adminTpl.htmlBody,
    textBody: adminTpl.textBody,
    metadata: { reference, envelopeFormat: 'sealed_v1' },
  });

  return c.json({ ok: true, reference, encrypted: true }, 201);
});

publicRoutes.post('/webhooks/email', rateLimitMiddleware('email-webhook', 120, 60_000), async (c) => {
  const secret = c.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) {
    throw new HttpError(503, 'WEBHOOK_NOT_CONFIGURED', 'Email webhook signing secret is not configured.');
  }

  const rawBody = await c.req.text();
  const valid = await verifyResendWebhookSignature(secret, rawBody, {
    svixId: c.req.header('svix-id'),
    svixTimestamp: c.req.header('svix-timestamp'),
    svixSignature: c.req.header('svix-signature'),
  });

  if (!valid) {
    throw new HttpError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature verification failed.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Webhook body must be valid JSON.');
  }

  const eventId =
    c.req.header('svix-id')?.trim() ||
    (typeof parsed.id === 'string' ? parsed.id : '') ||
    randomId();
  const eventType = typeof parsed.type === 'string' ? parsed.type : 'unknown';
  const dataObj = (parsed.data && typeof parsed.data === 'object' ? parsed.data : {}) as Record<string, unknown>;
  const providerMessageId =
    typeof dataObj.email_id === 'string'
      ? dataObj.email_id
      : typeof dataObj.id === 'string'
        ? dataObj.id
        : null;

  const outcome = await processEmailWebhookEvent(c.env.DB, {
    eventId,
    eventType,
    providerMessageId,
    payload: parsed,
  });

  return c.json({ ok: true, ...outcome });
});

publicRoutes.get('/public/site-images', async c => {
  const {results}=await c.env.DB.prepare('SELECT source,asset_id,alt FROM website_images').all();
  return c.json({images:results});
});
publicRoutes.get('/public/site-images/:id', async c => {
  const id=c.req.param('id');
  const row=await c.env.DB.prepare('SELECT mime FROM website_images WHERE asset_id=?').bind(id).first<{mime:string}>();
  if(!row) throw new HttpError(404,'NOT_FOUND','This image is unavailable.');
  const image=await createStorageAdapter(c.env,c.get('memoryStorage')).getObject('site-media/published/'+id);
  if(!image) throw new HttpError(404,'NOT_FOUND','This image is unavailable.');
  return new Response(image.bytes,{headers:{'Content-Type':row.mime,'Cache-Control':'public,max-age=300','X-Content-Type-Options':'nosniff'}});
});
