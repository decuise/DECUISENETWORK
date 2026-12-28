pub mod fcm_client;
pub mod firebase_auth;
pub mod payload;
pub mod service;
pub mod templates;

pub use payload::{
    mask_token, role_matches_app_type, validate_app_route, AppType, NotificationPayload,
};
pub use service::{dispatch_event, dispatch_to_restaurant, dispatch_to_user, DispatchOutcome};
pub use templates::NotificationEvent;
