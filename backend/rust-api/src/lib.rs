pub mod auth;
pub mod domain;
pub mod notifications;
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
        .get_async("/api/v1/app-version", |req, _ctx| async move {
            let url = req.url()?;
            let app = url
                .query_pairs()
                .find(|(k, _)| k == "app")
                .map(|(_, v)| v.to_lowercase())
                .unwrap_or_else(|| "customer".to_string());
            let expected_prefix = match app.as_str() {
                "partner" | "restaurant" => "decuise-partner",
                "rider" => "decuise-rider",
                _ => "decuise-customer",
            };

            const GH_CACHE_URL: &str = "https://decuise-internal.cache/gh-latest-release";
            let cache = Cache::default();
            let mut release_opt: Option<serde_json::Value> = None;

            if let Ok(Some(mut cached_resp)) = cache.get(GH_CACHE_URL, false).await {
                if let Ok(parsed) = cached_resp.json::<serde_json::Value>().await {
                    release_opt = Some(parsed);
                }
            }

            if release_opt.is_none() {
                let headers = Headers::new();
                let _ = headers.set("User-Agent", "decuise-api");
                let _ = headers.set("Accept", "application/vnd.github+json");
                let mut init = RequestInit::new();
                init.with_method(Method::Get).with_headers(headers);
                let gh_url = "https://api.github.com/repos/decuise/DECUISENETWORK/releases/latest";
                if let Ok(gh_req) = Request::new_with_init(gh_url, &init) {
                    if let Ok(mut gh_resp) = Fetch::Request(gh_req).send().await {
                        if gh_resp.status_code() == 200 {
                            if let Ok(parsed) = gh_resp.json::<serde_json::Value>().await {
                                release_opt = Some(parsed);
                            }
                        }
                    }
                }
            }

            // Fallback when GitHub REST API rate-limits shared Cloudflare egress IPs:
            // read the redirect Location from github.com/.../releases/latest (no API limit).
            if release_opt.is_none() {
                let headers = Headers::new();
                let _ = headers.set("User-Agent", "decuise-api");
                let mut init = RequestInit::new();
                init.with_method(Method::Get)
                    .with_headers(headers)
                    .with_redirect(RequestRedirect::Manual);
                if let Ok(redir_req) = Request::new_with_init(
                    "https://github.com/decuise/DECUISENETWORK/releases/latest",
                    &init,
                ) {
                    if let Ok(redir_resp) = Fetch::Request(redir_req).send().await {
                        if let Ok(Some(loc)) = redir_resp.headers().get("Location") {
                            if let Some(tag_raw) = loc.rsplit("/tag/").next() {
                                let tag_clean = tag_raw.trim().trim_end_matches('/');
                                if !tag_clean.is_empty() && tag_clean != loc {
                                    let clean_ver = tag_clean.trim_start_matches('v');
                                    release_opt = Some(serde_json::json!({
                                        "tag_name": tag_clean,
                                        "body": "A new update is available.",
                                        "published_at": now_utc(),
                                        "assets": [
                                            {
                                                "name": format!("decuise-customer-v{clean_ver}.apk"),
                                                "browser_download_url": format!("https://github.com/decuise/DECUISENETWORK/releases/download/{tag_clean}/decuise-customer-v{clean_ver}.apk")
                                            },
                                            {
                                                "name": format!("decuise-partner-v{clean_ver}.apk"),
                                                "browser_download_url": format!("https://github.com/decuise/DECUISENETWORK/releases/download/{tag_clean}/decuise-partner-v{clean_ver}.apk")
                                            },
                                            {
                                                "name": format!("decuise-rider-v{clean_ver}.apk"),
                                                "browser_download_url": format!("https://github.com/decuise/DECUISENETWORK/releases/download/{tag_clean}/decuise-rider-v{clean_ver}.apk")
                                            }
                                        ]
                                    }));
                                }
                            }
                        }
                    }
                }
            }

            let Some(release) = release_opt else {
                return json_ok(serde_json::json!({ "available": false, "app": app }), 200);
            };

            if let Ok(body_str) = serde_json::to_string(&release) {
                let ch = Headers::new();
                let _ = ch.set("Content-Type", "application/json");
                let _ = ch.set("Cache-Control", "public, max-age=300");
                if let Ok(cache_resp) = Response::ok(body_str).map(|r| r.with_headers(ch)) {
                    let _ = cache.put(GH_CACHE_URL, cache_resp).await;
                }
            }
            let tag = release
                .get("tag_name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim_start_matches('v')
                .to_string();
            let notes = release
                .get("body")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let published_at = release
                .get("published_at")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let apk_url = release
                .get("assets")
                .and_then(|a| a.as_array())
                .and_then(|arr| {
                    arr.iter().find_map(|item| {
                        let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("");
                        if name.starts_with(expected_prefix) && name.ends_with(".apk") {
                            item.get("browser_download_url")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string())
                        } else {
                            None
                        }
                    })
                });
            let force_update = notes.to_lowercase().contains("[force-update]");
            let mut resp = json_ok(
                serde_json::json!({
                    "available": !tag.is_empty() && apk_url.is_some(),
                    "app": app,
                    "latest_version": tag,
                    "apk_url": apk_url,
                    "release_notes": notes,
                    "force_update": force_update,
                    "published_at": published_at
                }),
                200,
            )?;
            let _ = resp.headers_mut().set("Cache-Control", "public, max-age=300");
            Ok(resp)
        })
        // Auth & Profile
        .get_async("/api/v1/auth/me", |req, ctx| async move { routes::auth::get_me(req, &ctx.env).await })
        .post_async("/api/v1/auth/register-customer", |req, ctx| async move { routes::auth::register_customer(req, &ctx.env).await })
        .post_async("/api/v1/auth/check-email", |req, ctx| async move { routes::auth::check_email_exists(req, &ctx.env).await })
        .post_async("/api/v1/auth/send-email-otp", |req, ctx| async move { routes::auth::send_email_otp(req, &ctx.env).await })
        .post_async("/api/v1/auth/verify-email-otp", |req, ctx| async move { routes::auth::verify_email_otp(req, &ctx.env).await })
        .post_async("/api/v1/auth/partner-login-code", |req, ctx| async move { routes::restaurants::partner_login_with_code(req, &ctx.env).await })
        .post_async("/api/v1/auth/partner-register", |req, ctx| async move { routes::restaurants::partner_register_self(req, &ctx.env).await })
        .post_async("/api/v1/partner/agreement/verify", |req, ctx| async move { routes::restaurants::verify_partner_agreement_credentials(req, &ctx.env).await })
        .post_async("/api/v1/partner/agreement/accept", |req, ctx| async move { routes::restaurants::accept_partner_agreement(req, &ctx.env).await })
        .post_async("/api/v1/auth/rider-register", |req, ctx| async move { routes::riders::rider_register_self(req, &ctx.env).await })
        .post_async("/api/v1/auth/rider-login-code", |req, ctx| async move { routes::riders::rider_login_with_code(req, &ctx.env).await })
        .post_async("/api/v1/auth/logout-session", |_req, _ctx| async move {
            let mut resp = json_ok(serde_json::json!({ "logged_out": true }), 200)?;
            let _ = resp.headers_mut().append("Set-Cookie", "decuise_partner_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0");
            let _ = resp.headers_mut().append("Set-Cookie", "decuise_rider_session=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0");
            Ok(resp)
        })
        .put_async("/api/v1/auth/profile", |req, ctx| async move { routes::auth::update_profile(req, &ctx.env).await })
        .delete_async("/api/v1/auth/account", |req, ctx| async move { routes::auth::delete_my_account(req, &ctx.env).await })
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
        .get_async("/api/v1/notifications/preferences", |req, ctx| async move { routes::customers::get_notification_preferences(req, &ctx.env).await })
        .put_async("/api/v1/notifications/preferences", |req, ctx| async move { routes::customers::update_notification_preferences(req, &ctx.env).await })
        .get_async("/api/v1/devices", |req, ctx| async move { routes::customers::list_my_device_tokens(req, &ctx.env).await })
        .post_async("/api/v1/devices/register", |req, ctx| async move { routes::customers::register_device_token(req, &ctx.env).await })
        .post_async("/api/v1/devices/unregister", |req, ctx| async move { routes::customers::unregister_device_token(req, &ctx.env).await })
        .delete_async("/api/v1/devices/unregister", |req, ctx| async move { routes::customers::unregister_device_token(req, &ctx.env).await })
        .post_async("/api/v1/reviews", |req, ctx| async move { routes::customers::submit_review(req, &ctx.env).await })
        .get_async("/api/v1/support/tickets", |req, ctx| async move { routes::customers::list_my_support_tickets(req, &ctx.env).await })
        .post_async("/api/v1/support/tickets", |req, ctx| async move { routes::customers::create_support_ticket(req, &ctx.env).await })
        // Public Restaurant & Menu Discovery
        .get_async("/api/v1/public/home-banner", |req, ctx| async move { routes::admin::get_public_home_banner(req, &ctx.env).await })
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
        // Riders
        .get_async("/api/v1/riders/dashboard", |req, ctx| async move { routes::riders::rider_dashboard(req, &ctx.env).await })
        .get_async("/api/v1/riders/live-map", |req, ctx| async move { routes::riders::rider_live_map(req, &ctx.env).await })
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
        .post_async("/api/v1/admin/restaurants/:id/send-agreement", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::restaurants::send_restaurant_agreement_email(req, &ctx.env, id).await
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
        .delete_async("/api/v1/admin/riders/:id", |req, ctx| async move {
            let id = ctx.param("id").map(|s| s.as_str()).unwrap_or_default();
            routes::admin::delete_rider_admin(req, &ctx.env, id).await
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
        .get_async("/api/v1/admin/home-banner", |req, ctx| async move { routes::admin::get_admin_home_banner(req, &ctx.env).await })
        .put_async("/api/v1/admin/home-banner", |req, ctx| async move { routes::admin::update_admin_home_banner(req, &ctx.env).await })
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
        .get_async("/api/v1/admin/notifications/summary", |req, ctx| async move { routes::admin::get_admin_notification_summary(req, &ctx.env).await })
        .post_async("/api/v1/admin/notifications/broadcast", |req, ctx| async move { routes::admin::send_marketing_broadcast(req, &ctx.env).await })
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

/// Daily scheduled job (03:00 UTC) that deletes notifications older than 7 days.
#[event(scheduled)]
pub async fn scheduled(_event: ScheduledEvent, env: Env, _ctx: ScheduleContext) {
    notifications::service::cleanup_old_notifications(&env).await;
}
