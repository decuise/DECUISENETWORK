-- WhatsApp OTP verification table for customer mobile authentication via OpenWA (Option B)
-- Mirrors 0007_email_otps.sql; stores only hashed OTPs (never plaintext codes).
CREATE TABLE IF NOT EXISTS phone_otps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_phone_otps_user_created ON phone_otps(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_phone_otps_phone_created ON phone_otps(phone, created_at DESC);
