-- Rider KYC documents & manual verification data saved in D1.
-- Images are stored in Supabase Storage; only HTTPS CDN URLs are persisted here.
CREATE TABLE IF NOT EXISTS rider_kyc_documents (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL UNIQUE REFERENCES riders(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name_gov_id TEXT NOT NULL,
  email TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 1 CHECK (email_verified IN (0, 1)),
  phone TEXT NOT NULL,
  rc_number TEXT,
  rc_image_url TEXT,
  dl_number TEXT,
  dl_image_url TEXT,
  pan_number TEXT,
  pan_image_url TEXT,
  aadhaar_number TEXT,
  aadhaar_image_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_rider_kyc_status ON rider_kyc_documents(verification_status);
