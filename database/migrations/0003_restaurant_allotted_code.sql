-- =============================================================================
-- Migration: 0003_restaurant_allotted_code.sql
-- Stores the admin-allotted restaurant login code so Super Admin can view & reset it
-- =============================================================================

ALTER TABLE restaurant_users ADD COLUMN login_code TEXT;
