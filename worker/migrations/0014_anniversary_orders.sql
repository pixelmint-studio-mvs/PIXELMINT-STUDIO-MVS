-- Keep the original card register for historical records. Only studio-confirmed orders
-- in the new register qualify for the 2026 anniversary campaign.
CREATE TABLE anniversary_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
  customer_name TEXT NOT NULL,
  service TEXT NOT NULL CHECK(service IN ('website','web-app','mobile-app','major-digital')),
  brief TEXT NOT NULL,
  placed_at TEXT NOT NULL,
  confirmed_at TEXT,
  confirmed_by TEXT REFERENCES users(id),
  project_reference TEXT COLLATE NOCASE UNIQUE,
  card_number TEXT UNIQUE,
  revoked_at TEXT,
  revoked_by TEXT REFERENCES users(id),
  redeemed_at TEXT,
  redeemed_by TEXT REFERENCES users(id),
  CHECK ((confirmed_at IS NULL AND card_number IS NULL AND project_reference IS NULL AND confirmed_by IS NULL)
    OR (confirmed_at IS NOT NULL AND card_number IS NOT NULL AND project_reference IS NOT NULL AND confirmed_by IS NOT NULL)),
  CHECK ((revoked_at IS NULL AND redeemed_at IS NULL) OR confirmed_at IS NOT NULL)
);
CREATE INDEX anniversary_order_queue ON anniversary_orders(placed_at DESC);
