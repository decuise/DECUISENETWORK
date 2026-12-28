-- Firebase Cloud Messaging (FCM) device token registry for Android apps
-- Supports multiple devices per user, account switching, and duplicate-token prevention.
-- DO NOT run automatically on production without review.

CREATE TABLE IF NOT EXISTS device_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  app_type TEXT NOT NULL CHECK (app_type IN ('customer', 'restaurant', 'rider')),
  fcm_token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios', 'web')),
  device_id TEXT,
  app_version TEXT,
  permission_status TEXT NOT NULL DEFAULT 'granted' CHECK (permission_status IN ('granted', 'denied', 'prompt', 'prompt-with-rationale')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user_active
  ON device_tokens(user_id, app_type, is_active);

CREATE INDEX IF NOT EXISTS idx_device_tokens_app_active
  ON device_tokens(app_type, is_active, updated_at DESC);
