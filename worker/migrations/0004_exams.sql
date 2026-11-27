-- Migration 0004: Server-Authoritative Entrance Exam Engine

CREATE TABLE IF NOT EXISTS entrance_exams (
  id TEXT PRIMARY KEY,
  cohort_id TEXT REFERENCES cohorts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 15,
  question_count INTEGER NOT NULL DEFAULT 30,
  pass_threshold_pct INTEGER NOT NULL DEFAULT 60,
  max_attempts INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_questions (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES entrance_exams(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  choices_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE IF NOT EXISTS exam_attempts (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES entrance_exams(id) ON DELETE RESTRICT,
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  attempt_no INTEGER NOT NULL DEFAULT 1,
  question_ids_json TEXT NOT NULL,
  started_at_ms INTEGER NOT NULL,
  deadline_ms INTEGER,
  submitted_at_ms INTEGER,
  score_pct INTEGER,
  passed INTEGER CHECK (passed IS NULL OR passed IN (0, 1)),
  override_notes TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (enrollment_id, exam_id, attempt_no)
);

CREATE TABLE IF NOT EXISTS exam_answers (
  attempt_id TEXT NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES exam_questions(id) ON DELETE RESTRICT,
  selected_index INTEGER NOT NULL,
  saved_at TEXT NOT NULL,
  PRIMARY KEY (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_entrance_exams_cohort ON entrance_exams(cohort_id, published);
CREATE INDEX IF NOT EXISTS idx_exam_questions_exam ON exam_questions(exam_id, active);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_enrollment ON exam_attempts(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_user ON exam_attempts(user_id);
