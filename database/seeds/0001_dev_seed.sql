-- =============================================================================
-- DECuise Production Bootstrap Seed (System Config & Super Admin Only)
-- =============================================================================

INSERT OR IGNORE INTO platform_settings (key, value_json) VALUES
  ('config', '{"currency":"USD","default_commission_bps":1500,"default_delivery_fee_minor":299,"platform_fee_minor":99,"tax_bps":825,"min_order_minor":1000,"assignment_timeout_seconds":90,"cancellation_window_seconds":180}');

INSERT OR IGNORE INTO admin_roles (id, code, name, description) VALUES
  ('role_super', 'SUPER_ADMIN', 'Super Admin', 'Full platform control including admin permissions'),
  ('role_ops', 'OPERATIONS_ADMIN', 'Operations Admin', 'Manage live orders, riders, and restaurants'),
  ('role_rest', 'RESTAURANT_MANAGER', 'Restaurant Manager', 'Onboard, approve, and manage restaurants'),
  ('role_rider', 'RIDER_MANAGER', 'Rider Manager', 'Onboard, verify, and manage riders'),
  ('role_fin', 'FINANCE_ADMIN', 'Finance Admin', 'Manage settlements, payouts, refunds, and fees'),
  ('role_sup', 'SUPPORT_ADMIN', 'Customer Support Admin', 'Handle support tickets and complaints');

INSERT OR IGNORE INTO role_permissions (id, role_id, permission) VALUES
  ('perm_1', 'role_super', '*'),
  ('perm_2', 'role_ops', 'orders:manage'),
  ('perm_3', 'role_ops', 'riders:assign'),
  ('perm_4', 'role_rest', 'restaurants:manage'),
  ('perm_5', 'role_rider', 'riders:manage'),
  ('perm_6', 'role_fin', 'finance:manage'),
  ('perm_7', 'role_sup', 'support:manage');

INSERT OR IGNORE INTO users (id, firebase_uid, email, full_name, role, status, email_verified) VALUES
  ('usr_admin_prod', 'Jo51KlPTrQQdKpqNM5hrXmtG5aH3', 'decuise.org@gmail.com', 'DECuise Admin', 'SUPER_ADMIN', 'ACTIVE', 1);
