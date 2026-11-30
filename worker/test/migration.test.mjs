import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../.test-dist/index.js';
import { resetRateLimitsForTests } from '../.test-dist/security/middleware.js';
import { migrateFromLegacySqlite } from '../scripts/migrate-from-sqlite.mjs';
import { applyMigrationsToD1, createNodeD1Database } from './d1-shim.mjs';

process.env.NODE_ENV = 'test';

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '..', 'migrations');
const BACKUP_DIR = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '.mint-helpers',
  'backups',
  '2026-11-28'
);
const SOURCE_SQLITE = path.join(BACKUP_DIR, 'community.sqlite');

test('lossless SQLite migration on isolated temp copy preserves counts, idempotency, and verified email claim', async (t) => {
  if (!fs.existsSync(SOURCE_SQLITE)) {
    t.skip('Local community.sqlite backup not present in environment');
    return;
  }

  resetRateLimitsForTests();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelmint-mig-'));
  const tempSourceDb = path.join(tempDir, 'community.sqlite');
  fs.copyFileSync(SOURCE_SQLITE, tempSourceDb);

  const artworkDir = path.join(tempDir, 'artwork');
  const sourceArtworkDir = path.join(BACKUP_DIR, 'artwork');
  if (fs.existsSync(sourceArtworkDir)) {
    fs.cpSync(sourceArtworkDir, artworkDir, { recursive: true });
  }

  const d1 = createNodeD1Database(':memory:');
  const memoryStorage = new Map();
  const storageAdapter = {
    async putObject(key, bytes, contentType) {
      memoryStorage.set(key, { bytes: new Uint8Array(bytes), contentType });
    },
  };

  try {
    applyMigrationsToD1(d1, MIGRATIONS_DIR);

    const firstRun = await migrateFromLegacySqlite({
      sourceDbPath: tempSourceDb,
      targetD1: d1,
      storage: storageAdapter,
      artworkSourceDir: artworkDir,
    });

    assert.equal(firstRun.enrollmentsMigrated, 2);
    assert.equal(firstRun.arenaRegistrationsMigrated, 2);
    assert.equal(firstRun.examsMigrated, 2);
    assert.equal(firstRun.submissionsMigrated, 1);
    assert.equal(firstRun.talentMigrated, 2);

    const userCount = (await d1.prepare('SELECT COUNT(*) AS cnt FROM users').first()).cnt;
    const enrollmentCount = (await d1.prepare('SELECT COUNT(*) AS cnt FROM enrollments').first()).cnt;
    const arenaRegCount = (await d1.prepare('SELECT COUNT(*) AS cnt FROM arena_registrations').first()).cnt;
    const examAttemptCount = (await d1.prepare('SELECT COUNT(*) AS cnt FROM exam_attempts').first()).cnt;
    const examAnswerCount = (await d1.prepare('SELECT COUNT(*) AS cnt FROM exam_answers').first()).cnt;
    const subRow = await d1.prepare('SELECT object_key, size_bytes FROM arena_submissions LIMIT 1').first();
    const talentCount = (await d1.prepare('SELECT COUNT(*) AS cnt FROM talent_applications').first()).cnt;

    const legacyCountReader = new DatabaseSync(tempSourceDb, { readOnly: true });
    const distinctSourceUsers = legacyCountReader
      .prepare('SELECT COUNT(DISTINCT LOWER(TRIM(email))) AS cnt FROM member')
      .get().cnt;
    legacyCountReader.close();

    assert.equal(userCount, distinctSourceUsers);
    assert.ok(userCount >= 2, `Expected >= 2 deduplicated users, got ${userCount}`);
    assert.equal(enrollmentCount, 2);
    assert.equal(arenaRegCount, 2);
    assert.equal(examAttemptCount, 2);
    assert.ok(examAnswerCount >= 20, `Expected preserved exam answers, got ${examAnswerCount}`);
    assert.ok(subRow && subRow.size_bytes > 0, 'Migrated submission binary size should be non-zero');
    assert.ok(memoryStorage.has(subRow.object_key), 'Submission binary must be uploaded to target storage');
    assert.equal(talentCount, 2);

    // Confirm unique stu-xxxxx@pms & arena-xxxxx@pms handles were assigned on migration
    const migEnrollHandles = (await d1.prepare('SELECT student_handle FROM enrollments').all()).results ?? [];
    const migArenaHandles = (await d1.prepare('SELECT arena_handle FROM arena_registrations').all()).results ?? [];
    assert.equal(migEnrollHandles.length, 2);
    assert.equal(migArenaHandles.length, 2);
    for (const row of migEnrollHandles) {
      assert.match(row.student_handle, /^stu-[abcdefghjkmnpqrstuvwxyz23456789]{5}@pms$/);
    }
    for (const row of migArenaHandles) {
      assert.match(row.arena_handle, /^arena-[abcdefghjkmnpqrstuvwxyz23456789]{5}@pms$/);
    }
    assert.equal(new Set(migEnrollHandles.map((r) => r.student_handle)).size, 2);
    assert.equal(new Set(migArenaHandles.map((r) => r.arena_handle)).size, 2);

    // Re-run migrator after clearing handles to verify idempotent counts + legacy NULL handle backfill
    await d1.prepare('UPDATE enrollments SET student_handle = NULL').run();
    await d1.prepare('UPDATE arena_registrations SET arena_handle = NULL').run();
    await migrateFromLegacySqlite({
      sourceDbPath: tempSourceDb,
      targetD1: d1,
      storage: storageAdapter,
      artworkSourceDir: artworkDir,
    });
    assert.equal((await d1.prepare('SELECT COUNT(*) AS cnt FROM enrollments').first()).cnt, 2);
    assert.equal((await d1.prepare('SELECT COUNT(*) AS cnt FROM arena_submissions').first()).cnt, 1);
    assert.equal((await d1.prepare('SELECT COUNT(*) AS cnt FROM talent_applications').first()).cnt, 2);
    assert.equal(
      (await d1.prepare('SELECT COUNT(*) AS cnt FROM enrollments WHERE student_handle IS NOT NULL').first()).cnt,
      2
    );
    assert.equal(
      (await d1.prepare('SELECT COUNT(*) AS cnt FROM arena_registrations WHERE arena_handle IS NOT NULL').first()).cnt,
      2
    );

    // Verify legacy learner claim flow without exposing real email literals
    const legacyReader = new DatabaseSync(tempSourceDb, { readOnly: true });
    const legacySocMember = legacyReader
      .prepare("SELECT id, email FROM member WHERE grp = 'society' LIMIT 1")
      .get();
    const expectedSocCountForEmail = legacyReader
      .prepare("SELECT COUNT(*) AS cnt FROM member WHERE grp = 'society' AND LOWER(TRIM(email)) = LOWER(TRIM(?))")
      .get(legacySocMember.email).cnt;
    legacyReader.close();

    const app = createApp({ memoryStorage });
    const env = {
      DB: d1,
      ENVIRONMENT: 'staging',
      STORAGE_PROVIDER: 'memory',
      ALLOWED_ORIGINS: 'http://localhost:3000',
      FIREBASE_PROJECT_ID: 'pixelmint-studio',
      ACCESS_KEY_PEPPER: 'unit-test-pepper-0123456789abcdef',
      SKIP_TURNSTILE_IN_TEST: 'true',
    };

    // Unverified email CANNOT claim legacy account
    const unverifiedRes = await app.request(
      'http://localhost/api/v1/society/me',
      {
        headers: {
          Authorization: `Bearer test-token:${JSON.stringify({
            uid: 'firebase-uid-claim-attempt',
            email: legacySocMember.email,
            emailVerified: false,
          })}`,
        },
      },
      env
    );
    assert.equal(unverifiedRes.status, 403);

    // Verified email CLAIMS legacy account cleanly and surfaces all migrated enrollments & exams
    const verifiedRes = await app.request(
      'http://localhost/api/v1/society/me',
      {
        headers: {
          Authorization: `Bearer test-token:${JSON.stringify({
            uid: 'firebase-uid-verified-owner',
            email: legacySocMember.email,
            emailVerified: true,
          })}`,
        },
      },
      env
    );
    assert.equal(verifiedRes.status, 200);
    const body = await verifiedRes.json();
    assert.equal(body.enrollments.length, expectedSocCountForEmail);
    assert.ok(body.enrollments.every((e) => e.status === 'Exam Completed'));
    assert.ok(body.enrollments.every((e) => /^stu-[a-z2-9]{5}@pms$/.test(e.student_handle)));
    assert.equal(body.examAttempts.length, expectedSocCountForEmail);

    // Confirm historical Arena registrations keep legacy policy marker after 0011 upgrade
    const migArenaRows = (await d1.prepare('SELECT policy_version, human_only_accepted FROM arena_registrations').all()).results ?? [];
    assert.ok(migArenaRows.every((r) => r.policy_version === '2026-11-arena-legacy-v0' && r.human_only_accepted === 0));
  } finally {
    d1.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Migration 0011 schema constraints and isolated SQLite backup/restore rehearsal', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelmint-restore-'));
  const primaryDbPath = path.join(tempDir, 'primary.sqlite');
  const backupDbPath = path.join(tempDir, 'backup-copy.sqlite');

  const d1Primary = createNodeD1Database(primaryDbPath);
  try {
    const applied = applyMigrationsToD1(d1Primary, MIGRATIONS_DIR);
    assert.equal(applied.length, 14);

    const ts = new Date().toISOString();
    await d1Primary.prepare(
      `INSERT INTO email_outbox
       (id, idempotency_key, recipient_email, recipient_type, programme, template_name, subject, html_body, text_body, reply_to, status, created_at, updated_at)
       VALUES ('out-1', 'idem-unique-1', 'student@example.com', 'student', 'society', 'receipt', 'Subject', '<p>Hi</p>', 'Hi', 'pixelmintstudiomvs@gmail.com', 'captured_local', ?, ?)`
    ).bind(ts, ts).run();

    await assert.rejects(
      () =>
        d1Primary.prepare(
          `INSERT INTO email_outbox
           (id, idempotency_key, recipient_email, recipient_type, programme, template_name, subject, html_body, text_body, reply_to, status, created_at, updated_at)
           VALUES ('out-2', 'idem-unique-1', 'student@example.com', 'student', 'society', 'receipt', 'Subject', '<p>Hi</p>', 'Hi', 'pixelmintstudiomvs@gmail.com', 'captured_local', ?, ?)`
        ).bind(ts, ts).run(),
      /UNIQUE constraint failed/i
    );

    await d1Primary.prepare(
      `INSERT INTO email_webhook_events (event_id, provider, event_type, outbox_id, payload_json, received_at)
       VALUES ('evt-1', 'resend', 'email.delivered', 'out-1', '{}', ?)`
    ).bind(ts).run();

    await assert.rejects(
      () =>
        d1Primary.prepare(
          `INSERT INTO email_webhook_events (event_id, provider, event_type, outbox_id, payload_json, received_at)
           VALUES ('evt-1', 'resend', 'email.delivered', 'out-1', '{}', ?)`
        ).bind(ts).run(),
      /UNIQUE constraint failed/i
    );
  } finally {
    d1Primary.close();
  }

  // Backup file copy -> restore into fresh D1 instance and verify counts
  fs.copyFileSync(primaryDbPath, backupDbPath);
  const d1Restored = createNodeD1Database(backupDbPath);
  try {
    const outboxCnt = (await d1Restored.prepare('SELECT COUNT(*) AS cnt FROM email_outbox').first()).cnt;
    const webhookCnt = (await d1Restored.prepare('SELECT COUNT(*) AS cnt FROM email_webhook_events').first()).cnt;
    assert.equal(outboxCnt, 1);
    assert.equal(webhookCnt, 1);
  } finally {
    d1Restored.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
