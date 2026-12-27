-- Restaurant Offer Zone: restaurant-scoped offers for whole orders or specific menu items
CREATE TABLE IF NOT EXISTS restaurant_offers (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('ORDER', 'ITEM')),
  menu_item_id TEXT REFERENCES menu_items(id) ON DELETE CASCADE,
  menu_item_name TEXT,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('PERCENT', 'FIXED')),
  discount_value INTEGER NOT NULL, -- percentage (1..100) for PERCENT, or minor units (paise) for FIXED
  min_order_minor INTEGER NOT NULL DEFAULT 0,
  max_discount_minor INTEGER,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_restaurant_offers_rest_code
  ON restaurant_offers(restaurant_id, UPPER(code));
CREATE INDEX IF NOT EXISTS idx_restaurant_offers_rest_active
  ON restaurant_offers(restaurant_id, is_active, created_at DESC);
