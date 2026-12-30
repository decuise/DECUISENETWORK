use crate::domain::models::UserRole;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AppType {
    Customer,
    Restaurant,
    Rider,
}

impl AppType {
    pub fn as_str(&self) -> &'static str {
        match self {
            AppType::Customer => "customer",
            AppType::Restaurant => "restaurant",
            AppType::Rider => "rider",
        }
    }

    pub fn from_str_strict(s: &str) -> Option<Self> {
        match s.trim().to_lowercase().as_str() {
            "customer" => Some(AppType::Customer),
            "restaurant" | "partner" => Some(AppType::Restaurant),
            "rider" => Some(AppType::Rider),
            _ => None,
        }
    }

    pub fn channel_id(&self) -> &'static str {
        match self {
            AppType::Customer => "decuise_customer_orders",
            AppType::Restaurant => "decuise_partner_orders_v2",
            AppType::Rider => "decuise_rider_dispatch_v2",
        }
    }
}

/// Strictly validates that an authenticated user's role matches the target app_type
/// so a customer cannot register tokens under `restaurant` or `rider` and vice versa.
pub fn role_matches_app_type(role: &UserRole, app_type: AppType) -> bool {
    match app_type {
        AppType::Customer => *role == UserRole::Customer,
        AppType::Restaurant => {
            *role == UserRole::RestaurantOwner || *role == UserRole::RestaurantStaff
        }
        AppType::Rider => *role == UserRole::Rider,
    }
}

/// Standardized notification payload shared across persistence and FCM HTTP v1 delivery.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NotificationPayload {
    pub notification_id: String,
    pub event_type: String,
    pub category: String,
    pub title: String,
    pub body: String,
    pub data: BTreeMap<String, String>,
}

/// Masks sensitive tokens for logs (never prints complete FCM/OAuth tokens).
pub fn mask_token(token: &str) -> String {
    let trimmed = token.trim();
    if trimmed.len() <= 10 {
        return "***".to_string();
    }
    format!("{}...{}", &trimmed[..4], &trimmed[trimmed.len() - 4..])
}

/// Strict per-app route allowlist validator. Rejects external URLs, JS schemes, and traversal.
pub fn validate_app_route(app_type: AppType, route: &str) -> bool {
    let r = route.trim();
    if r.is_empty() || !r.starts_with('/') || r.contains("://") || r.contains("..") || r.contains('\\') {
        return false;
    }
    let allowed_prefixes: &[&str] = match app_type {
        AppType::Customer => &["/", "/orders", "/notifications", "/support", "/payments", "/addresses"],
        AppType::Restaurant => &[
            "/",
            "/live-orders",
            "/orders",
            "/active-riders",
            "/offer-zone",
            "/finance",
            "/notifications",
            "/support",
            "/profile",
        ],
        AppType::Rider => &["/", "/history", "/earnings", "/profile"],
    };
    allowed_prefixes
        .iter()
        .any(|prefix| r == *prefix || (*prefix != "/" && r.starts_with(&format!("{prefix}/"))))
}

pub fn default_route(app_type: AppType) -> &'static str {
    match app_type {
        AppType::Customer => "/notifications",
        AppType::Restaurant => "/live-orders",
        AppType::Rider => "/",
    }
}

pub fn is_valid_identifier(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_role_matches_app_type() {
        assert!(role_matches_app_type(&UserRole::Customer, AppType::Customer));
        assert!(!role_matches_app_type(&UserRole::Customer, AppType::Restaurant));
        assert!(!role_matches_app_type(&UserRole::Customer, AppType::Rider));
        assert!(role_matches_app_type(&UserRole::RestaurantOwner, AppType::Restaurant));
        assert!(role_matches_app_type(&UserRole::RestaurantStaff, AppType::Restaurant));
        assert!(!role_matches_app_type(&UserRole::RestaurantOwner, AppType::Customer));
        assert!(role_matches_app_type(&UserRole::Rider, AppType::Rider));
        assert!(!role_matches_app_type(&UserRole::Rider, AppType::Restaurant));
    }

    #[test]
    fn test_route_allowlist_blocks_arbitrary_urls() {
        assert!(validate_app_route(AppType::Customer, "/orders/ord_123/track"));
        assert!(validate_app_route(AppType::Customer, "/orders/ord_123/payment"));
        assert!(!validate_app_route(AppType::Customer, "https://evil.com/steal"));
        assert!(!validate_app_route(AppType::Customer, "javascript:alert(1)"));
        assert!(!validate_app_route(AppType::Customer, "/orders/../admin"));
        assert!(!validate_app_route(AppType::Rider, "/admin/finance"));
        assert!(validate_app_route(AppType::Restaurant, "/live-orders"));
        assert!(validate_app_route(AppType::Rider, "/earnings"));
    }

    #[test]
    fn test_mask_token_hides_middle() {
        let masked = mask_token("fcm_1234567890abcdef_xyz9");
        assert!(masked.starts_with("fcm_"));
        assert!(masked.ends_with("xyz9"));
        assert!(!masked.contains("1234567890abcdef"));
        assert_eq!(mask_token("short"), "***");
    }
}
