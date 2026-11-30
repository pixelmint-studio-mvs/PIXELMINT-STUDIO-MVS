-- Migration 0012: Arena Jury Citations, Superseded Certificate Lookups & Review Hardening

ALTER TABLE arena_results ADD COLUMN jury_citation TEXT;

CREATE TABLE IF NOT EXISTS superseded_certificates (
  certificate_number TEXT PRIMARY KEY,
  current_certificate_id TEXT NOT NULL REFERENCES certificates(id) ON DELETE CASCADE,
  superseded_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_superseded_certs_current ON superseded_certificates(current_certificate_id);
