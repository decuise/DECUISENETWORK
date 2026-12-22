// =============================================================================
// DECuise Shared TypeScript Types
// Canonical contract shared across Customer, Restaurant, Rider, Admin & Rust API
// Monetary values are ALWAYS integer minor currency units (e.g., cents/paise).
// =============================================================================

export type UserRole =
  | 'CUSTOMER'
  | 'RESTAURANT_OWNER'
  | 'RESTAURANT_STAFF'
  | 'RIDER'
  | 'SUPER_ADMIN'
  | 'OPERATIONS_ADMIN'
  | 'RESTAURANT_MANAGER'
  | 'RIDER_MANAGER'
  | 'FINANCE_ADMIN'
  | 'SUPPORT_ADMIN';

export type AccountStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'RIDER_ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'PENDING'
  | 'PAID'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type PaymentMethod = 'CASH_ON_DELIVERY' | 'ONLINE_CARD' | 'ONLINE_WALLET';

export type RiderAvailability = 'OFFLINE' | 'ONLINE' | 'ON_DELIVERY';

export type AssignmentStatus =
  | 'OFFERED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'COMPLETED';

export type SettlementStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type PayoutStatus = 'PENDING' | 'APPROVED' | 'PROCESSING' | 'COMPLETED' | 'REJECTED';

export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface ApiMeta {
  page?: number;
  limit?: number;
  total?: number;
  total_pages?: number;
  request_id?: string;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
  meta?: ApiMeta;
}

export interface User {
  id: string;
  firebase_uid: string;
  email: string;
  phone?: string | null;
  full_name: string;
  role: UserRole;
  status: AccountStatus;
  email_verified: boolean;
  avatar_url?: string | null;
  restaurant_id?: string | null;
  rider_id?: string | null;
  admin_permissions?: string[];
  created_at: string;
  updated_at: string;
}

export interface UserAddress {
  id: string;
  user_id: string;
  label: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  delivery_instructions?: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  cuisine_types: string[];
  logo_url?: string | null;
  cover_url?: string | null;
  phone: string;
  email: string;
  address_line1: string;
  city: string;
  state: string;
  postal_code: string;
  latitude?: number | null;
  longitude?: number | null;
  is_open: boolean;
  is_delivery_enabled: boolean;
  temporary_closed_reason?: string | null;
  status: AccountStatus;
  approval_status: 'PENDING' | 'APPROVED' | 'REJECTED';
  agreement_status?: 'APPROVED' | 'NOT_APPROVED';
  commission_tier?: 'ZERO_TIER' | 'COMMISSION_TIER';
  partner_name?: string | null;
  partner_email?: string | null;
  allotted_login_code?: string | null;
  rating_avg: number;
  rating_count: number;
  min_order_minor: number;
  packaging_fee_minor: number;
  estimated_prep_minutes: number;
  commission_bps: number; // basis points, e.g. 1500 = 15.00%
  created_at: string;
  updated_at: string;
}

export interface RestaurantOperatingHour {
  id: string;
  restaurant_id: string;
  day_of_week: number; // 0 = Sunday .. 6 = Saturday
  open_time: string; // HH:MM
  close_time: string; // HH:MM
  is_closed: boolean;
}

