-- =============================================================================
-- Migration: 0002_restaurant_login_code_and_tiers.sql
-- Adds commission_tier, agreement_status on restaurants and login_code_hash on restaurant_users
-- =============================================================================

ALTER TABLE restaurants ADD COLUMN commission_tier TEXT NOT NULL DEFAULT 'COMMISSION_TIER' CHECK (commission_tier IN ('ZERO_TIER', 'COMMISSION_TIER'));
ALTER TABLE restaurants ADD COLUMN agreement_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (agreement_status IN ('APPROVED', 'NOT_APPROVED'));
ALTER TABLE restaurant_users ADD COLUMN login_code_hash TEXT;
