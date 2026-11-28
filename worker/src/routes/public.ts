import { Hono } from 'hono';
import { nowIso, randomId, sanitizeAuditMetadata } from '../lib/crypto.js';
import { optionalString, parseJsonBody, requireString, safeEmail, safeJsonParse } from '../lib/http.js';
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
    `SELECT certificate_number, holder_name, course_title, issuer_name, status, issued_at, revoked_at, revoke_reason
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
    }>();

  if (!cert) {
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
  });
});

publicRoutes.get('/public/arena/challenges', async (c) => {
  // Never emit briefs_json to unauthenticated public routes.
  const rows = await c.env.DB.prepare(
    `SELECT id, slug, title, description, category, rules_md, judging_criteria_json, status, starts_at, ends_at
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
  }>();

  return c.json({
    challenges: (rows.results ?? []).map((ch) => ({
      id: ch.id,
      slug: ch.slug,
      title: ch.title,
      description: ch.description,
      category: ch.category,
      rulesMd: ch.rules_md,
      judgingCriteria: safeJsonParse<string[]>(ch.judging_criteria_json, []),
      status: ch.status,
      startsAt: ch.starts_at,
      endsAt: ch.ends_at,
    })),
  });
});

publicRoutes.get('/public/arena/gallery', async (c) => {
  const challengeId = c.req.query('challengeId');
  const query = challengeId
    ? `SELECT s.id, s.challenge_id, ch.title AS challenge_title, s.title, s.description, s.ai_disclosure, s.display_credit, rg.arena_handle, s.public_gallery_slug, s.submitted_at
       FROM arena_submissions s
       JOIN arena_challenges ch ON ch.id = s.challenge_id
       LEFT JOIN arena_registrations rg ON rg.id = s.registration_id
       WHERE s.moderation_status = 'approved' AND s.gallery_permission = 1 AND s.challenge_id = ?
       ORDER BY s.moderated_at DESC`
    : `SELECT s.id, s.challenge_id, ch.title AS challenge_title, s.title, s.description, s.ai_disclosure, s.display_credit, rg.arena_handle, s.public_gallery_slug, s.submitted_at
       FROM arena_submissions s
       JOIN arena_challenges ch ON ch.id = s.challenge_id
       LEFT JOIN arena_registrations rg ON rg.id = s.registration_id
       WHERE s.moderation_status = 'approved' AND s.gallery_permission = 1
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
    ai_disclosure: string;
    display_credit: string | null;
    arena_handle: string | null;
    public_gallery_slug: string | null;
    submitted_at: string;
  }>;

  return c.json({
    items: items.map((item) => ({
      id: item.id,
      challengeId: item.challenge_id,
      challengeTitle: item.challenge_title,
      title: item.title,
      description: item.description,
      aiDisclosure: item.ai_disclosure,
      displayCredit: item.display_credit || item.arena_handle || 'Anonymous entrant',
      creatorHandle: item.arena_handle ?? null,
      slug: item.public_gallery_slug,
      mediaUrl: `/api/v1/public/arena/media/${encodeURIComponent(item.id)}`,
      submittedAt: item.submitted_at,
    })),
  });
});

publicRoutes.get('/public/arena/media/:submissionId', async (c) => {
  const submissionId = c.req.param('submissionId');
  const sub = await c.env.DB.prepare(
    `SELECT object_key, public_object_key, mime_type
     FROM arena_submissions
     WHERE id = ? AND moderation_status = 'approved' AND gallery_permission = 1`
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
            r.placement_label, r.award_category, r.published_at
     FROM arena_results r
     JOIN arena_challenges ch ON ch.id = r.challenge_id
     JOIN arena_submissions s ON s.id = r.submission_id
     LEFT JOIN arena_registrations rg ON rg.id = s.registration_id
     WHERE r.published = 1 AND s.moderation_status = 'approved'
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
    `INSERT INTO contact_inquiries (id, payload_json, status, created_at)
     VALUES (?, ?, 'new', ?)`
  )
    .bind(id, JSON.stringify(payload), ts)
    .run();

  return c.json(
    {
      ok: true,
      inquiryId: id,
      message: 'Your inquiry has been received by PixelMint Studio MVS.',
    },
    201
  );
});

publicRoutes.post('/public/talent', rateLimitMiddleware('talent', 6, 60_000), async (c) => {
  const body = await parseJsonBody<Record<string, unknown>>(c);
  await verifyTurnstileIfConfigured(
    c.env,
    typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined,
    c.req.header('CF-Connecting-IP')
  );

  const reference = optionalString(body.reference, 80) ?? `TAL-${Date.now()}`;
  const envelopeRaw =
    typeof body.envelope === 'string'
      ? body.envelope
      : JSON.stringify({
          roleId: optionalString(body.roleId, 80),
          roleTitle: optionalString(body.roleTitle, 140),
          name: requireString(body.name, 'name', 120),
          email: safeEmail(body.email, 'email'),
          portfolioUrl: optionalString(body.portfolioUrl, 400),
          note: requireString(body.note, 'note', 3000),
        });

  const ts = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO talent_applications (reference, envelope, received, delivery, attempts, reviewed)
     VALUES (?, ?, ?, 'stored', 0, 0)`
  )
    .bind(reference, envelopeRaw, ts)
    .run();

  await c.env.DB.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
     VALUES (?, NULL, 'public', 'talent.submitted', 'talent_application', ?, ?, ?)`
  )
    .bind(randomId(), reference, sanitizeAuditMetadata({ reference }), ts)
    .run();

  return c.json({ ok: true, reference }, 201);
});
