-- Migration 0001: Identity Users & Profiles
-- Engine: Cloudflare D1 (SQLite with PRAGMA foreign_keys = ON)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  auth_provider TEXT NOT NULL DEFAULT 'firebase',
  auth_uid TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0, 1)),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  archived_at TEXT
);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  institution TEXT,
  department TEXT,
  study_year TEXT,
  computer_access TEXT CHECK (computer_access IS NULL OR computer_access IN ('yes', 'no')),
  github_url TEXT,
  linkedin_url TEXT,
  portfolio_url TEXT,
  instagram_url TEXT,
  consent_accepted INTEGER NOT NULL DEFAULT 0 CHECK (consent_accepted IN (0, 1)),
  consent_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_auth_uid ON users(auth_uid);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(account_status);
