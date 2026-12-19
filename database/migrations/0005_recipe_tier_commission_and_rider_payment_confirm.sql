-- 3-level recipe-volume commission selection & rider payment confirmation
ALTER TABLE restaurants ADD COLUMN dynamic_commission_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN rider_payment_confirmed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN rider_payment_confirmed_at TEXT;
ALTER TABLE restaurant_settlements ADD COLUMN order_id TEXT;
ALTER TABLE restaurant_settlements ADD COLUMN payment_method TEXT;
ALTER TABLE restaurant_settlements ADD COLUMN commission_tier TEXT;
