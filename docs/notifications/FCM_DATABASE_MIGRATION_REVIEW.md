# FCM Database Migration Review — DECuise (Cloudflare D1)

**Status:** **NOT EXECUTED** (Local review only — zero production migrations run).

## Files Reviewed
1. `database/migrations/0009_device_tokens.sql`
2. `database/migrations/0010_notification_preferences_and_outbox.sql`

## Schema & Index Verification

### `0009_device_tokens.sql`
- **Table:** `device_tokens`
- **Ownership & Isolation:** `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `app_type CHECK (app_type IN ('customer', 'restaurant', 'rider'))`.
- **Duplicate Prevention:** `fcm_token TEXT NOT NULL UNIQUE` enables atomic `ON CONFLICT(fcm_token) DO UPDATE` for idempotent registration and safe account switching (`user_id = excluded.user_id`).
- **Platform & Permission Constraints:** `platform IN ('android', 'ios', 'web')`, `permission_status IN ('granted', 'denied', 'prompt', 'prompt-with-rationale')`, `is_active IN (0, 1)`.
- **Indexes:**
  - `idx_device_tokens_user_active (user_id, app_type, is_active)` — covers FCM fan-out queries in `service.rs`.
  - `idx_device_tokens_app_active (app_type, is_active, updated_at DESC)` — covers ops/monitoring queries.
- **Authorization:** D1 uses application-level authorization (no Postgres RLS). All API handlers (`POST /devices/register`, `POST/DELETE /devices/unregister`, `GET /devices`) enforce `authenticate_request` and `user_id` scoping.

### `0010_notification_preferences_and_outbox.sql`
- **Table 1:** `notification_preferences`
  - `UNIQUE(user_id, app_type, category)` prevents duplicate category rows.
  - Index `idx_notif_prefs_user (user_id, app_type)` covers lookup in `service.rs` and `GET /notifications/preferences`.
- **Table 2:** `notification_outbox`
  - `idempotency_key TEXT NOT NULL UNIQUE` prevents duplicate notifications on retried business requests.
  - Status lifecycle: `PENDING` → `SENT` | `SKIPPED` | `FAILED` | `DEAD_LETTER`.
  - Retry control: `retry_count` + `max_retries DEFAULT 3` + `last_error` + `next_retry_at`.
  - Index `idx_notif_outbox_status_retry (status, next_retry_at, created_at)` supports future scheduled retry workers.

## Dependency Order & Pre-Application Risks
- **Prerequisite:** Core `users` table must already exist in D1 (both migrations reference `users(id) ON DELETE CASCADE`).
- **Order:** Apply `0009_device_tokens.sql` first, then `0010_notification_preferences_and_outbox.sql`.
- **Risk Assessment:** LOW — both use `CREATE TABLE IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS` with zero destructive `ALTER` or `DROP` statements.
- **Rollback Plan:** Neither table modifies existing order/payment tables. Disabling the secret (`wrangler secret delete FIREBASE_SERVICE_ACCOUNT_JSON`) stops FCM sends cleanly without dropping schema or breaking in-app notifications.