export interface FoodCategory {
  id: string;
  restaurant_id?: string | null; // null = global platform category
  name: string;
  description?: string | null;
  image_url?: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface MenuItemVariant {
  id: string;
  menu_item_id: string;
  name: string;
  price_delta_minor: number;
  is_default: boolean;
  is_available: boolean;
}

export interface MenuAddon {
  id: string;
  menu_item_id: string;
  name: string;
  price_minor: number;
  is_available: boolean;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description?: string | null;
  price_minor: number;
  image_url?: string | null;
  is_veg: boolean;
  is_available: boolean;
  prep_time_minutes: number;
  calories?: number | null;
  variants: MenuItemVariant[];
  addons: MenuAddon[];
  created_at: string;
  updated_at: string;
}

export interface CartItemInput {
  menu_item_id: string;
  variant_id?: string | null;
  addon_ids: string[];
  quantity: number;
  instructions?: string | null;
}

export interface CartCalculationRequest {
  restaurant_id: string;
  items: CartItemInput[];
  coupon_code?: string | null;
  delivery_address_id?: string | null;
}

export interface CalculatedCartItem {
  menu_item_id: string;
  name: string;
  variant_id?: string | null;
  variant_name?: string | null;
  addons: { id: string; name: string; price_minor: number }[];
  quantity: number;
  unit_price_minor: number;
  line_total_minor: number;
  instructions?: string | null;
}

export interface CartCalculationResponse {
  restaurant_id: string;
  items: CalculatedCartItem[];
  subtotal_minor: number;
  restaurant_charges_minor: number;
  delivery_fee_minor: number;
  platform_fee_minor: number;
  tax_minor: number;
  discount_minor: number;
  total_minor: number;
  applied_coupon?: string | null;
  currency: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name: string;
  variant_name?: string | null;
  quantity: number;
  unit_price_minor: number;
  total_price_minor: number;
  instructions?: string | null;
  addons: { id: string; addon_name: string; price_minor: number }[];
}

export interface OrderStatusHistoryEntry {
  id: string;
  order_id: string;
  from_status?: OrderStatus | null;
  to_status: OrderStatus;
  changed_by_user_id: string;
  changed_by_role: UserRole;
  note?: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string | null;
  restaurant_id: string;
  restaurant_name?: string;
  restaurant_address?: string;
  restaurant_latitude?: number | null;
  restaurant_longitude?: number | null;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  latest_rider_location?: { latitude: number; longitude: number; recorded_at: string } | null;
  rider_id?: string | null;
  rider_name?: string | null;
  rider_phone?: string | null;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  delivery_address_snapshot: string;
  subtotal_minor: number;
  restaurant_charges_minor: number;
  delivery_fee_minor: number;
  platform_fee_minor: number;
  tax_minor: number;
  discount_minor: number;
  total_minor: number;
  currency: string;
  coupon_code?: string | null;
  special_instructions?: string | null;
  cancellation_reason?: string | null;
  items: OrderItem[];
  status_history?: OrderStatusHistoryEntry[];
  created_at: string;
  updated_at: string;
}

export interface Rider {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  avatar_url?: string | null;
  availability: RiderAvailability;
  status: AccountStatus;
  approval_status: 'PENDING' | 'APPROVED' | 'REJECTED';
  delivery_zone_id?: string | null;
  vehicle_type?: string | null;
  vehicle_plate?: string | null;
  rating_avg: number;
  total_deliveries: number;
  available_balance_minor: number;
  pending_balance_minor: number;
  created_at: string;
  updated_at: string;
}

export interface RiderAssignment {
  id: string;
  order_id: string;
  order_number?: string;
  rider_id: string;
  status: AssignmentStatus;
  delivery_fee_minor: number;
  restaurant_name?: string;
  restaurant_address?: string;
  customer_address?: string;
  offered_at: string;
  expires_at: string;
  responded_at?: string | null;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  customer_id: string;
  amount_minor: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  provider: string;
  provider_reference?: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
}

export interface RestaurantSettlement {
  id: string;
  restaurant_id: string;
  restaurant_name?: string;
  period_start: string;
  period_end: string;
  gross_sales_minor: number;
  commission_minor: number;
  net_payout_minor: number;
  status: SettlementStatus;
  reference_number?: string | null;
  settled_at?: string | null;
  created_at: string;
}

export interface RiderEarning {
  id: string;
  rider_id: string;
  order_id: string;
  base_fee_minor: number;
  bonus_minor: number;
  tip_minor: number;
  total_minor: number;
  created_at: string;
}

export interface RiderPayout {
  id: string;
  rider_id: string;
  rider_name?: string;
  amount_minor: number;
  status: PayoutStatus;
  payment_account_summary?: string | null;
  reference_number?: string | null;
  requested_at: string;
  processed_at?: string | null;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: 'PERCENTAGE' | 'FIXED_MINOR';
  discount_value: number;
  min_order_minor: number;
  max_discount_minor?: number | null;
  usage_limit?: number | null;
  used_count: number;
  is_active: boolean;
  valid_from: string;
  valid_until: string;
}

export interface PlatformSettings {
  currency: string;
  default_commission_bps: number;
  default_delivery_fee_minor: number;
  platform_fee_minor: number;
  tax_bps: number;
  min_order_minor: number;
  assignment_timeout_seconds: number;
  cancellation_window_seconds: number;
  cod_enabled?: boolean;
  cod_max_order_minor?: number;
  upi_enabled?: boolean;
  upi_id?: string;
  upi_payee_name?: string;
  ownpay_enabled?: boolean;
  ownpay_base_url?: string;
  ownpay_api_key?: string;
  ownpay_gateway?: string;
  ownpay_webhook_secret?: string;
  youpi_enabled?: boolean;
  youpi_api_url?: string;
  youpi_merchant_id?: string;
  youpi_api_key?: string;
  youpi_webhook_secret?: string;
  youpi_admin_token?: string;
}

export interface PublicPaymentConfig {
  currency: string;
  cod_enabled: boolean;
  cod_max_order_minor: number;
  upi_enabled: boolean;
  upi_id: string;
  upi_payee_name: string;
  ownpay_enabled: boolean;
  youpi_enabled?: boolean;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  body: string;
  category: string;
  is_read: boolean;
  reference_id?: string | null;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  user_id: string;
  user_role: UserRole;
  order_id?: string | null;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  resolution_note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_user_id: string;
  actor_role: UserRole;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json?: string | null;
  created_at: string;
}

export interface RealtimeEvent {
  type:
    | 'ORDER_CREATED'
    | 'ORDER_STATUS_UPDATED'
    | 'RIDER_ASSIGNMENT_OFFERED'
    | 'RIDER_ASSIGNMENT_UPDATED'
    | 'DELIVERY_LOCATION_UPDATED'
    | 'NOTIFICATION_CREATED';
  order_id?: string;
  restaurant_id?: string;
  rider_id?: string;
  customer_id?: string;
  payload: Record<string, unknown>;
  timestamp: string;
}
