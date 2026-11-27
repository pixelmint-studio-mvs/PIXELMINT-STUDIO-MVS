-- Migration 0006: Certificate Registry, QR Verification & Revocation

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  certificate_number TEXT NOT NULL UNIQUE,
  verification_token_hash TEXT NOT NULL UNIQUE,
  enrollment_id TEXT NOT NULL UNIQUE REFERENCES enrollments(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  course_id TEXT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  holder_name TEXT NOT NULL,
  course_title TEXT NOT NULL,
  issuer_name TEXT NOT NULL DEFAULT 'PixelMint Society',
  status TEXT NOT NULL DEFAULT 'Valid' CHECK (status IN ('Valid', 'Revoked', 'Superseded')),
  pdf_object_key TEXT,
  issued_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  issued_at TEXT NOT NULL,
  revoked_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  revoked_at TEXT,
  revoke_reason TEXT,
  reissue_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_certificates_number ON certificates(certificate_number);
CREATE INDEX IF NOT EXISTS idx_certificates_user ON certificates(user_id, status);
