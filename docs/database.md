# DECuise Database Schema & Relationships

Database engine: **Cloudflare D1 (SQLite)** with `PRAGMA foreign_keys = ON`.
Migration file: `database/migrations/0001_initial_schema.sql`
Dev seed file: `database/seeds/0001_dev_seed.sql`

## Table Groups
- **Identity & Access**: `users`, `user_profiles`, `user_addresses`, `admin_roles`, `role_permissions`, `user_role_assignments`
- **Restaurants**: `restaurants`, `restaurant_users`, `restaurant_documents`, `restaurant_operating_hours`, `restaurant_commissions`
- **Menu**: `food_categories`, `menu_items`, `menu_item_variants`, `menu_addons`
- **Riders & Zones**: `delivery_zones`, `riders`, `rider_vehicles`, `rider_documents`
- **Orders & Delivery**: `orders`, `order_items`, `order_item_addons`, `order_status_history`, `rider_assignments`, `delivery_tracking`
- **Payments & Financials**: `payments`, `refunds`, `restaurant_settlements`, `rider_earnings`, `rider_payouts`
- **Additional**: `coupons`, `coupon_redemptions`, `notifications`, `support_tickets`, `reviews`, `favourites`, `platform_settings`, `audit_logs`

## Key Integrity Mechanisms
- **Concurrent Rider Claim Prevention**: Partial unique index `idx_one_active_assignment_per_order ON rider_assignments(order_id) WHERE status IN ('OFFERED', 'ACCEPTED')` ensures only one rider can hold an active assignment per order.
- **Order & Payment Idempotency**: `orders.idempotency_key` and `payments.idempotency_key` have `UNIQUE` constraints.
- **Minor Currency Units**: All monetary columns end in `_minor` (`INTEGER`) to avoid floating-point rounding drift.
