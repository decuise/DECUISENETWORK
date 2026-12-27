use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum UserRole {
    Customer,
    RestaurantOwner,
    RestaurantStaff,
    Rider,
    SuperAdmin,
    OperationsAdmin,
    RestaurantManager,
    RiderManager,
    FinanceAdmin,
    SupportAdmin,
}

impl UserRole {
    pub fn from_db(s: &str) -> Option<Self> {
        match s {
            "CUSTOMER" => Some(Self::Customer),
            "RESTAURANT_OWNER" => Some(Self::RestaurantOwner),
            "RESTAURANT_STAFF" => Some(Self::RestaurantStaff),
            "RIDER" => Some(Self::Rider),
            "SUPER_ADMIN" => Some(Self::SuperAdmin),
            "OPERATIONS_ADMIN" => Some(Self::OperationsAdmin),
            "RESTAURANT_MANAGER" => Some(Self::RestaurantManager),
            "RIDER_MANAGER" => Some(Self::RiderManager),
            "FINANCE_ADMIN" => Some(Self::FinanceAdmin),
            "SUPPORT_ADMIN" => Some(Self::SupportAdmin),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Customer => "CUSTOMER",
            Self::RestaurantOwner => "RESTAURANT_OWNER",
            Self::RestaurantStaff => "RESTAURANT_STAFF",
            Self::Rider => "RIDER",
            Self::SuperAdmin => "SUPER_ADMIN",
            Self::OperationsAdmin => "OPERATIONS_ADMIN",
            Self::RestaurantManager => "RESTAURANT_MANAGER",
            Self::RiderManager => "RIDER_MANAGER",
            Self::FinanceAdmin => "FINANCE_ADMIN",
            Self::SupportAdmin => "SUPPORT_ADMIN",
        }
    }

    pub fn is_admin(&self) -> bool {
        matches!(
            self,
            Self::SuperAdmin
                | Self::OperationsAdmin
                | Self::RestaurantManager
                | Self::RiderManager
                | Self::FinanceAdmin
                | Self::SupportAdmin
        )
    }

