CREATE TABLE anniversary_cards (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  card_number TEXT NOT NULL UNIQUE,
  activated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  redeemed_at TEXT,
  redeemed_service TEXT CHECK (redeemed_service IN ('website','app')),
  project_reference TEXT,
  redeemed_by TEXT REFERENCES users(id)
);
CREATE UNIQUE INDEX anniversary_project_once ON anniversary_cards(project_reference) WHERE project_reference IS NOT NULL;

CREATE TABLE website_images (
  source TEXT PRIMARY KEY, asset_id TEXT UNIQUE NOT NULL, mime TEXT NOT NULL,
  alt TEXT NOT NULL, updated_by TEXT NOT NULL REFERENCES users(id), updated_at TEXT NOT NULL
);
