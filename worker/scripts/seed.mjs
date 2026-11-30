import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function nowIso() {
  return new Date().toISOString();
}

async function loadSeedInputs(studioRoot) {
  const coursesJson = JSON.parse(
    fs.readFileSync(path.join(studioRoot, 'src', 'config', 'society-courses.json'), 'utf8')
  );
  const { localProgrammes } = await import(
    pathToFileURL(path.join(studioRoot, 'server', 'local-programmes.mjs')).href
  );
  const lessonsPath = path.join(studioRoot, 'server', 'lessons.json');
  const lessonsJson = fs.existsSync(lessonsPath) ? JSON.parse(fs.readFileSync(lessonsPath, 'utf8')) : {};
  const siteSettingsRaw = fs.readFileSync(path.join(studioRoot, 'src', 'config', 'site.ts'), 'utf8');
  return { coursesJson, localProgrammes, lessonsJson, hasSiteTs: siteSettingsRaw.length > 0 };
}

/**
 * Idempotently seeds verified PixelMint configuration, Society courses/modules/lessons/exams,
 * and Arena challenges into any D1-compatible interface. Never seeds fabricated testimonials or stats.
 */
export async function seedDatabase(d1, options = {}) {
  const studioRoot = options.studioRoot ?? path.resolve(import.meta.dirname, '..', '..');
  const { coursesJson, localProgrammes, lessonsJson } = await loadSeedInputs(studioRoot);
  const ts = nowIso();

  const statements = [
    d1
      .prepare(
        `INSERT INTO site_settings (key, value_json, updated_at)
         VALUES ('studio_contact', ?, ?)
         ON CONFLICT(key) DO NOTHING`
      )
      .bind(
        JSON.stringify({
          name: 'PixelMint Studio MVS',
          email: 'pixelmintstudiomvs@gmail.com',
        }),
        ts
      ),
  ];

  const metaCourses = Array.isArray(coursesJson.courses) ? coursesJson.courses : [];
  const localSociety = Array.isArray(localProgrammes.society) ? localProgrammes.society : [];
  const metaById = new Map(metaCourses.map((c) => [c.id, c]));

  for (const soc of localSociety) {
    const courseId = soc.courseId ?? soc.id.replace(/^alpha-/, '');
    const meta = metaById.get(courseId) ?? {};
    const outcomes = Array.isArray(meta.outcomes) ? meta.outcomes : [];
    const description = String(
      meta.summary ?? meta.description ?? `${soc.name} learning track under PixelMint Society.`
    );
    const selfWeeks = typeof meta.selfWeeks === 'number' ? meta.selfWeeks : null;
    const liveWeeks = typeof meta.liveWeeks === 'number' ? meta.liveWeeks : null;
    const livePriceInr = typeof meta.livePrice === 'number' ? meta.livePrice : null;

    statements.push(
      d1
        .prepare(
          `INSERT INTO courses
           (id, slug, title, description, outcomes_json, capstone_brief, self_weeks, live_weeks,
            live_price_inr, mode, verified, published, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'self-paced', 1, 1, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title,
             description = excluded.description,
             outcomes_json = excluded.outcomes_json,
             capstone_brief = excluded.capstone_brief,
             updated_at = excluded.updated_at`
        )
        .bind(
          courseId,
          courseId,
          meta.title ?? soc.name,
          description,
          JSON.stringify(outcomes),
          String(soc.capstone ?? meta.capstone ?? ''),
          selfWeeks,
          liveWeeks,
          livePriceInr,
          ts,
          ts
        )
    );

    const modules = Array.isArray(soc.modules) ? soc.modules : [];
    const courseLessonsMap =
      (soc.lessons && typeof soc.lessons === 'object' ? soc.lessons : null) ??
      lessonsJson[courseId] ??
      {};

    modules.forEach((modTitle, modIdx) => {
      const moduleId = `${courseId}-mod-${modIdx + 1}`;
      const lessonContent = String(courseLessonsMap[modTitle] ?? '');
      const lessonId = `${moduleId}-lesson-1`;

      statements.push(
        d1
          .prepare(
            `INSERT INTO course_modules (id, course_id, position, title, summary)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               position = excluded.position`
          )
          .bind(moduleId, courseId, modIdx + 1, String(modTitle), null),
        d1
          .prepare(
            `INSERT INTO course_lessons (id, module_id, position, title, content_md, published)
             VALUES (?, ?, 1, ?, ?, 1)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               content_md = excluded.content_md`
          )
          .bind(lessonId, moduleId, String(modTitle), lessonContent)
      );
    });

    const assignments = Array.isArray(soc.assignments) ? soc.assignments : [];
    assignments.forEach((briefText, aIdx) => {
      statements.push(
        d1
          .prepare(
            `INSERT INTO assessments (id, course_id, title, kind, brief, required)
             VALUES (?, ?, ?, 'assignment', ?, 1)
             ON CONFLICT(id) DO UPDATE SET brief = excluded.brief`
          )
          .bind(`${courseId}-assign-${aIdx + 1}`, courseId, `Assignment ${aIdx + 1}`, String(briefText))
      );
    });
    if (soc.capstone) {
      statements.push(
        d1
          .prepare(
            `INSERT INTO assessments (id, course_id, title, kind, brief, required)
             VALUES (?, ?, 'Capstone Project', 'capstone', ?, 1)
             ON CONFLICT(id) DO UPDATE SET brief = excluded.brief`
          )
          .bind(`${courseId}-capstone`, courseId, String(soc.capstone))
      );
    }

    const cohortId = soc.id;
    statements.push(
      d1
        .prepare(
          `INSERT INTO cohorts (id, course_id, name, status, exam_required, created_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             status = excluded.status`
        )
        .bind(cohortId, courseId, String(soc.name), soc.open ? 'open' : 'closed', soc.examOnRegistration ? 1 : 0, ts)
    );

    if (soc.exam) {
      const examId = `exam-${cohortId}`;
      statements.push(
        d1
          .prepare(
            `INSERT INTO entrance_exams
             (id, cohort_id, title, instructions, duration_minutes, question_count, pass_threshold_pct, max_attempts, published, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 60, 1, 1, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               title = excluded.title,
               duration_minutes = excluded.duration_minutes,
               question_count = excluded.question_count,
               updated_at = excluded.updated_at`
          )
          .bind(
            examId,
            cohortId,
            String(soc.exam.title ?? `${soc.name} Entrance Test`),
            'Complete all questions within the server-enforced timer. Answers auto-submit when time expires.',
            Number(soc.exam.minutes ?? 15),
            Number(soc.exam.count ?? 30),
            ts,
            ts
          )
      );

      const questions = Array.isArray(soc.exam.questions) ? soc.exam.questions : [];
      for (const q of questions) {
        const qId = `${cohortId}:${String(q.id)}`;
        statements.push(
          d1
            .prepare(
              `INSERT INTO exam_questions (id, exam_id, prompt, choices_json, correct_index, active)
               VALUES (?, ?, ?, ?, ?, 1)
               ON CONFLICT(id) DO UPDATE SET
                 prompt = excluded.prompt,
                 choices_json = excluded.choices_json,
                 correct_index = excluded.correct_index`
            )
            .bind(qId, examId, String(q.prompt), JSON.stringify(q.choices ?? []), Number(q.correct ?? 0))
        );
      }
    }
  }

  const localArena = Array.isArray(localProgrammes.arena) ? localProgrammes.arena : [];
  const arenaRubric = [
    { id: 'concept', label: 'Original Concept & Brief Fit', weight: 30, max: 30 },
    { id: 'typography', label: 'Typography & Hierarchy', weight: 25, max: 25 },
    { id: 'craft', label: 'Visual Craft & Composition', weight: 25, max: 25 },
    { id: 'clarity', label: 'Communication & Clarity', weight: 20, max: 20 },
  ];
  const arenaAllowedTools = [
    'Figma',
    'Adobe Illustrator & Photoshop',
    'Affinity Designer / Photo',
    'Procreate / Digital Painting',
    'Blender (manual geometry)',
    'Photography & Hand Illustration',
  ];
  const arenaDeliverables = [
    'Final poster artwork (PNG, JPEG, or WebP up to 5 MB)',
    'Creative process description',
    'Tools & licensed-assets disclosure (no generative AI)',
    'Optional source or case-study reference link',
  ];
  const arenaRulesMd =
    '100% human-created, human-judged competition. Generative AI imagery, AI layouts, and automated final artwork are strictly prohibited. Disclose design software and any third-party licensed assets used.';

  const arenaStartsAt = '2026-11-01T00:00:00.000Z';
  const arenaEndsAt = '2027-03-31T18:29:59.000Z';

  for (const ch of localArena) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO arena_challenges
           (id, slug, title, description, category, rules_md, judging_criteria_json, status, starts_at, ends_at,
            briefs_json, timezone, allowed_tools_json, deliverables_json, policy_version, human_only_enforced, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'Visual Design & Brand Craft', ?, ?, ?, ?, ?, ?, 'Asia/Kolkata', ?, ?, '2026-11-arena-human-v1', 1, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             title = excluded.title,
             description = excluded.description,
             category = excluded.category,
             rules_md = excluded.rules_md,
             judging_criteria_json = excluded.judging_criteria_json,
             status = excluded.status,
             starts_at = COALESCE(arena_challenges.starts_at, excluded.starts_at),
             ends_at = COALESCE(arena_challenges.ends_at, excluded.ends_at),
             briefs_json = excluded.briefs_json,
             timezone = excluded.timezone,
             allowed_tools_json = excluded.allowed_tools_json,
             deliverables_json = excluded.deliverables_json,
             policy_version = excluded.policy_version,
             human_only_enforced = excluded.human_only_enforced,
             updated_at = excluded.updated_at`
        )
        .bind(
          ch.id,
          ch.id,
          ch.name,
          'PixelMint Creative Arena human-created visual design challenge with assigned briefs and transparent rubric judging.',
          arenaRulesMd,
          JSON.stringify(arenaRubric),
          ch.open ? 'open' : 'closed',
          ch.starts ?? arenaStartsAt,
          ch.ends ?? arenaEndsAt,
          JSON.stringify(ch.briefs ?? []),
          JSON.stringify(arenaAllowedTools),
          JSON.stringify(arenaDeliverables),
          ts,
          ts
        )
    );
  }

  await d1.batch(statements);
  return {
    coursesSeeded: localSociety.length,
    challengesSeeded: localArena.length,
    statementsExecuted: statements.length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { createNodeD1Database, applyMigrationsToD1 } = await import('../test/d1-shim.mjs');
  const dbPath = path.resolve(import.meta.dirname, '..', '.wrangler', 'local-seed-preview.sqlite');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const d1 = createNodeD1Database(dbPath);
  applyMigrationsToD1(d1, path.resolve(import.meta.dirname, '..', 'migrations'));
  const summary = await seedDatabase(d1);
  console.log('Seed completed cleanly:', JSON.stringify(summary));
  d1.close();
}
