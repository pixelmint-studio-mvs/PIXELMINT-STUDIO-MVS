-- Migration 0002: RBAC Roles & Admin Accounts

CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL
);

INSERT OR IGNORE INTO roles (code, name, description) VALUES
  ('SUPER_ADMIN', 'Super Administrator', 'Full operational, administrative invite, RBAC, and audit access'),
  ('ADMIN', 'Studio Administrator', 'Full Society, Arena, CMS, and audit review access without RBAC changes'),
  ('SOCIETY_REVIEWER', 'Society Reviewer', 'Application review, exam inspection/override, access keys, certificates, and read-only exports'),
  ('COURSE_MANAGER', 'Course Manager', 'Society courses, modules, lessons, cohorts, and entrance exam authoring'),
  ('ARENA_MODERATOR', 'Arena Moderator', 'AI Creative Arena challenges, submission moderation, and results publishing'),
  ('CONTENT_EDITOR', 'Website Content Editor', 'Public Website CMS sections, showcase, projects, team, FAQs, and settings');

CREATE TABLE IF NOT EXISTS admin_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'suspended', 'revoked')),
  invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  mfa_enforced INTEGER NOT NULL DEFAULT 1 CHECK (mfa_enforced IN (0, 1)),
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  granted_at TEXT NOT NULL,
  PRIMARY KEY (user_id, role_code)
);

CREATE INDEX IF NOT EXISTS idx_admin_accounts_status ON admin_accounts(status);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role_code);
