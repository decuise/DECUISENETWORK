pub mod auth;
pub mod domain;
pub mod realtime;
pub mod routes;
pub mod utils;

use crate::utils::{apply_cors, apply_cors_with_origin, get_d1, json_err, json_ok, now_utc, val_str};
use std::collections::HashMap;
use worker::*;

#[event(fetch)]
pub async fn main(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    if req.method() == Method::Options {
        let resp = Response::empty()?.with_status(204);
        return apply_cors(resp, &req, &env);
    }

    let req_origin = req.headers().get("Origin").ok().flatten().unwrap_or_default();

    let router = Router::new();
    let res = router
        .get_async("/api/v1/health", |_req, _ctx| async move {
            json_ok(serde_json::json!({ "status": "ok", "service": "decuise-api", "timestamp": now_utc() }), 200)
        })
        // Auth & Profile
        .get_async("/api/v1/auth/me", |req, ctx| async move { routes::auth::get_me(req, &ctx.env).await })
        .post_async("/api/v1/auth/register-customer", |req, ctx| async move { routes::auth::register_customer(req, &ctx.env).await })
        .post_async("/api/v1/auth/check-email", |req, ctx| async move { routes::auth::check_email_exists(req, &ctx.env).await })
        .post_async("/api/v1/auth/send-email-otp", |req, ctx| async move { routes::auth::send_email_otp(req, &ctx.env).await })
        .post_async("/api/v1/auth/verify-email-otp", |req, ctx| async move { routes::auth::verify_email_otp(req, &ctx.env).await })
        .post_async("/api/v1/auth/partner-login-code", |req, ctx| async move { routes::restaurants::partner_login_with_code(req, &ctx.env).await })
        .post_async("/api/v1/auth/rider-register", |req, ctx| async move { routes::riders::rider_register_self(req, &ctx.env).await })
        .post_async("/api/v1/auth/rider-login-code", |req, ctx| async move { routes::riders::rider_login_with_code(req, &ctx.env).await })
        .post_async("/api/v1/auth/logout-session", |_req, _ctx| async move {
            let mut resp = json_ok(serde_json::json!({ "logged_out": true }), 200)?;
            let _ = resp.headers_mut().append("Set-Cookie", "decuise_partner_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0");
            let _ = resp.headers_mut().append("Set-Cookie", "decuise_rider_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0");
            Ok(resp)
        })
        .put_async("/api/v1/auth/profile", |req, ctx| async move { routes::auth::update_profile(req, &ctx.env).await })
        // Customer endpoints
        .get_async("/api/v1/customers/addresses", |req, ctx| async move { routes::customers::list_addresses(req, &ctx.env).await })
        .post_async("/api/v1/customers/addresses", |req, ctx| async move { routes::customers::create_address(req, &ctx.env).await })
        .put_async("/api/v1/customers/addresses/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::customers::update_address(req, &ctx.env, id).await
        })
        .delete_async("/api/v1/customers/addresses/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::customers::delete_address(req, &ctx.env, id).await
        })
        .get_async("/api/v1/customers/favourites", |req, ctx| async move { routes::customers::list_favourites(req, &ctx.env).await })
        .post_async("/api/v1/customers/favourites/toggle", |req, ctx| async move { routes::customers::toggle_favourite(req, &ctx.env).await })
        .get_async("/api/v1/notifications", |req, ctx| async move { routes::customers::list_notifications(req, &ctx.env).await })
        .post_async("/api/v1/notifications/:id/read", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::customers::mark_notification_read(req, &ctx.env, id).await
        })
        .post_async("/api/v1/reviews", |req, ctx| async move { routes::customers::submit_review(req, &ctx.env).await })
        .get_async("/api/v1/support/tickets", |req, ctx| async move { routes::customers::list_my_support_tickets(req, &ctx.env).await })
        .post_async("/api/v1/support/tickets", |req, ctx| async move { routes::customers::create_support_ticket(req, &ctx.env).await })
        // Public Restaurant & Menu Discovery
        .get_async("/api/v1/restaurants", |req, ctx| async move { routes::restaurants::list_public_restaurants(req, &ctx.env).await })
        .get_async("/api/v1/restaurants/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::get_public_restaurant_details(req, &ctx.env, id).await
        })
        .get_async("/api/v1/restaurants/:id/menu", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::get_restaurant_menu(req, &ctx.env, id).await
        })
        .get_async("/api/v1/restaurants/:id/offers", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::list_public_restaurant_offers(req, &ctx.env, id).await
        })
        .get_async("/api/v1/menu/search", |req, ctx| async move { routes::restaurants::search_food_items(req, &ctx.env).await })
        // Partner Restaurant Portal
        .get_async("/api/v1/partner/dashboard", |req, ctx| async move { routes::restaurants::partner_dashboard(req, &ctx.env).await })
        .get_async("/api/v1/partner/active-riders", |req, ctx| async move { routes::restaurants::partner_active_riders(req, &ctx.env).await })
        .get_async("/api/v1/partner/offers", |req, ctx| async move { routes::restaurants::partner_list_offers(req, &ctx.env).await })
        .post_async("/api/v1/partner/offers", |req, ctx| async move { routes::restaurants::partner_create_offer(req, &ctx.env).await })
        .put_async("/api/v1/partner/offers/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::partner_toggle_offer(req, &ctx.env, id).await
        })
        .delete_async("/api/v1/partner/offers/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::partner_delete_offer(req, &ctx.env, id).await
        })
        .post_async("/api/v1/partner/orders/:id/status", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::partner_update_order_status(req, &ctx.env, id).await
        })
        .post_async("/api/v1/partner/categories", |req, ctx| async move { routes::restaurants::partner_create_category(req, &ctx.env).await })
        .put_async("/api/v1/partner/categories/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::partner_update_category(req, &ctx.env, id).await
        })
        .delete_async("/api/v1/partner/categories/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::partner_delete_category(req, &ctx.env, id).await
        })
        .post_async("/api/v1/partner/menu-items", |req, ctx| async move { routes::restaurants::partner_create_menu_item(req, &ctx.env).await })
        .put_async("/api/v1/partner/menu-items/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::partner_update_menu_item(req, &ctx.env, id).await
        })
        .delete_async("/api/v1/partner/menu-items/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::partner_delete_menu_item(req, &ctx.env, id).await
        })
        .put_async("/api/v1/partner/profile", |req, ctx| async move { routes::restaurants::partner_update_profile(req, &ctx.env).await })
        .get_async("/api/v1/partner/hours", |req, ctx| async move { routes::restaurants::partner_get_hours(req, &ctx.env).await })
        .put_async("/api/v1/partner/hours", |req, ctx| async move { routes::restaurants::partner_update_hours(req, &ctx.env).await })
        .get_async("/api/v1/partner/commission-summary", |req, ctx| async move { routes::restaurants::partner_commission_summary(req, &ctx.env).await })
        .get_async("/api/v1/partner/settlements", |req, ctx| async move { routes::restaurants::partner_settlements(req, &ctx.env).await })
        // Cart & Orders
        .post_async("/api/v1/cart/calculate", |req, ctx| async move { routes::orders::calculate_cart(req, &ctx.env).await })
        .get_async("/api/v1/orders", |req, ctx| async move { routes::orders::list_orders(req, &ctx.env).await })
        .post_async("/api/v1/orders", |req, ctx| async move { routes::orders::place_order(req, &ctx.env).await })
        .get_async("/api/v1/orders/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::orders::get_order_details(req, &ctx.env, id).await
        })
        .post_async("/api/v1/orders/:id/cancel", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::orders::cancel_order(req, &ctx.env, id).await
        })
        // Payments
        .get_async("/api/v1/payments/config", |req, ctx| async move { routes::payments::get_public_payment_config(req, &ctx.env).await })
        .get_async("/api/v1/payments", |req, ctx| async move { routes::payments::list_my_payments(req, &ctx.env).await })
        .post_async("/api/v1/payments/initiate", |req, ctx| async move { routes::payments::initiate_payment(req, &ctx.env).await })
        .post_async("/api/v1/payments/verify", |req, ctx| async move { routes::payments::verify_payment(req, &ctx.env).await })
        .post_async("/api/v1/payments/webhook", |req, ctx| async move { routes::payments::payment_webhook(req, &ctx.env).await })
        .post_async("/api/v1/payments/ownpay-webhook", |req, ctx| async move { routes::payments::ownpay_webhook(req, &ctx.env).await })
        .post_async("/api/v1/payments/youpi-webhook", |req, ctx| async move { routes::payments::youpi_webhook(req, &ctx.env).await })
        // Riders
        .get_async("/api/v1/riders/dashboard", |req, ctx| async move { routes::riders::rider_dashboard(req, &ctx.env).await })
        .post_async("/api/v1/riders/availability", |req, ctx| async move { routes::riders::toggle_availability(req, &ctx.env).await })
        .post_async("/api/v1/riders/deliveries/:id/accept", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::riders::accept_delivery(req, &ctx.env, id).await
        })
        .post_async("/api/v1/riders/deliveries/:id/reject", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::riders::reject_delivery(req, &ctx.env, id).await
        })
        .post_async("/api/v1/riders/deliveries/:id/status", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::riders::update_delivery_status(req, &ctx.env, id).await
        })
        .post_async("/api/v1/riders/location", |req, ctx| async move { routes::riders::update_location(req, &ctx.env).await })
        .post_async("/api/v1/riders/payouts", |req, ctx| async move { routes::riders::request_payout(req, &ctx.env).await })
        .put_async("/api/v1/riders/vehicle", |req, ctx| async move { routes::riders::update_vehicle_and_payout_account(req, &ctx.env).await })
        // Admin
        .get_async("/api/v1/admin/dashboard", |req, ctx| async move { routes::admin::admin_dashboard(req, &ctx.env).await })
        .get_async("/api/v1/admin/restaurants", |req, ctx| async move { routes::admin::list_all_restaurants(req, &ctx.env).await })
        .post_async("/api/v1/admin/restaurants", |req, ctx| async move { routes::admin::create_restaurant_and_partner(req, &ctx.env).await })
        .put_async("/api/v1/admin/restaurants/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::update_restaurant_admin(req, &ctx.env, id).await
        })
        .post_async("/api/v1/admin/restaurants/:id/reset-code", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::reset_restaurant_login_code(req, &ctx.env, id).await
        })
        .delete_async("/api/v1/admin/restaurants/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::delete_restaurant_admin(req, &ctx.env, id).await
        })
        .get_async("/api/v1/admin/riders", |req, ctx| async move { routes::admin::list_all_riders(req, &ctx.env).await })
        .post_async("/api/v1/admin/riders", |req, ctx| async move { routes::admin::create_rider_admin(req, &ctx.env).await })
        .post_async("/api/v1/admin/riders/bulk-approval", |req, ctx| async move { routes::admin::bulk_update_riders_admin(req, &ctx.env).await })
        .put_async("/api/v1/admin/riders/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::update_rider_admin(req, &ctx.env, id).await
        })
        .get_async("/api/v1/admin/customers", |req, ctx| async move { routes::admin::list_customers_admin(req, &ctx.env).await })
        .put_async("/api/v1/admin/customers/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::update_customer_status_admin(req, &ctx.env, id).await
        })
        .get_async("/api/v1/admin/assignments", |req, ctx| async move { routes::admin::list_assignments_admin(req, &ctx.env).await })
        .post_async("/api/v1/admin/orders/:id/assign-rider", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::assign_rider_admin(req, &ctx.env, id).await
        })
        .get_async("/api/v1/admin/refunds", |req, ctx| async move { routes::admin::list_refunds_admin(req, &ctx.env).await })
        .get_async("/api/v1/admin/settings", |req, ctx| async move { routes::admin::get_platform_settings(req, &ctx.env).await })
        .put_async("/api/v1/admin/settings", |req, ctx| async move { routes::admin::update_platform_settings(req, &ctx.env).await })
        .get_async("/api/v1/admin/coupons", |req, ctx| async move { routes::admin::list_coupons(req, &ctx.env).await })
        .post_async("/api/v1/admin/coupons", |req, ctx| async move { routes::admin::create_coupon(req, &ctx.env).await })
        .get_async("/api/v1/admin/finance", |req, ctx| async move { routes::admin::list_settlements_and_payouts(req, &ctx.env).await })
        .get_async("/api/v1/admin/pricing-commission", |req, ctx| async move { routes::admin::get_pricing_commission_admin(req, &ctx.env).await })
        .put_async("/api/v1/admin/pricing-commission/restaurants/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::toggle_restaurant_dynamic_commission(req, &ctx.env, id).await
        })
        .get_async("/api/v1/admin/payments", |req, ctx| async move { routes::payments::list_admin_payments(req, &ctx.env).await })
        .post_async("/api/v1/admin/payments/test-ownpay", |req, ctx| async move { routes::payments::admin_test_ownpay(req, &ctx.env).await })
        .post_async("/api/v1/admin/payments/test-youpi", |req, ctx| async move { routes::payments::admin_test_youpi(req, &ctx.env).await })
        .get_async("/api/v1/admin/youpi/overview", |req, ctx| async move { routes::payments::youpi_admin_overview(req, &ctx.env).await })
        .post_async("/api/v1/admin/youpi/queue/clear", |req, ctx| async move { routes::payments::youpi_admin_queue_clear(req, &ctx.env).await })
        .post_async("/api/v1/admin/youpi/payments/:id/confirm", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::payments::youpi_admin_confirm_payment(req, &ctx.env, id).await
        })
        .post_async("/api/v1/admin/youpi/upi-accounts", |req, ctx| async move { routes::payments::youpi_admin_add_upi(req, &ctx.env).await })
        .post_async("/api/v1/admin/youpi/upi-accounts/:id/activate", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::payments::youpi_admin_upi_action(req, &ctx.env, id, "activate").await
        })
        .post_async("/api/v1/admin/youpi/upi-accounts/:id/toggle", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::payments::youpi_admin_upi_action(req, &ctx.env, id, "toggle").await
        })
        .delete_async("/api/v1/admin/youpi/upi-accounts/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::payments::youpi_admin_upi_action(req, &ctx.env, id, "delete").await
        })
        .post_async("/api/v1/admin/youpi/rotate-keys", |req, ctx| async move { routes::payments::youpi_admin_rotate_keys(req, &ctx.env).await })
        // Full Decuise Pay / YouPI-PG Admin Proxy (strictly allowlisted, MANAGE_FINANCE guarded)
        .get_async("/api/v1/admin/youpi/all-settings", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/all-settings").await })
        .post_async("/api/v1/admin/youpi/all-settings", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/all-settings").await })
        .get_async("/api/v1/admin/youpi/merchant-settings", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/merchant-settings").await })
        .post_async("/api/v1/admin/youpi/merchant-settings", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/merchant-settings").await })
        .get_async("/api/v1/admin/youpi/upi-settings", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/upi-settings").await })
        .post_async("/api/v1/admin/youpi/upi-settings", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/upi-settings").await })
        .get_async("/api/v1/admin/youpi/merchants", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/merchants").await })
        .post_async("/api/v1/admin/youpi/merchants", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/merchants").await })
        .get_async("/api/v1/admin/youpi/counter-pending", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/counter-pending").await })
        .post_async("/api/v1/admin/youpi/counter-confirm", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/counter-confirm").await })
        .post_async("/api/v1/admin/youpi/counter-decline", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/counter-decline").await })
        .get_async("/api/v1/admin/youpi/cod-orders", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/cod-orders").await })
        .get_async("/api/v1/admin/youpi/observers", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/observers").await })
        .get_async("/api/v1/admin/youpi/gmail/credentials", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/gmail/credentials").await })
        .post_async("/api/v1/admin/youpi/gmail/credentials", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/gmail/credentials").await })
        .get_async("/api/v1/admin/youpi/gmail/oauth/start", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/gmail/oauth/start").await })
        .post_async("/api/v1/admin/youpi/gmail/disconnect", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/gmail/disconnect").await })
        .post_async("/api/v1/admin/youpi/gmail/test", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/gmail/test").await })
        .get_async("/api/v1/admin/youpi/whatsapp/status", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/whatsapp/status").await })
        .get_async("/api/v1/admin/youpi/whatsapp/qr", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/whatsapp/qr").await })
        .post_async("/api/v1/admin/youpi/whatsapp/reconnect", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/whatsapp/reconnect").await })
        .post_async("/api/v1/admin/youpi/whatsapp/pairing-code", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/whatsapp/pairing-code").await })
        .post_async("/api/v1/admin/youpi/whatsapp/disconnect", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/whatsapp/disconnect").await })
        .post_async("/api/v1/admin/youpi/whatsapp/test-message", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/whatsapp/test-message").await })
        .get_async("/api/v1/admin/youpi/security/banned-users", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/security/banned-users").await })
        .post_async("/api/v1/admin/youpi/security/unban", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/security/unban").await })
        .post_async("/api/v1/admin/youpi/security/manual-ban", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/security/manual-ban").await })
        .get_async("/api/v1/admin/youpi/security/events", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/security/events").await })
        .get_async("/api/v1/admin/youpi/security/history", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/security/history").await })
        .get_async("/api/v1/admin/youpi/tickets", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/tickets").await })
        .post_async("/api/v1/admin/youpi/tickets/:id/resolve", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            let path = format!("/api/v1/admin/tickets/{id}/resolve");
            routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, &path).await
        })
        .get_async("/api/v1/admin/youpi/customers", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/customers").await })
        .get_async("/api/v1/admin/youpi/tunnel/status", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/tunnel/status").await })
        .post_async("/api/v1/admin/youpi/tunnel/start", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/tunnel/start").await })
        .post_async("/api/v1/admin/youpi/tunnel/stop", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Post, "/api/v1/admin/tunnel/stop").await })
        .get_async("/api/v1/admin/youpi/sms-gateway/pair-qr", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/sms-gateway/pair-qr").await })
        .get_async("/api/v1/admin/youpi/sms-gateway/devices", |req, ctx| async move { routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Get, "/api/v1/admin/sms-gateway/devices").await })
        .delete_async("/api/v1/admin/youpi/sms-gateway/devices/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            let path = format!("/api/v1/admin/sms-gateway/devices/{id}");
            routes::payments::youpi_admin_proxy(req, &ctx.env, worker::Method::Delete, &path).await
        })
        .post_async("/api/v1/admin/payments/:id/verify", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::payments::admin_verify_payment(req, &ctx.env, id).await
        })
        .post_async("/api/v1/admin/settlements/:id/complete", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::complete_settlement(req, &ctx.env, id).await
        })
        .post_async("/api/v1/admin/payouts/:id/complete", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::complete_rider_payout(req, &ctx.env, id).await
        })
        .post_async("/api/v1/admin/refunds", |req, ctx| async move { routes::payments::admin_refund_payment(req, &ctx.env).await })
        .get_async("/api/v1/admin/support", |req, ctx| async move { routes::admin::list_support_tickets_admin(req, &ctx.env).await })
        .put_async("/api/v1/admin/support/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::update_support_ticket_admin(req, &ctx.env, id).await
        })
        .get_async("/api/v1/admin/audit-logs", |req, ctx| async move { routes::admin::list_audit_logs(req, &ctx.env).await })
        .get_async("/api/v1/admin/users", |req, ctx| async move { routes::admin::list_admin_users(req, &ctx.env).await })
        // Real-time WebSocket ticket & authenticated upgrade via Durable Object
        .post_async("/api/v1/realtime/ticket", |mut req, ctx| async move {
            let user = match auth::authenticate_request(&req, &ctx.env).await {
                Ok(u) => u,
                Err((s, c, m)) => return json_err(s, c, &m),
            };
            #[derive(serde::Deserialize)]
            struct TicketReq {
                channel: String,
            }
            let body: TicketReq = match req.json().await {
                Ok(b) => b,
                Err(_) => return json_err(400, "INVALID_JSON", "Channel is required"),
            };
            let ch = body.channel.trim();
            if ch.is_empty() {
                return json_err(400, "VALIDATION_ERROR", "Channel is required");
            }
            let authorized = if ch.starts_with("admin:") {
                user.role.is_admin()
            } else if let Some(rest_id) = ch.strip_prefix("restaurant:") {
                user.role.is_admin() || (user.role.is_restaurant() && user.restaurant_id.as_deref() == Some(rest_id))
            } else if let Some(order_id) = ch.strip_prefix("order:") {
                if user.role.is_admin() {
                    true
                } else {
                    let db = get_d1(&ctx.env)?;
                    let row = db
                        .prepare("SELECT customer_id, restaurant_id, rider_id FROM orders WHERE id = ?1 LIMIT 1")
                        .bind(&[order_id.into()])?
                        .first::<HashMap<String, serde_json::Value>>(None)
                        .await?;
                    match row {
                        Some(r) => {
                            val_str(r.get("customer_id")) == user.id
                                || (user.role.is_restaurant() && user.restaurant_id.as_deref() == Some(val_str(r.get("restaurant_id")).as_str()))
                                || (user.rider_id.is_some() && user.rider_id.as_deref() == Some(val_str(r.get("rider_id")).as_str()))
                        }
                        None => false,
                    }
                }
            } else if let Some(rider_id) = ch.strip_prefix("rider:") {
                user.role.is_admin() || user.rider_id.as_deref() == Some(rider_id)
            } else {
                false
            };
            if !authorized {
                return json_err(403, "FORBIDDEN", "Not authorized for this real-time channel");
            }
            match auth::issue_ws_ticket(&user.id, ch, &ctx.env) {
                Ok(ticket) => json_ok(serde_json::json!({ "ticket": ticket, "channel": ch }), 200),
                Err((s, c, m)) => json_err(s, c, &m),
            }
        })
        .get_async("/api/v1/realtime/ws", |req, ctx| async move {
            let url = req.url()?;
            let channel = url
                .query_pairs()
                .find(|(k, _)| k == "channel")
                .map(|(_, v)| v.to_string())
                .unwrap_or_default();
            let ticket = url
                .query_pairs()
                .find(|(k, _)| k == "ticket")
                .map(|(_, v)| v.to_string())
                .unwrap_or_default();
            if channel.is_empty() || ticket.is_empty() {
                return json_err(401, "UNAUTHORIZED", "Missing channel or WebSocket ticket");
            }
            if let Err((s, c, m)) = auth::verify_ws_ticket(&ticket, &channel, &ctx.env) {
                return json_err(s, c, &m);
            }
            let ns = ctx.env.durable_object("REALTIME_HUB")?;
            let stub = ns.id_from_name(&channel)?.get_stub()?;
            stub.fetch_with_request(req).await
        })
        .run(req, env.clone())
        .await;

    match res {
        Ok(resp) => {
            if resp.status_code() == 101 {
                Ok(resp)
            } else {
                apply_cors_with_origin(resp, &req_origin, &env)
            }
        }
        Err(_) => {
            let r = json_err(500, "INTERNAL_ERROR", "Internal server error")?;
            apply_cors_with_origin(r, &req_origin, &env)
        }
    }
}
