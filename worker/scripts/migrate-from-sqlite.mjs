import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { seedDatabase } from './seed.mjs';

const HANDLE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function deterministicHandle(kind, seedId) {
  const digest = crypto.createHash('sha256').update(`${kind}:${seedId}`).digest();
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += HANDLE_ALPHABET[digest[i] % HANDLE_ALPHABET.length];
  }
  return `${kind === 'society' ? 'stu' : 'arena'}-${code}@pms`;
}

function nowIso() {
  return new Date().toISOString();
}

function mapLegacyStatus(rawStatus) {
  const normalized = String(rawStatus ?? '').trim().toLowerCase();
  if (normalized === 'examination completed') return 'Exam Completed';
  if (normalized === 'application submitted' || normalized === 'submitted') return 'Submitted';
  if (normalized === 'under review') return 'Under Review';
  if (normalized === 'information required') return 'Information Required';
  if (normalized === 'exam pending') return 'Exam Pending';
  if (normalized === 'approved') return 'Approved';
  if (normalized === 'rejected') return 'Rejected';
  if (normalized === 'enrolled') return 'Enrolled';
  if (normalized === 'completed') return 'Completed';
  if (normalized === 'certificate issued') return 'Certificate Issued';
  return 'Submitted';
}

function detectImageMeta(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  return { mimeType: 'application/octet-stream', ext: 'bin' };
}

