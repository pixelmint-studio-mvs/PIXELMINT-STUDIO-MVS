-- Migration 0011: Transactional Email Outbox, Policy Auditability, Society V2 & Human-Created Arena V2

CREATE TABLE IF NOT EXISTS email_outbox (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  recipient_email TEXT NOT NULL,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('student', 'entrant', 'studio_admin', 'applicant', 'contact')),
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  notification_id TEXT REFERENCES student_notifications(id) ON DELETE SET NULL,
  programme TEXT NOT NULL CHECK (programme IN ('society', 'arena', 'studio')),
  template_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  reply_to TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'captured_local', 'sent', 'delivered', 'bounced', 'complained', 'failed', 'suppressed')
  ),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  provider TEXT,
  provider_message_id TEXT,
  last_error TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  sent_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_email_outbox_status ON email_outbox(status, next_retry_at, created_at);
CREATE INDEX IF NOT EXISTS idx_email_outbox_user ON email_outbox(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_outbox_provider_id ON email_outbox(provider_message_id);

CREATE TABLE IF NOT EXISTS email_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  provider_message_id TEXT,
  outbox_id TEXT REFERENCES email_outbox(id) ON DELETE SET NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  received_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_email_webhook_provider_msg ON email_webhook_events(provider_message_id);

-- Society intake, waitlist & certification audit fields
ALTER TABLE cohorts ADD COLUMN seat_limit INTEGER;
ALTER TABLE cohorts ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata';

ALTER TABLE enrollments ADD COLUMN policy_version TEXT NOT NULL DEFAULT '2026-11-society-v1';
ALTER TABLE enrollments ADD COLUMN policy_accepted_at TEXT;
ALTER TABLE enrollments ADD COLUMN admitted_at TEXT;
ALTER TABLE enrollments ADD COLUMN waitlist_state TEXT NOT NULL DEFAULT 'standard' CHECK (waitlist_state IN ('standard', 'waitlisted', 'deferred'));
ALTER TABLE enrollments ADD COLUMN last_activity_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_student_access_keys_one_active
  ON student_access_keys(enrollment_id)
  WHERE status = 'active';

ALTER TABLE certificates ADD COLUMN auto_issued INTEGER NOT NULL DEFAULT 0 CHECK (auto_issued IN (0, 1));
ALTER TABLE certificates ADD COLUMN issued_reason TEXT;

-- Human-created, human-judged PixelMint Creative Arena updates (preserving historical AI policy versions)
UPDATE roles
SET description = 'PixelMint Creative Arena challenges, submission moderation, human rubric scoring, and results publishing'
WHERE code = 'ARENA_MODERATOR';

ALTER TABLE arena_challenges ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata';
ALTER TABLE arena_challenges ADD COLUMN allowed_tools_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE arena_challenges ADD COLUMN deliverables_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE arena_challenges ADD COLUMN policy_version TEXT NOT NULL DEFAULT '2026-11-arena-human-v1';
ALTER TABLE arena_challenges ADD COLUMN human_only_enforced INTEGER NOT NULL DEFAULT 1 CHECK (human_only_enforced IN (0, 1));

ALTER TABLE arena_registrations ADD COLUMN policy_version TEXT NOT NULL DEFAULT '2026-11-arena-legacy-v0';
ALTER TABLE arena_registrations ADD COLUMN policy_accepted_at TEXT;
ALTER TABLE arena_registrations ADD COLUMN human_only_accepted INTEGER NOT NULL DEFAULT 0 CHECK (human_only_accepted IN (0, 1));

ALTER TABLE arena_submissions ADD COLUMN tools_used TEXT;
ALTER TABLE arena_submissions ADD COLUMN licensed_assets_disclosure TEXT;
ALTER TABLE arena_submissions ADD COLUMN human_created_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (human_created_confirmed IN (0, 1));
ALTER TABLE arena_submissions ADD COLUMN policy_version TEXT NOT NULL DEFAULT '2026-11-arena-legacy-v0';
ALTER TABLE arena_submissions ADD COLUMN submission_state TEXT NOT NULL DEFAULT 'submitted' CHECK (submission_state IN ('draft', 'submitted', 'locked', 'withdrawn'));
ALTER TABLE arena_submissions ADD COLUMN draft_saved_at TEXT;
ALTER TABLE arena_submissions ADD COLUMN submission_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE arena_submissions ADD COLUMN appeal_note TEXT;
ALTER TABLE arena_submissions ADD COLUMN appeal_status TEXT NOT NULL DEFAULT 'none' CHECK (appeal_status IN ('none', 'submitted', 'under_review', 'resolved'));
ALTER TABLE arena_submissions ADD COLUMN appeal_at TEXT;
ALTER TABLE arena_submissions ADD COLUMN appeal_response TEXT;
ALTER TABLE arena_submissions ADD COLUMN withdrawn_at TEXT;

ALTER TABLE arena_reviews ADD COLUMN jury_private_notes TEXT;
ALTER TABLE arena_reviews ADD COLUMN entrant_feedback TEXT;
ALTER TABLE arena_reviews ADD COLUMN rubric_breakdown_json TEXT;

-- Intake policy timestamps on inquiries and talent
ALTER TABLE contact_inquiries ADD COLUMN policy_version TEXT;
ALTER TABLE contact_inquiries ADD COLUMN policy_accepted_at TEXT;

ALTER TABLE talent_applications ADD COLUMN policy_version TEXT;
ALTER TABLE talent_applications ADD COLUMN policy_accepted_at TEXT;
