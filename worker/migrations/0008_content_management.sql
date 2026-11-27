-- Migration 0008: Website CMS Content, Inquiries & Sealed Talent Intake

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS site_pages (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  sections_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published')),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  categories_json TEXT NOT NULL DEFAULT '[]',
  description TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  live_url TEXT,
  tech_json TEXT NOT NULL DEFAULT '[]',
  media_path TEXT,
  gallery_path TEXT,
  is_concept INTEGER NOT NULL DEFAULT 0 CHECK (is_concept IN (0, 1)),
  featured_home INTEGER NOT NULL DEFAULT 0 CHECK (featured_home IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS showcase_items (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  asset_path TEXT NOT NULL,
  caption TEXT,
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  verified_client_approved INTEGER NOT NULL DEFAULT 0 CHECK (verified_client_approved IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1))
);

CREATE TABLE IF NOT EXISTS faqs (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1 CHECK (published IN (0, 1))
);

CREATE TABLE IF NOT EXISTS testimonials (
  id TEXT PRIMARY KEY,
  author_name TEXT NOT NULL,
  designation TEXT,
  organisation TEXT,
  quote TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1))
);

CREATE TABLE IF NOT EXISTS statistics (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1))
);

CREATE TABLE IF NOT EXISTS contact_inquiries (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'closed', 'archived')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS talent_applications (
  reference TEXT PRIMARY KEY,
  envelope TEXT NOT NULL,
  received TEXT NOT NULL,
  delivery TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt TEXT,
  first_attempt TEXT,
  reviewed INTEGER NOT NULL DEFAULT 0 CHECK (reviewed IN (0, 1))
);

CREATE TABLE IF NOT EXISTS talent_mail_settings (
  id TEXT PRIMARY KEY,
  envelope TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_pub_order ON projects(published, sort_order);
CREATE INDEX IF NOT EXISTS idx_showcase_pub_order ON showcase_items(published, sort_order);
CREATE INDEX IF NOT EXISTS idx_testimonials_pub ON testimonials(verified, published);
CREATE INDEX IF NOT EXISTS idx_statistics_pub ON statistics(verified, published);
CREATE INDEX IF NOT EXISTS idx_contact_inquiries_status ON contact_inquiries(status, created_at);
CREATE INDEX IF NOT EXISTS idx_talent_apps_reviewed ON talent_applications(reviewed, received);
