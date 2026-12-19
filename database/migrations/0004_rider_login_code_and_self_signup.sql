-- Add rider login code & self-signup source tracking
ALTER TABLE riders ADD COLUMN login_code TEXT;
ALTER TABLE riders ADD COLUMN login_code_hash TEXT;
ALTER TABLE riders ADD COLUMN source TEXT NOT NULL DEFAULT 'ADMIN';
CREATE INDEX IF NOT EXISTS idx_riders_source_approval ON riders(source, approval_status);