    pub fn is_restaurant(&self) -> bool {
        matches!(self, Self::RestaurantOwner | Self::RestaurantStaff)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum OrderStatus {
    Pending,
    Confirmed,
    Preparing,
    ReadyForPickup,
    RiderAssigned,
    PickedUp,
    OutForDelivery,
    Delivered,
    Cancelled,
}

impl OrderStatus {
    pub fn from_db(s: &str) -> Option<Self> {
        match s {
            "PENDING" => Some(Self::Pending),
            "CONFIRMED" => Some(Self::Confirmed),
            "PREPARING" => Some(Self::Preparing),
            "READY_FOR_PICKUP" => Some(Self::ReadyForPickup),
            "RIDER_ASSIGNED" => Some(Self::RiderAssigned),
            "PICKED_UP" => Some(Self::PickedUp),
            "OUT_FOR_DELIVERY" => Some(Self::OutForDelivery),
            "DELIVERED" => Some(Self::Delivered),
            "CANCELLED" => Some(Self::Cancelled),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Pending => "PENDING",
            Self::Confirmed => "CONFIRMED",
            Self::Preparing => "PREPARING",
            Self::ReadyForPickup => "READY_FOR_PICKUP",
            Self::RiderAssigned => "RIDER_ASSIGNED",
            Self::PickedUp => "PICKED_UP",
            Self::OutForDelivery => "OUT_FOR_DELIVERY",
            Self::Delivered => "DELIVERED",
            Self::Cancelled => "CANCELLED",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaymentStatus {
    Pending,
    Paid,
    Failed,
    RefundPending,
    PartiallyRefunded,
    Refunded,
}

impl PaymentStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Pending => "PENDING",
            Self::Paid => "PAID",
            Self::Failed => "FAILED",
            Self::RefundPending => "REFUND_PENDING",
            Self::PartiallyRefunded => "PARTIALLY_REFUNDED",
            Self::Refunded => "REFUNDED",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiErrorBody {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<HashMap<String, serde_json::Value>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiMeta {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub page: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub limit: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total_pages: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub request_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<T>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<ApiErrorBody>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<ApiMeta>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            meta: None,
        }
    }

    pub fn ok_with_meta(data: T, meta: ApiMeta) -> Self {
        Self {
            success: true,
            data: Some(data),
            error: None,
            meta: Some(meta),
        }
    }

    pub fn err(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            success: false,
            data: None,
            error: Some(ApiErrorBody {
                code: code.into(),
                message: message.into(),
                details: None,
            }),
            meta: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthenticatedUser {
    pub id: String,
    pub firebase_uid: String,
    pub email: String,
    pub full_name: String,
    pub phone: Option<String>,
    pub role: UserRole,
    pub status: String,
    pub email_verified: bool,
    pub restaurant_id: Option<String>,
    pub rider_id: Option<String>,
    pub admin_permissions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlatformSettings {
    #[serde(default = "default_currency")]
    pub currency: String,
    #[serde(default = "default_commission_bps")]
    pub default_commission_bps: i64,
    #[serde(default = "default_delivery_fee_minor")]
    pub default_delivery_fee_minor: i64,
    #[serde(default)]
    pub delivery_fee_per_km_minor: i64,
    #[serde(default = "default_platform_fee_minor")]
    pub platform_fee_minor: i64,
    #[serde(default)]
    pub platform_fee_bps: i64,
    #[serde(default = "default_tax_bps")]
    pub tax_bps: i64,
    #[serde(default = "default_min_order_minor")]
    pub min_order_minor: i64,
    #[serde(default = "default_assignment_timeout")]
    pub assignment_timeout_seconds: i64,
    #[serde(default = "default_cancel_window")]
    pub cancellation_window_seconds: i64,
    #[serde(default = "default_true")]
    pub cod_enabled: bool,
    #[serde(default = "default_cod_max")]
    pub cod_max_order_minor: i64,
    #[serde(default = "default_true")]
    pub upi_enabled: bool,
    #[serde(default)]
    pub upi_id: String,
    #[serde(default = "default_upi_payee")]
    pub upi_payee_name: String,
    #[serde(default)]
    pub ownpay_enabled: bool,
    #[serde(default)]
    pub ownpay_base_url: String,
    #[serde(default)]
    pub ownpay_api_key: String,
    #[serde(default)]
    pub ownpay_gateway: String,
    #[serde(default)]
    pub ownpay_webhook_secret: String,
    #[serde(default)]
    pub youpi_enabled: bool,
    #[serde(default)]
    pub youpi_api_url: String,
    #[serde(default)]
    pub youpi_merchant_id: String,
    #[serde(default)]
    pub youpi_api_key: String,
    #[serde(default)]
    pub youpi_webhook_secret: String,
    #[serde(default)]
    pub youpi_admin_token: String,
}

fn default_currency() -> String { "INR".to_string() }
fn default_commission_bps() -> i64 { 1500 }
fn default_delivery_fee_minor() -> i64 { 299 }
fn default_platform_fee_minor() -> i64 { 99 }
fn default_tax_bps() -> i64 { 825 }
fn default_min_order_minor() -> i64 { 1000 }
fn default_assignment_timeout() -> i64 { 90 }
fn default_cancel_window() -> i64 { 180 }
fn default_true() -> bool { true }
fn default_cod_max() -> i64 { 500000 }
fn default_upi_payee() -> String { "DECuise".to_string() }

impl Default for PlatformSettings {
    fn default() -> Self {
        Self {
            currency: "INR".to_string(),
            default_commission_bps: 1500,
            default_delivery_fee_minor: 299,
            delivery_fee_per_km_minor: 0,
            platform_fee_minor: 99,
            platform_fee_bps: 0,
            tax_bps: 825,
            min_order_minor: 1000,
            assignment_timeout_seconds: 90,
            cancellation_window_seconds: 180,
            cod_enabled: true,
            cod_max_order_minor: 500000,
            upi_enabled: true,
            upi_id: String::new(),
            upi_payee_name: "DECuise".to_string(),
            ownpay_enabled: false,
            ownpay_base_url: String::new(),
            ownpay_api_key: String::new(),
            ownpay_gateway: String::new(),
            ownpay_webhook_secret: String::new(),
            youpi_enabled: false,
            youpi_api_url: String::new(),
            youpi_merchant_id: String::new(),
            youpi_api_key: String::new(),
            youpi_webhook_secret: String::new(),
            youpi_admin_token: String::new(),
        }
    }
}
