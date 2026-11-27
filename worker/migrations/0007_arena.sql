-- Migration 0007: AI Creative Arena Challenges, Registrations, Submissions, Moderation & Results

CREATE TABLE IF NOT EXISTS arena_challenges (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  rules_md TEXT,
  judging_criteria_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'open', 'closed', 'judging', 'completed', 'archived')),
  briefs_json TEXT,
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS arena_registrations (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  challenge_id TEXT NOT NULL REFERENCES arena_challenges(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  participant_type TEXT NOT NULL,
  organisation TEXT,
  experience_note TEXT,
  assigned_brief_id TEXT,
  assigned_theme TEXT,
  assigned_prompt TEXT,
  rules_accepted INTEGER NOT NULL DEFAULT 0 CHECK (rules_accepted IN (0, 1)),
  disclosure_accepted INTEGER NOT NULL DEFAULT 0 CHECK (disclosure_accepted IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'registered',
  created_at TEXT NOT NULL,
  archived_at TEXT,
  UNIQUE (challenge_id, user_id)
);

CREATE TABLE IF NOT EXISTS arena_submissions (
  id TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL UNIQUE REFERENCES arena_registrations(id) ON DELETE RESTRICT,
  challenge_id TEXT NOT NULL REFERENCES arena_challenges(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  ai_disclosure TEXT NOT NULL,
  reference_url TEXT,
  object_key TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  originality_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (originality_confirmed IN (0, 1)),
  gallery_permission INTEGER NOT NULL DEFAULT 0 CHECK (gallery_permission IN (0, 1)),
  display_credit TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'changes_requested', 'rejected')),
  public_gallery_slug TEXT UNIQUE,
  public_object_key TEXT,
  submitted_at TEXT NOT NULL,
  moderated_at TEXT,
  moderated_by TEXT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS arena_reviews (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL REFERENCES arena_submissions(id) ON DELETE RESTRICT,
  reviewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'request_changes', 'reject')),
  notes TEXT,
  scores_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS arena_results (
  id TEXT PRIMARY KEY,
  challenge_id TEXT NOT NULL REFERENCES arena_challenges(id) ON DELETE RESTRICT,
  submission_id TEXT NOT NULL UNIQUE REFERENCES arena_submissions(id) ON DELETE RESTRICT,
  placement_label TEXT NOT NULL,
  award_category TEXT,
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  approved_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  published_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_arena_challenges_status ON arena_challenges(status);
CREATE INDEX IF NOT EXISTS idx_arena_regs_user ON arena_registrations(user_id, challenge_id);
CREATE INDEX IF NOT EXISTS idx_arena_subs_mod ON arena_submissions(moderation_status, gallery_permission, challenge_id);
CREATE INDEX IF NOT EXISTS idx_arena_results_pub ON arena_results(challenge_id, published);