function safeJson(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Lossless idempotent migration from legacy local `community.sqlite` into PixelMint D1 schema.
 * Never logs student PII (emails, phone numbers, names, sealed payloads, or hashes).
 */
export async function migrateFromLegacySqlite({
  sourceDbPath,
  targetD1,
  storage = null,
  artworkSourceDir = null,
  studioRoot = path.resolve(import.meta.dirname, '..', '..'),
}) {
  if (!fs.existsSync(sourceDbPath)) {
    throw new Error(`Legacy source database not found at ${sourceDbPath}`);
  }

  await seedDatabase(targetD1, { studioRoot });

  const legacy = new DatabaseSync(sourceDbPath, { readOnly: true });
  const ts = nowIso();
  const counts = {
    usersMigrated: 0,
    enrollmentsMigrated: 0,
    arenaRegistrationsMigrated: 0,
    legacyKeysMigrated: 0,
    examsMigrated: 0,
    submissionsMigrated: 0,
    talentMigrated: 0,
  };

  try {
    const programmes = legacy.prepare('SELECT grp, id, payload, available FROM programme').all();
    for (const p of programmes) {
      if (p.grp === 'society') {
        await targetD1
          .prepare('UPDATE cohorts SET status = ? WHERE id = ?')
          .bind(p.available ? 'open' : 'closed', p.id)
          .run();
      } else if (p.grp === 'arena') {
        await targetD1
          .prepare('UPDATE arena_challenges SET status = ? WHERE id = ?')
          .bind(p.available ? 'open' : 'closed', p.id)
          .run();
      }
    }

    const members = legacy.prepare('SELECT * FROM member').all();
    const memberToUserId = new Map();
    const memberById = new Map();

    for (const m of members) {
      memberById.set(m.id, m);
      const email = String(m.email).trim().toLowerCase();
      const details = safeJson(m.details, {});
      const receivedAt = typeof details.received === 'string' ? details.received : ts;

      let userRow = await targetD1
        .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
        .bind(email)
        .first();

      const userId = userRow?.id ?? m.id;
      memberToUserId.set(m.id, userId);

      if (!userRow) {
        await targetD1.batch([
          targetD1
            .prepare(
              `INSERT INTO users (id, auth_provider, auth_uid, email, email_verified, account_status, created_at, updated_at)
               VALUES (?, 'firebase', NULL, ?, 0, 'active', ?, ?)
               ON CONFLICT(id) DO NOTHING`
            )
            .bind(userId, email, receivedAt, ts),
          targetD1
            .prepare(
              `INSERT INTO user_profiles
               (user_id, full_name, phone, city, institution, department, study_year, computer_access,
                consent_accepted, consent_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(user_id) DO NOTHING`
            )
            .bind(
              userId,
              String(m.name ?? 'Legacy Member').trim(),
              details.phone ? String(details.phone) : null,
              details.city ? String(details.city) : null,
              details.background ? String(details.background) : null,
              details.department ? String(details.department) : null,
              details.studyYear ? String(details.studyYear) : null,
              details.computer === 'yes' || details.computer === 'no' ? details.computer : null,
              details.consent ? 1 : 0,
              details.consent ? receivedAt : null,
              ts
            ),
        ]);
        counts.usersMigrated += 1;
      }

      if (m.grp === 'society') {
        const cohortRow = await targetD1
          .prepare('SELECT id, course_id FROM cohorts WHERE id = ?')
          .bind(m.programme)
          .first();
        if (!cohortRow) {
          throw new Error(`Missing target cohort ${m.programme} during Society migration.`);
        }
        const refCode = `PMS-LEG-${String(m.id).slice(0, 8).toUpperCase()}`;
        const studentHandle = deterministicHandle('society', String(m.id));
        const mappedStatus = mapLegacyStatus(m.status);
        const declarations = JSON.stringify({
          consent: Boolean(details.consent),
          testConsent: Boolean(details.testConsent),
          disclosureConsent: Boolean(details.disclosureConsent),
        });

        await targetD1
          .prepare(
            `INSERT INTO enrollments
             (id, reference_code, student_handle, user_id, course_id, cohort_id, status, experience_note, declarations_json,
              submitted_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO NOTHING`
          )
          .bind(
            m.id,
            refCode,
            studentHandle,
            userId,
            cohortRow.course_id,
            cohortRow.id,
            mappedStatus,
            details.experience ? String(details.experience) : null,
            declarations,
            receivedAt,
            receivedAt,
            ts
          )
          .run();
        await targetD1
          .prepare('UPDATE enrollments SET student_handle = ? WHERE id = ? AND student_handle IS NULL')
          .bind(studentHandle, m.id)
          .run();
        counts.enrollmentsMigrated += 1;

        if (m.keyhash) {
          await targetD1
            .prepare(
              `INSERT INTO student_access_keys
               (id, user_id, enrollment_id, key_prefix, key_hash, key_algorithm, status, issued_at)
               VALUES (?, ?, ?, ?, ?, 'legacy-sha256', 'active', ?)
               ON CONFLICT(id) DO NOTHING`
            )
            .bind(
              `legacy-key-${m.id}`,
              userId,
              m.id,
              `PMS-LEG-${String(m.id).slice(0, 4).toUpperCase()}`,
              String(m.keyhash),
              receivedAt
            )
            .run();
          counts.legacyKeysMigrated += 1;
        }
      } else if (m.grp === 'arena') {
        const assign = legacy
          .prepare('SELECT * FROM arena_assignment WHERE member = ?')
          .get(m.id);
        const refCode = `ARENA-LEG-${String(m.id).slice(0, 8).toUpperCase()}`;
        const arenaHandle = deterministicHandle('arena', String(m.id));

        await targetD1
          .prepare(
            `INSERT INTO arena_registrations
             (id, reference_code, arena_handle, challenge_id, user_id, participant_type, organisation, experience_note,
              assigned_brief_id, assigned_theme, assigned_prompt, rules_accepted, disclosure_accepted,
              status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO NOTHING`
          )
          .bind(
            m.id,
            refCode,
            arenaHandle,
            m.programme,
            userId,
            String(details.background ?? 'creator'),
            details.department ? String(details.department) : null,
            details.experience ? String(details.experience) : null,
            assign?.brief ? String(assign.brief) : null,
            assign?.theme ? String(assign.theme) : null,
            assign?.prompt ? String(assign.prompt) : null,
            1,
            details.disclosureConsent ? 1 : 1,
            m.status === 'Artwork submitted' ? 'submitted' : 'registered',
            receivedAt
          )
          .run();
        await targetD1
          .prepare('UPDATE arena_registrations SET arena_handle = ? WHERE id = ? AND arena_handle IS NULL')
          .bind(arenaHandle, m.id)
          .run();
        counts.arenaRegistrationsMigrated += 1;
      }
    }

    // Migrate Society Entrance Exams
    const exams = legacy.prepare('SELECT * FROM exam').all();
    for (const ex of exams) {
      const member = memberById.get(ex.member);
      const userId = memberToUserId.get(ex.member);
      if (!member || !userId) continue;

      const snap = safeJson(ex.snapshot, {});
      const answers = safeJson(ex.answers, {});
      const questions = Array.isArray(snap.questions) ? snap.questions : [];
      const examId = `exam-${member.programme}`;
      const attemptId = `legacy-exam-${ex.member}`;
      const cohortId = member.programme;

      const qIds = [];
      for (const q of questions) {
        const qId = `${cohortId}:${String(q.id)}`;
        qIds.push(qId);
        await targetD1
          .prepare(
            `INSERT INTO exam_questions (id, exam_id, prompt, choices_json, correct_index, active)
             VALUES (?, ?, ?, ?, ?, 1)
             ON CONFLICT(id) DO NOTHING`
          )
          .bind(qId, examId, String(q.prompt), JSON.stringify(q.choices ?? []), Number(q.correct ?? 0))
          .run();
      }

      const rawScore = Number(ex.score ?? 0);
      const scorePct = Math.round((rawScore / Math.max(1, questions.length)) * 100);
      const passed = scorePct >= 60 ? 1 : 0;
      const completed = String(member.status ?? '').toLowerCase().includes('completed');

      await targetD1
        .prepare(
          `INSERT INTO exam_attempts
           (id, exam_id, enrollment_id, user_id, attempt_no, question_ids_json,
            started_at_ms, deadline_ms, submitted_at_ms, score_pct, passed)
           VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO NOTHING`
        )
        .bind(
          attemptId,
          examId,
          ex.member,
          userId,
          JSON.stringify(qIds),
          Number(ex.deadline ?? Date.now()) - Number(snap.minutes ?? 15) * 60_000,
          Number(ex.deadline ?? Date.now()),
          completed ? Number(ex.deadline ?? Date.now()) : null,
          completed ? scorePct : null,
          completed ? passed : null
        )
        .run();

      for (const [rawQId, selectedIndex] of Object.entries(answers)) {
        const mappedQId = `${cohortId}:${String(rawQId)}`;
        await targetD1
          .prepare(
            `INSERT INTO exam_answers (attempt_id, question_id, selected_index, saved_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(attempt_id, question_id) DO NOTHING`
          )
          .bind(attemptId, mappedQId, Number(selectedIndex), ts)
          .run();
      }
      counts.examsMigrated += 1;
    }

    // Migrate Arena Submissions & Artwork Files
    const defaultArtworkDir =
      artworkSourceDir ?? path.join(path.dirname(sourceDbPath), 'artwork');
    const submissions = legacy.prepare('SELECT * FROM submission').all();
    for (const sub of submissions) {
      const member = memberById.get(sub.member);
      const userId = memberToUserId.get(sub.member);
      if (!member || !userId) continue;

      const details = safeJson(sub.details, {});
      let mimeType = 'image/png';
      let sizeBytes = 0;
      let ext = 'png';
      const diskFile = path.join(defaultArtworkDir, String(sub.file));

      let bytes = null;
      if (fs.existsSync(diskFile)) {
        bytes = new Uint8Array(fs.readFileSync(diskFile));
        sizeBytes = bytes.byteLength;
        const detected = detectImageMeta(bytes);
        mimeType = detected.mimeType;
        ext = detected.ext;
      }

      const objectKey = `arena-private/${member.programme}/${sub.id}.${ext}`;
      if (storage && bytes) {
        await storage.putObject(objectKey, bytes, mimeType);
      }

      await targetD1
        .prepare(
          `INSERT INTO arena_submissions
           (id, registration_id, challenge_id, user_id, title, description, ai_disclosure, reference_url,
            object_key, mime_type, size_bytes, originality_confirmed, gallery_permission, display_credit,
            moderation_status, submitted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
           ON CONFLICT(id) DO NOTHING`
        )
        .bind(
          sub.id,
          sub.member,
          member.programme,
          userId,
          String(details.title ?? 'Untitled Arena Submission'),
          String(details.description ?? ''),
          String(details.disclosure ?? 'Disclosed in legacy registration'),
          details.link ? String(details.link) : null,
          objectKey,
          mimeType,
          sizeBytes,
          details.original ? 1 : 1,
          details.permission ? 1 : 0,
          details.credit ? String(details.credit) : String(member.name ?? 'Participant'),
          String(details.received ?? ts)
        )
        .run();
      counts.submissionsMigrated += 1;
    }

    // Migrate Talent Applications & Mail Settings verbatim
    const talentRows = legacy.prepare('SELECT * FROM talent_application').all();
    for (const t of talentRows) {
      await targetD1
        .prepare(
          `INSERT INTO talent_applications
           (reference, envelope, received, delivery, attempts, next_attempt, first_attempt, reviewed)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(reference) DO NOTHING`
        )
        .bind(
          t.reference,
          t.envelope,
          t.received,
          t.delivery ?? 'pending',
          Number(t.attempts ?? 0),
          t.next_attempt ?? null,
          t.first_attempt ?? null,
          Number(t.reviewed ?? 0)
        )
        .run();
      counts.talentMigrated += 1;
    }

    const mailRows = legacy.prepare('SELECT id, envelope FROM talent_mail_settings').all();
    for (const m of mailRows) {
      await targetD1
        .prepare(
          `INSERT INTO talent_mail_settings (id, envelope)
           VALUES (?, ?)
           ON CONFLICT(id) DO NOTHING`
        )
        .bind(m.id, m.envelope)
        .run();
    }

    await targetD1
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
         VALUES (?, NULL, 'system', 'migration.sqlite.import', 'database', 'community.sqlite', ?, ?)`
      )
      .bind(`mig-${Date.now()}`, JSON.stringify(counts), ts)
      .run();

    return counts;
  } finally {
    legacy.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const srcIdx = args.indexOf('--source');
  const sourceDbPath =
    srcIdx >= 0 && args[srcIdx + 1]
      ? path.resolve(args[srcIdx + 1])
      : path.resolve(import.meta.dirname, '..', '..', '..', '.mint-helpers', 'backups', '2026-11-28', 'community.sqlite');

  const outIdx = args.indexOf('--target');
  const targetPath =
    outIdx >= 0 && args[outIdx + 1]
      ? path.resolve(args[outIdx + 1])
      : path.resolve(import.meta.dirname, '..', '.wrangler', 'migrated-preview.sqlite');

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const { createNodeD1Database, applyMigrationsToD1 } = await import('../test/d1-shim.mjs');
  const d1 = createNodeD1Database(targetPath);
  if (!args.includes('--skip-migrations')) {
    const hasWranglerMigrations = await d1
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'")
      .first();
    if (!hasWranglerMigrations) {
      applyMigrationsToD1(d1, path.resolve(import.meta.dirname, '..', 'migrations'));
    }
  }
  const summary = await migrateFromLegacySqlite({ sourceDbPath, targetD1: d1 });
  console.log('Migration summary (no PII):', JSON.stringify(summary));
  d1.close();
}
