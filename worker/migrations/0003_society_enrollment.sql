-- Migration 0003: Society Courses, Cohorts, Enrollments, Documents & Access Keys

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  outcomes_json TEXT NOT NULL DEFAULT '[]',
  capstone_brief TEXT NOT NULL DEFAULT '',
  self_weeks INTEGER,
  live_weeks INTEGER,
  live_price_inr INTEGER,
  mode TEXT NOT NULL DEFAULT 'self-paced',
  eligibility TEXT,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS course_modules (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT,
  UNIQUE (course_id, position)
);

CREATE TABLE IF NOT EXISTS course_lessons (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  content_md TEXT NOT NULL DEFAULT '',
  resource_object_key TEXT,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1)),
  UNIQUE (module_id, position)
);

CREATE TABLE IF NOT EXISTS cohorts (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'open', 'closed', 'completed', 'archived')),
  exam_required INTEGER NOT NULL DEFAULT 1 CHECK (exam_required IN (0, 1)),
  opens_at TEXT,
  closes_at TEXT,
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  cohort_id TEXT NOT NULL REFERENCES cohorts(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (
    status IN (
      'Draft',
      'Submitted',
      'Under Review',
      'Information Required',
      'Exam Pending',
      'Exam Completed',
      'Approved',
      'Rejected',
      'Enrolled',
      'Completed',
      'Certificate Issued'
    )
  ),
  experience_note TEXT,
  declarations_json TEXT NOT NULL DEFAULT '{}',
  reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  review_notes TEXT,
  rejection_or_info_reason TEXT,
  live_payment_ref TEXT,
  live_upi_verified INTEGER NOT NULL DEFAULT 0 CHECK (live_upi_verified IN (0, 1)),
  live_meet_url TEXT,
  submitted_at TEXT,
  reviewed_at TEXT,
  enrolled_at TEXT,
  completed_at TEXT,
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, cohort_id)
);

CREATE TABLE IF NOT EXISTS application_documents (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  uploaded_at TEXT NOT NULL,
  archived_at TEXT
);

CREATE TABLE IF NOT EXISTS student_access_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  enrollment_id TEXT NOT NULL REFERENCES enrollments(id) ON DELETE RESTRICT,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  key_algorithm TEXT NOT NULL DEFAULT 'hmac-sha256' CHECK (key_algorithm IN ('hmac-sha256', 'legacy-sha256')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  issued_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  issued_at TEXT NOT NULL,
  expires_at TEXT,
  revoked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  revoked_at TEXT,
  revoke_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_courses_published ON courses(published, archived_at);
CREATE INDEX IF NOT EXISTS idx_cohorts_course ON cohorts(course_id, status);
CREATE INDEX IF NOT EXISTS idx_enrollments_user ON enrollments(user_id, status);
CREATE INDEX IF NOT EXISTS idx_enrollments_cohort ON enrollments(cohort_id, status);
CREATE INDEX IF NOT EXISTS idx_app_docs_enrollment ON application_documents(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_access_keys_enrollment ON student_access_keys(enrollment_id, status);
CREATE INDEX IF NOT EXISTS idx_access_keys_user ON student_access_keys(user_id, status);
