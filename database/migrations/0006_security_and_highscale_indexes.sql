-- High-scale indexes & unique integrity constraints
CREATE INDEX IF NOT EXISTS idx_delivery_tracking_order_time ON delivery_tracking(order_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_restaurant_users_user ON restaurant_users(user_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_item_addons_item ON order_item_addons(order_item_id);
CREATE INDEX IF NOT EXISTS idx_rider_assignments_status_exp ON rider_assignments(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_settlements_rest_period ON restaurant_settlements(restaurant_id, period_start, period_end);
CREATE UNIQUE INDEX IF NOT EXISTS idx_settlements_order_unique ON restaurant_settlements(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_rider_payouts_rider_status ON rider_payouts(rider_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_addresses_default ON user_addresses(user_id) WHERE is_default = 1;
