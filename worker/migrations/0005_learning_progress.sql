-- Migration 0005: Learning Progress, Assessments & Notifications

CREATE TABLE IF NOT EXISTS learning_progress (
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  lesson_id TEXT NOT NULL REFERENCES course_lessons(id) ON DELETE RESTRICT,
  completed INTEGER NOT NULL DEFAULT 1 CHECK (completed IN (0, 1)),
  completed_at TEXT NOT NULL,
  PRIMARY KEY (enrollment_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS assessments (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('assignment', 'capstone')),
  brief TEXT NOT NULL,
  required INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0, 1))
);

CREATE TABLE IF NOT EXISTS assessment_submissions (
  id TEXT PRIMARY KEY,
  assessment_id TEXT NOT NULL REFERENCES assessments(id) ON DELETE RESTRICT,
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  project_url TEXT,
  notes TEXT NOT NULL DEFAULT '',
  object_key TEXT,
  review_status TEXT NOT NULL DEFAULT 'submitted' CHECK (review_status IN ('submitted', 'approved', 'changes_requested')),
  feedback TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TEXT NOT NULL,
  reviewed_at TEXT,
  UNIQUE (enrollment_id, assessment_id)
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('society', 'arena', 'global')),
  cohort_id TEXT REFERENCES cohorts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_path TEXT,
  read_at TEXT,
  email_status TEXT NOT NULL DEFAULT 'in_app_only' CHECK (email_status IN ('in_app_only', 'sent', 'deferred', 'failed')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_assessments_course ON assessments(course_id);
CREATE INDEX IF NOT EXISTS idx_assessment_subs_enrollment ON assessment_submissions(enrollment_id, review_status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON student_notifications(user_id, read_at, created_at);
