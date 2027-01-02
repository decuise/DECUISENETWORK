use crate::auth::{authenticate_request, require_admin, require_permission, require_role};
use crate::domain::models::{PlatformSettings, UserRole};
use crate::utils::{d1_int, get_d1, json_err, json_ok, new_id, now_utc, val_i64, val_str};
use serde::Deserialize;
use std::collections::HashMap;
use worker::*;

pub(crate) async fn write_audit(
    db: &D1Database,
    actor_id: &str,
    actor_role: &str,
    action: &str,
    entity_type: &str,
    entity_id: &str,
    details: serde_json::Value,
) {
    let id = new_id("aud");
    let now = now_utc();
    if let Ok(stmt) = db.prepare(
        "INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, details_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
    ).bind(&[
        id.into(),
        actor_id.into(),
        actor_role.into(),
        action.into(),
        entity_type.into(),
        entity_id.into(),
        details.to_string().into(),
        now.into(),
    ]) {
        let _ = stmt.run().await;
    }
}

pub async fn admin_dashboard(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }

    let db = get_d1(env)?;
    let cust_stats = db
        .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status='ACTIVE' THEN 1 ELSE 0 END) as active FROM users WHERE role = 'CUSTOMER'")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();
    let rest_stats = db
        .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status='ACTIVE' THEN 1 ELSE 0 END) as active FROM restaurants")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();
    let rider_stats = db
        .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status='ACTIVE' THEN 1 ELSE 0 END) as active FROM riders")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();
    let order_stats = db
        .prepare(
            "SELECT COUNT(*) as total_orders,
                    SUM(CASE WHEN status='DELIVERED' THEN 1 ELSE 0 END) as completed_orders,
                    SUM(CASE WHEN status='CANCELLED' THEN 1 ELSE 0 END) as cancelled_orders,
                    COALESCE(SUM(CASE WHEN status='DELIVERED' THEN total_minor ELSE 0 END), 0) as gmv_minor,
                    COALESCE(SUM(CASE WHEN status='DELIVERED' THEN platform_fee_minor ELSE 0 END), 0) as platform_fees_minor
             FROM orders"
        )
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();
    let delivered_orders = db
        .prepare(
            "SELECT o.id, o.subtotal_minor, r.commission_bps, COALESCE(r.dynamic_commission_enabled, 0) AS dynamic_commission_enabled
             FROM orders o
             JOIN restaurants r ON r.id = o.restaurant_id
             WHERE o.status = 'DELIVERED'",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let delivered_items = db
        .prepare(
            "SELECT oi.order_id, oi.total_price_minor,
                    COALESCE((
                      SELECT SUM(oi2.quantity)
                      FROM order_items oi2
                      JOIN orders o2 ON o2.id = oi2.order_id
                      WHERE oi2.menu_item_id = oi.menu_item_id
                        AND o2.status != 'CANCELLED'
                        AND o2.created_at >= datetime('now', '-30 days')
                    ), 0) AS monthly_orders
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id
             WHERE o.status = 'DELIVERED'",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let mut items_by_order: HashMap<String, Vec<(i64, i64)>> = HashMap::new();
    for ir in delivered_items {
        items_by_order
            .entry(val_str(ir.get("order_id")))
            .or_default()
            .push((val_i64(ir.get("total_price_minor")), val_i64(ir.get("monthly_orders"))));
    }

    let mut live_commissions_minor = 0i64;
    let mut live_settlements_minor = 0i64;
    for ord in delivered_orders {
        let oid = val_str(ord.get("id"));
        let subtotal = val_i64(ord.get("subtotal_minor"));
        let dyn_enabled = val_i64(ord.get("dynamic_commission_enabled")) == 1;
        let std_bps = val_i64(ord.get("commission_bps"));
        let (comm, net) = if dyn_enabled {
            let pairs = items_by_order.get(&oid).cloned().unwrap_or_default();
            if pairs.is_empty() {
                crate::domain::pricing::calculate_restaurant_settlement(subtotal, 800)
            } else {
                crate::domain::pricing::calculate_dynamic_order_commission(&pairs)
            }
        } else {
            crate::domain::pricing::calculate_restaurant_settlement(subtotal, std_bps)
        };
        live_commissions_minor += comm;
        live_settlements_minor += net;
    }

    let payout_stats = db
        .prepare("SELECT COALESCE(SUM(amount_minor), 0) as payouts_minor FROM rider_payouts")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();
    let ticket_stats = db
        .prepare("SELECT COUNT(*) as pending_tickets FROM support_tickets WHERE status IN ('OPEN','IN_PROGRESS')")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();

    let platform_revenue = val_i64(order_stats.get("platform_fees_minor")) + live_commissions_minor;

    let orders_by_status = db
        .prepare("SELECT status, COUNT(*) as count FROM orders GROUP BY status ORDER BY count DESC")
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let orders_by_payment = db
        .prepare("SELECT payment_method as method, COUNT(*) as count, COALESCE(SUM(total_minor), 0) as total_minor FROM orders GROUP BY payment_method")
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let daily_orders = db
        .prepare(
            "SELECT SUBSTR(created_at, 1, 10) as day, COUNT(*) as orders, COALESCE(SUM(total_minor), 0) as gmv_minor
             FROM orders
             WHERE created_at >= datetime('now', '-14 days')
             GROUP BY SUBSTR(created_at, 1, 10)
             ORDER BY day ASC",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let category_sales = db
        .prepare(
            "SELECT COALESCE(fc.name, 'Uncategorized') as category,
                    COALESCE(SUM(oi.quantity), 0) as items_sold,
                    COALESCE(SUM(oi.total_price_minor), 0) as revenue_minor
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id
             JOIN menu_items mi ON mi.id = oi.menu_item_id
             LEFT JOIN food_categories fc ON fc.id = mi.category_id
             WHERE o.status != 'CANCELLED'
             GROUP BY COALESCE(fc.name, 'Uncategorized')
             ORDER BY revenue_minor DESC
             LIMIT 8",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    json_ok(
        serde_json::json!({
            "total_customers": val_i64(cust_stats.get("total")),
            "active_customers": val_i64(cust_stats.get("active")),
            "total_restaurants": val_i64(rest_stats.get("total")),
            "active_restaurants": val_i64(rest_stats.get("active")),
            "total_riders": val_i64(rider_stats.get("total")),
            "active_riders": val_i64(rider_stats.get("active")),
            "total_orders": val_i64(order_stats.get("total_orders")),
            "completed_orders": val_i64(order_stats.get("completed_orders")),
            "cancelled_orders": val_i64(order_stats.get("cancelled_orders")),
            "gross_order_value_minor": val_i64(order_stats.get("gmv_minor")),
            "platform_revenue_minor": platform_revenue,
            "restaurant_commissions_minor": live_commissions_minor,
            "restaurant_settlements_minor": live_settlements_minor,
            "rider_payouts_minor": val_i64(payout_stats.get("payouts_minor")),
            "pending_support_tickets": val_i64(ticket_stats.get("pending_tickets")),
            "orders_by_status": orders_by_status,
            "orders_by_payment": orders_by_payment,
            "daily_orders": daily_orders,
            "category_sales": category_sales,
        }),
        200,
    )
}

pub async fn list_all_restaurants(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT r.*, u.full_name AS partner_name, COALESCE(u.email, r.email) AS partner_email, ru.login_code AS allotted_login_code
             FROM restaurants r
             LEFT JOIN restaurant_users ru ON ru.restaurant_id = r.id AND ru.role = 'OWNER'
             LEFT JOIN users u ON u.id = ru.user_id
             ORDER BY r.created_at DESC",
        )
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct CreateRestaurantPartnerReq {
    pub name: String,
    pub partner_full_name: String,
    pub email: String,
    pub login_code: String,
    pub commission_tier: String, // "ZERO_TIER" | "COMMISSION_TIER"
    pub agreement_status: String, // "APPROVED" | "NOT_APPROVED"
    pub description: Option<String>,
    pub cuisine_types: Option<Vec<String>>,
    pub phone: Option<String>,
    pub address_line1: Option<String>,
    pub city: Option<String>,
    pub state: Option<String>,
    pub postal_code: Option<String>,
    pub commission_bps: Option<i64>,
    pub partner_firebase_uid: Option<String>,
}

pub async fn create_restaurant_and_partner(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: CreateRestaurantPartnerReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid restaurant creation payload"),
    };

    if body.name.trim().is_empty() || body.partner_full_name.trim().is_empty() || body.email.trim().is_empty() || body.login_code.trim().len() < 4 {
        return json_err(400, "VALIDATION_ERROR", "Restaurant name, partner name, email, and login code (4+ chars) are required");
    }

    let db = get_d1(env)?;
    let rest_id = new_id("rest");
    let partner_user_id = new_id("usr");
    let ru_id = new_id("ru");
    let now = now_utc();
    let slug = format!(
        "{}-{}",
        body.name.to_lowercase().replace(' ', "-"),
        &uuid::Uuid::new_v4().simple().to_string()[..4]
    );
    let firebase_uid = body
        .partner_firebase_uid
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| format!("partner-{}", uuid::Uuid::new_v4().simple()));

    let tier = if body.commission_tier == "ZERO_TIER" { "ZERO_TIER" } else { "COMMISSION_TIER" };
    let comm_bps = if tier == "ZERO_TIER" { 0 } else { body.commission_bps.unwrap_or(1500) };

    let is_approved = body.agreement_status == "APPROVED";
    let agreement = if is_approved { "APPROVED" } else { "NOT_APPROVED" };
    let account_status = if is_approved { "ACTIVE" } else { "PENDING" };
    let approval_status = if is_approved { "APPROVED" } else { "PENDING" };
    let ru_active: i64 = if is_approved { 1 } else { 0 };
    let trimmed_code = body.login_code.trim().to_string();
    let login_code_hash = String::new();

    let cuisines_json = serde_json::to_string(&body.cuisine_types.unwrap_or_else(|| vec!["General".to_string()])).unwrap_or_else(|_| "[]".into());

    db.prepare(
        "INSERT INTO restaurants (id, name, slug, description, cuisine_types_json, phone, email, address_line1, city, state, postal_code, is_open, is_delivery_enabled, status, approval_status, agreement_status, commission_tier, commission_bps, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?18)"
    )
    .bind(&[
        rest_id.clone().into(),
        body.name.trim().into(),
        slug.into(),
        body.description.unwrap_or_default().into(),
        cuisines_json.into(),
        body.phone.unwrap_or_default().into(),
        body.email.trim().to_lowercase().into(),
        body.address_line1.unwrap_or_default().into(),
        body.city.unwrap_or_default().into(),
        body.state.unwrap_or_default().into(),
        body.postal_code.unwrap_or_default().into(),
        d1_int(ru_active).into(),
        account_status.into(),
        approval_status.into(),
        agreement.into(),
        tier.into(),
        d1_int(comm_bps).into(),
        now.clone().into(),
    ])?
    .run()
    .await?;

    db.prepare(
        "INSERT INTO users (id, firebase_uid, email, phone, full_name, role, status, email_verified, created_at, updated_at)
         VALUES (?1, ?2, ?3, '', ?4, 'RESTAURANT_OWNER', ?5, 1, ?6, ?6)"
    )
    .bind(&[
        partner_user_id.clone().into(),
        firebase_uid.clone().into(),
        body.email.trim().to_lowercase().into(),
        body.partner_full_name.trim().into(),
        account_status.into(),
        now.clone().into(),
    ])?
    .run()
    .await?;

    db.prepare("INSERT INTO restaurant_users (id, restaurant_id, user_id, role, is_active, login_code_hash, login_code) VALUES (?1, ?2, ?3, 'OWNER', ?4, ?5, ?6)")
        .bind(&[ru_id.into(), rest_id.clone().into(), partner_user_id.clone().into(), d1_int(ru_active).into(), login_code_hash.into(), trimmed_code.clone().into()])?
        .run()
        .await?;

    write_audit(
        &db,
        &user.id,
        user.role.as_str(),
        "CREATE_RESTAURANT_PARTNER",
        "RESTAURANT",
        &rest_id,
        serde_json::json!({ "partner_user_id": partner_user_id, "commission_tier": tier, "commission_bps": comm_bps, "agreement_status": agreement }),
    )
    .await;

    json_ok(
        serde_json::json!({
            "restaurant_id": rest_id,
            "partner_user_id": partner_user_id,
            "login_code": trimmed_code,
            "status": account_status,
            "agreement_status": agreement,
            "commission_tier": tier,
            "commission_bps": comm_bps
        }),
        201,
    )
}

#[derive(Deserialize)]
pub struct UpdateEntityStatusReq {
    pub status: Option<String>,
    pub approval_status: Option<String>,
    pub agreement_status: Option<String>,
    pub commission_tier: Option<String>,
    pub commission_bps: Option<i64>,
}

pub async fn update_restaurant_admin(mut req: Request, env: &Env, rest_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: UpdateEntityStatusReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid payload"),
    };
    let db = get_d1(env)?;
    let now = now_utc();

    if let Some(ag) = &body.agreement_status {
        let is_approved = ag == "APPROVED";
        let acct_status = if is_approved { "ACTIVE" } else { "PENDING" };
        let app_status = if is_approved { "APPROVED" } else { "PENDING" };
        let active_flag: i64 = if is_approved { 1 } else { 0 };
        db.prepare("UPDATE restaurants SET agreement_status = ?1, status = ?2, approval_status = ?3, updated_at = ?4 WHERE id = ?5")
            .bind(&[ag.clone().into(), acct_status.into(), app_status.into(), now.clone().into(), rest_id.into()])?
            .run()
            .await?;
        db.prepare("UPDATE restaurant_users SET is_active = ?1 WHERE restaurant_id = ?2")
            .bind(&[d1_int(active_flag).into(), rest_id.into()])?
            .run()
            .await?;
        db.prepare("UPDATE users SET status = ?1, updated_at = ?2 WHERE id IN (SELECT user_id FROM restaurant_users WHERE restaurant_id = ?3)")
            .bind(&[acct_status.into(), now.clone().into(), rest_id.into()])?
            .run()
            .await?;
    }
    if let Some(tier) = &body.commission_tier {
        let bps = if tier == "ZERO_TIER" { 0 } else { body.commission_bps.unwrap_or(1500) };
        db.prepare("UPDATE restaurants SET commission_tier = ?1, commission_bps = ?2, updated_at = ?3 WHERE id = ?4")
            .bind(&[tier.clone().into(), d1_int(bps).into(), now.clone().into(), rest_id.into()])?
            .run()
            .await?;
    }
    if let Some(st) = &body.status {
        db.prepare("UPDATE restaurants SET status = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[st.clone().into(), now.clone().into(), rest_id.into()])?
            .run()
            .await?;
    }
    if let Some(ap) = &body.approval_status {
        db.prepare("UPDATE restaurants SET approval_status = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[ap.clone().into(), now.clone().into(), rest_id.into()])?
            .run()
            .await?;
    }
    if let Some(comm) = body.commission_bps {
        db.prepare("UPDATE restaurants SET commission_bps = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[d1_int(comm).into(), now.clone().into(), rest_id.into()])?
            .run()
            .await?;
    }

    write_audit(&db, &user.id, user.role.as_str(), "UPDATE_RESTAURANT", "RESTAURANT", rest_id, serde_json::json!({ "status": body.status, "agreement_status": body.agreement_status, "commission_tier": body.commission_tier })).await;
    json_ok(serde_json::json!({ "updated": true }), 200)
}

#[derive(Deserialize)]
pub struct ResetRestaurantCodeReq {
    pub login_code: Option<String>,
}

pub async fn reset_restaurant_login_code(req: Request, env: &Env, _rest_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    json_err(
        410,
        "FIREBASE_AUTH_REQUIRED",
        "Login codes are removed. All accounts authenticate with Firebase Auth.",
    )
}

pub async fn delete_restaurant_admin(req: Request, env: &Env, rest_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;

    let existing = db
        .prepare("SELECT id, name FROM restaurants WHERE id = ?1")
        .bind(&[rest_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(rest_row) = existing else {
        return json_err(404, "NOT_FOUND", "Restaurant not found");
    };

    let order_cnt_row = db
        .prepare("SELECT COUNT(*) AS cnt FROM orders WHERE restaurant_id = ?1")
        .bind(&[rest_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let order_cnt = order_cnt_row
        .as_ref()
        .and_then(|r| r.get("cnt"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    if order_cnt > 0 {
        return json_err(
            409,
            "HAS_ORDERS",
            "Cannot permanently delete a restaurant with existing orders. Revoke agreement instead.",
        );
    }

    let settlement_cnt_row = db
        .prepare("SELECT COUNT(*) AS cnt FROM restaurant_settlements WHERE restaurant_id = ?1")
        .bind(&[rest_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let settlement_cnt = settlement_cnt_row
        .as_ref()
        .and_then(|r| r.get("cnt"))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    if settlement_cnt > 0 {
        return json_err(
            409,
            "HAS_SETTLEMENTS",
            "Cannot permanently delete a restaurant with existing settlements. Revoke agreement instead.",
        );
    }

    let owner_rows = db
        .prepare("SELECT ru.user_id, u.firebase_uid FROM restaurant_users ru JOIN users u ON u.id = ru.user_id WHERE ru.restaurant_id = ?1")
        .bind(&[rest_id.into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    db.prepare("DELETE FROM restaurants WHERE id = ?1")
        .bind(&[rest_id.into()])?
        .run()
        .await?;

    for row in owner_rows {
        if let Some(uid) = row.get("user_id").and_then(|v| v.as_str()) {
            let _ = db
                .prepare("DELETE FROM users WHERE id = ?1 AND role = 'RESTAURANT_OWNER'")
                .bind(&[uid.into()])?
                .run()
                .await;
        }
        if let Some(fb_uid) = row.get("firebase_uid").and_then(|v| v.as_str()) {
            let _ = crate::notifications::firebase_auth::delete_firebase_auth_user(env, fb_uid).await;
        }
    }

    let rest_name = rest_row
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    write_audit(
        &db,
        &user.id,
        user.role.as_str(),
        "DELETE_RESTAURANT_PERMANENT",
        "RESTAURANT",
        rest_id,
        serde_json::json!({ "name": rest_name }),
    )
    .await;

    json_ok(
        serde_json::json!({
            "deleted": true,
            "restaurant_id": rest_id
        }),
        200,
    )
}

pub async fn list_all_riders(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let enriched = db
        .prepare(
            "SELECT r.*, u.full_name, u.email, u.phone,
                    rv.vehicle_type, rv.make_model, rv.plate_number,
                    k.rc_number, k.rc_image_url,
                    k.dl_number, k.dl_image_url,
                    k.pan_number, k.pan_image_url,
                    k.aadhaar_number, k.aadhaar_image_url,
                    k.verification_status as kyc_status
             FROM riders r
             JOIN users u ON r.user_id = u.id
             LEFT JOIN rider_vehicles rv ON rv.rider_id = r.id AND rv.is_active = 1
             LEFT JOIN rider_kyc_documents k ON k.rider_id = r.id
             WHERE u.firebase_uid NOT LIKE 'deleted_%'
               AND u.email NOT LIKE '%@deleted.invalid'
             ORDER BY r.created_at DESC",
        )
        .all()
        .await;
    let res = match enriched {
        Ok(r) => r,
        Err(_) => {
            db.prepare(
                "SELECT r.*, u.full_name, u.email, u.phone,
                        rv.vehicle_type, rv.make_model, rv.plate_number
                 FROM riders r
                 JOIN users u ON r.user_id = u.id
                 LEFT JOIN rider_vehicles rv ON rv.rider_id = r.id AND rv.is_active = 1
                 WHERE u.firebase_uid NOT LIKE 'deleted_%'
                   AND u.email NOT LIKE '%@deleted.invalid'
                 ORDER BY r.created_at DESC",
            )
            .all()
            .await?
        }
    };
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct CreateRiderReq {
    pub full_name: String,
    pub email: Option<String>,
    pub phone: String,
    pub rider_code: String,
    pub vehicle_type: Option<String>,
    pub plate_number: Option<String>,
    pub firebase_uid: Option<String>,
}

pub async fn create_rider_admin(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: CreateRiderReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid rider payload"),
    };

    let full_name = body.full_name.trim().to_string();
    let phone = body.phone.trim().to_string();
    let phone_digits: String = phone.chars().filter(|c| c.is_ascii_digit()).collect();
    let trimmed_code = body.rider_code.trim().to_string();
    if full_name.is_empty() || phone_digits.len() < 6 || trimmed_code.len() < 4 {
        return json_err(400, "VALIDATION_ERROR", "Full name, valid phone number, and rider code (min 4 chars) are required");
    }

    let db = get_d1(env)?;
    let existing = db
        .prepare("SELECT u.id FROM users u JOIN riders r ON r.user_id = u.id WHERE REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(u.phone, ''), ' ', ''), '-', ''), '+', ''), '(', '') = ?1 LIMIT 1")
        .bind(&[phone_digits.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    if existing.is_some() {
        return json_err(409, "PHONE_EXISTS", "A rider with this phone number already exists");
    }

    let uid = new_id("usr");
    let rider_id = new_id("rider");
    let veh_id = new_id("veh");
    let now = now_utc();
    let fb_uid = body.firebase_uid.unwrap_or_else(|| format!("rider-{}", uuid::Uuid::new_v4().simple()));
    let email = body
        .email
        .map(|e| e.trim().to_lowercase())
        .filter(|e| !e.is_empty())
        .unwrap_or_else(|| format!("rider.{}.{}@decuise.rider", phone_digits, &uid[uid.len().saturating_sub(4)..]));
    let code_hash = String::new();
    let vehicle_type = body.vehicle_type.unwrap_or_else(|| "SCOOTER".to_string());

    db.prepare("INSERT INTO users (id, firebase_uid, email, phone, full_name, role, status, email_verified, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 'RIDER', 'ACTIVE', 1, ?6, ?6)")
        .bind(&[uid.clone().into(), fb_uid.into(), email.clone().into(), phone.into(), full_name.into(), now.clone().into()])?
        .run()
        .await?;

    db.prepare("INSERT INTO riders (id, user_id, availability, status, approval_status, login_code, login_code_hash, source, created_at, updated_at) VALUES (?1, ?2, 'OFFLINE', 'ACTIVE', 'APPROVED', ?3, ?4, 'ADMIN', ?5, ?5)")
        .bind(&[rider_id.clone().into(), uid.into(), trimmed_code.clone().into(), code_hash.into(), now.into()])?
        .run()
        .await?;

    db.prepare("INSERT INTO rider_vehicles (id, rider_id, vehicle_type, plate_number, is_active) VALUES (?1, ?2, ?3, ?4, 1)")
        .bind(&[veh_id.into(), rider_id.clone().into(), vehicle_type.into(), body.plate_number.unwrap_or_default().into()])?
        .run()
        .await?;

    write_audit(&db, &user.id, user.role.as_str(), "CREATE_RIDER", "RIDER", &rider_id, serde_json::json!({ "email": email })).await;
    json_ok(serde_json::json!({ "rider_id": rider_id, "rider_code": trimmed_code }), 201)
}

#[derive(Deserialize)]
pub struct UpdateRiderAdminReq {
    pub status: Option<String>,
    pub approval_status: Option<String>,
    pub rider_code: Option<String>,
}

pub async fn update_rider_admin(mut req: Request, env: &Env, rider_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: UpdateRiderAdminReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid payload"),
    };
    let db = get_d1(env)?;
    let now = now_utc();
    if let Some(ap) = &body.approval_status {
        let next_status = if let Some(st) = &body.status {
            st.clone()
        } else if ap == "APPROVED" {
            "ACTIVE".to_string()
        } else if ap == "REJECTED" {
            "SUSPENDED".to_string()
        } else {
            "PENDING".to_string()
        };
        db.prepare("UPDATE riders SET approval_status = ?1, status = ?2, updated_at = ?3 WHERE id = ?4")
            .bind(&[ap.clone().into(), next_status.into(), now.clone().into(), rider_id.into()])?
            .run()
            .await?;
    } else if let Some(st) = &body.status {
        db.prepare("UPDATE riders SET status = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[st.clone().into(), now.clone().into(), rider_id.into()])?
            .run()
            .await?;
    }
    if let Some(code) = &body.rider_code {
        let trimmed = code.trim();
        if trimmed.len() < 4 {
            return json_err(400, "VALIDATION_ERROR", "Rider code must be at least 4 characters");
        }
        let code_hash = String::new();
        db.prepare("UPDATE riders SET login_code = ?1, login_code_hash = ?2, updated_at = ?3 WHERE id = ?4")
            .bind(&[trimmed.into(), code_hash.into(), now.into(), rider_id.into()])?
            .run()
            .await?;
    }
    write_audit(&db, &user.id, user.role.as_str(), "UPDATE_RIDER", "RIDER", rider_id, serde_json::json!({ "status": body.status, "approval_status": body.approval_status })).await;
    json_ok(serde_json::json!({ "updated": true }), 200)
}

pub async fn delete_rider_admin(req: Request, env: &Env, rider_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;

    let row = db
        .prepare("SELECT r.id, r.user_id, u.firebase_uid, u.email, u.role FROM riders r JOIN users u ON r.user_id = u.id WHERE r.id = ?1 LIMIT 1")
        .bind(&[rider_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(row) = row else {
        return json_err(404, "NOT_FOUND", "Rider not found");
    };
    let user_id = row
        .get("user_id")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    let orig_firebase_uid = row
        .get("firebase_uid")
        .and_then(|v| v.as_str())
        .unwrap_or_default()
        .to_string();
    let user_role = row
        .get("role")
        .and_then(|v| v.as_str())
        .unwrap_or("RIDER")
        .to_string();
    let is_rider_only_user = user_role == "RIDER";

    // Block deletion if rider has an active delivery in progress
    let active_orders = db
        .prepare("SELECT COUNT(*) as cnt FROM orders WHERE rider_id = ?1 AND status IN ('RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY')")
        .bind(&[rider_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let active_cnt = active_orders
        .and_then(|m| m.get("cnt").and_then(|v| v.as_i64()))
        .unwrap_or(0);
    if active_cnt > 0 {
        return json_err(
            409,
            "ACTIVE_DELIVERY_EXISTS",
            "Cannot delete rider while an active delivery is in progress.",
        );
    }

    // Best-effort cleanup of rider-owned auxiliary records
    let _ = db
        .prepare("DELETE FROM rider_kyc_documents WHERE rider_id = ?1")
        .bind(&[rider_id.into()])?
        .run()
        .await;
    let _ = db
        .prepare("DELETE FROM rider_vehicles WHERE rider_id = ?1")
        .bind(&[rider_id.into()])?
        .run()
        .await;
    if !user_id.is_empty() {
        let _ = db
            .prepare("DELETE FROM device_tokens WHERE user_id = ?1")
            .bind(&[user_id.clone().into()])?
            .run()
            .await;
        let _ = db
            .prepare("DELETE FROM notification_preferences WHERE user_id = ?1")
            .bind(&[user_id.clone().into()])?
            .run()
            .await;
        let _ = db
            .prepare("DELETE FROM notification_outbox WHERE user_id = ?1")
            .bind(&[user_id.clone().into()])?
            .run()
            .await;
        let _ = db
            .prepare("DELETE FROM notifications WHERE user_id = ?1")
            .bind(&[user_id.clone().into()])?
            .run()
            .await;
        let _ = db
            .prepare("DELETE FROM support_tickets WHERE user_id = ?1")
            .bind(&[user_id.clone().into()])?
            .run()
            .await;
    }

    // Hard-delete rider row; fall back to anonymize/suspend if historical orders/earnings reference it
    let now = now_utc();
    let rider_hard_deleted = db
        .prepare("DELETE FROM riders WHERE id = ?1")
        .bind(&[rider_id.into()])?
        .run()
        .await
        .is_ok();
    if !rider_hard_deleted {
        let _ = db
            .prepare("UPDATE riders SET availability = 'OFFLINE', status = 'SUSPENDED', approval_status = 'REJECTED', login_code = NULL, login_code_hash = NULL, payout_account_summary = NULL, updated_at = ?1 WHERE id = ?2")
            .bind(&[now.clone().into(), rider_id.into()])?
            .run()
            .await;
    }

    // Only delete/anonymize the shared users row & Firebase Auth if this is a Rider-only account.
    // Dual Customer+Rider accounts keep their Customer login intact.
    let mut user_hard_deleted = false;
    let mut firebase_deleted = false;
    if is_rider_only_user {
        if !user_id.is_empty() {
            user_hard_deleted = db
                .prepare("DELETE FROM users WHERE id = ?1")
                .bind(&[user_id.clone().into()])?
                .run()
                .await
                .is_ok();
            if !user_hard_deleted {
                let deleted_uid = format!("deleted_{user_id}");
                let deleted_email = format!("deleted_{user_id}@deleted.invalid");
                let _ = db
                    .prepare("UPDATE users SET firebase_uid = ?1, email = ?2, full_name = 'Deleted Rider', phone = NULL, status = 'SUSPENDED', updated_at = ?3 WHERE id = ?4")
                    .bind(&[deleted_uid.into(), deleted_email.into(), now.into(), user_id.into()])?
                    .run()
                    .await;
            }
        }
        firebase_deleted =
            crate::notifications::firebase_auth::delete_firebase_auth_user(env, &orig_firebase_uid)
                .await;
    }

    write_audit(
        &db,
        &user.id,
        user.role.as_str(),
        "DELETE_RIDER",
        "RIDER",
        rider_id,
        serde_json::json!({
            "hard_deleted": rider_hard_deleted && user_hard_deleted,
            "firebase_deleted": firebase_deleted
        }),
    )
    .await;

    json_ok(
        serde_json::json!({
            "deleted": true,
            "hard_deleted": rider_hard_deleted && user_hard_deleted,
            "firebase_deleted": firebase_deleted
        }),
        200,
    )
}

#[derive(Deserialize)]
pub struct BulkRiderApprovalReq {
    pub action: String,
    pub source: Option<String>,
}

pub async fn bulk_update_riders_admin(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: BulkRiderApprovalReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid bulk approval payload"),
    };
    let (approval, status) = match body.action.as_str() {
        "APPROVE_ALL" => ("APPROVED", "ACTIVE"),
        "REJECT_ALL" => ("REJECTED", "SUSPENDED"),
        _ => return json_err(400, "INVALID_ACTION", "Action must be APPROVE_ALL or REJECT_ALL"),
    };
    let db = get_d1(env)?;
    let now = now_utc();
    let src = body.source.unwrap_or_else(|| "SELF_SIGNUP".to_string());
    if src == "ALL" {
        db.prepare("UPDATE riders SET approval_status = ?1, status = ?2, updated_at = ?3 WHERE approval_status = 'PENDING'")
            .bind(&[approval.into(), status.into(), now.into()])?
            .run()
            .await?;
    } else {
        db.prepare("UPDATE riders SET approval_status = ?1, status = ?2, updated_at = ?3 WHERE approval_status = 'PENDING' AND source = ?4")
            .bind(&[approval.into(), status.into(), now.into(), src.clone().into()])?
            .run()
            .await?;
    }
    write_audit(&db, &user.id, user.role.as_str(), "BULK_RIDER_APPROVAL", "RIDER", &src, serde_json::json!({ "action": body.action })).await;
    json_ok(serde_json::json!({ "updated": true, "action": body.action }), 200)
}

pub async fn list_customers_admin(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT id, email, phone, full_name, status, email_verified, created_at FROM users WHERE role = 'CUSTOMER' ORDER BY created_at DESC LIMIT 100")
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

pub async fn get_platform_settings(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let row = db
        .prepare("SELECT value_json FROM platform_settings WHERE key = 'config' LIMIT 1")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let mut cfg: PlatformSettings = row
        .and_then(|r| serde_json::from_str(&val_str(r.get("value_json"))).ok())
        .unwrap_or_default();
    cfg.ownpay_api_key.clear();
    cfg.ownpay_webhook_secret.clear();
    json_ok(cfg, 200)
}

pub async fn update_platform_settings(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let mut body: PlatformSettings = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid settings payload"),
    };
    let db = get_d1(env)?;
    if body.ownpay_api_key.trim().is_empty()
        || body.ownpay_webhook_secret.trim().is_empty()
    {
        let existing_row = db
            .prepare("SELECT value_json FROM platform_settings WHERE key = 'config' LIMIT 1")
            .first::<HashMap<String, serde_json::Value>>(None)
            .await?;
        if let Some(prev) = existing_row.and_then(|r| serde_json::from_str::<PlatformSettings>(&val_str(r.get("value_json"))).ok()) {
            if body.ownpay_api_key.trim().is_empty() {
                body.ownpay_api_key = prev.ownpay_api_key;
            }
            if body.ownpay_webhook_secret.trim().is_empty() {
                body.ownpay_webhook_secret = prev.ownpay_webhook_secret;
            }
        }
    }
    let json_str = serde_json::to_string(&body).unwrap_or_default();
    let now = now_utc();
    db.prepare("INSERT INTO platform_settings (key, value_json, updated_by, updated_at) VALUES ('config', ?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value_json = ?1, updated_by = ?2, updated_at = ?3")
        .bind(&[json_str.into(), user.id.clone().into(), now.into()])?
        .run()
        .await?;
    let mut safe_resp = body;
    safe_resp.ownpay_api_key.clear();
    safe_resp.ownpay_webhook_secret.clear();
    write_audit(&db, &user.id, user.role.as_str(), "UPDATE_SETTINGS", "PLATFORM", "config", serde_json::to_value(&safe_resp).unwrap_or_default()).await;
    json_ok(safe_resp, 200)
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct HomeBannerConfig {
    #[serde(default = "default_banner_enabled")]
    pub enabled: bool,
    #[serde(default = "default_banner_headline")]
    pub headline: String,
    #[serde(default)]
    pub subtitle: Option<String>,
    #[serde(default)]
    pub badge_text: Option<String>,
    #[serde(default = "default_banner_cta_label")]
    pub cta_label: String,
    #[serde(default = "default_banner_cta_target")]
    pub cta_target: String,
    #[serde(default = "default_banner_bg_color")]
    pub bg_color: String,
    #[serde(default = "default_banner_text_color")]
    pub text_color: String,
    #[serde(default = "default_banner_accent_color")]
    pub accent_color: String,
    #[serde(default)]
    pub image_url: Option<String>,
    #[serde(default)]
    pub canvas: Option<serde_json::Value>,
}

fn default_banner_enabled() -> bool { true }
fn default_banner_headline() -> String { "Craving something fresh? Order in minutes.".to_string() }
fn default_banner_cta_label() -> String { "Explore Kitchens".to_string() }
fn default_banner_cta_target() -> String { "#featured".to_string() }
fn default_banner_bg_color() -> String { "#181512".to_string() }
fn default_banner_text_color() -> String { "#FAF7F2".to_string() }
fn default_banner_accent_color() -> String { "#E63E0E".to_string() }

impl Default for HomeBannerConfig {
    fn default() -> Self {
        Self {
            enabled: default_banner_enabled(),
            headline: default_banner_headline(),
            subtitle: None,
            badge_text: None,
            cta_label: default_banner_cta_label(),
            cta_target: default_banner_cta_target(),
            bg_color: default_banner_bg_color(),
            text_color: default_banner_text_color(),
            accent_color: default_banner_accent_color(),
            image_url: None,
            canvas: None,
        }
    }
}

async fn load_home_banner(db: &D1Database) -> HomeBannerConfig {
    let row = db
        .prepare("SELECT value_json FROM platform_settings WHERE key = 'home_banner' LIMIT 1")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .ok()
        .flatten();
    row.and_then(|r| serde_json::from_str::<HomeBannerConfig>(&val_str(r.get("value_json"))).ok())
        .unwrap_or_default()
}

pub async fn get_public_home_banner(_req: Request, env: &Env) -> Result<Response> {
    let db = get_d1(env)?;
    let cfg = load_home_banner(&db).await;
    json_ok(cfg, 200)
}

pub async fn get_admin_home_banner(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let cfg = load_home_banner(&db).await;
    json_ok(cfg, 200)
}

pub async fn update_admin_home_banner(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let mut body: HomeBannerConfig = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid home banner payload"),
    };
    body.headline = body.headline.trim().to_string();
    if body.headline.is_empty() {
        if body.canvas.is_some() {
            body.headline = default_banner_headline();
        } else {
            return json_err(400, "VALIDATION_ERROR", "Headline cannot be empty");
        }
    }
    body.cta_label = body.cta_label.trim().to_string();
    if body.cta_label.is_empty() {
        body.cta_label = default_banner_cta_label();
    }
    body.cta_target = body.cta_target.trim().to_string();
    if body.cta_target.is_empty() {
        body.cta_target = default_banner_cta_target();
    }
    body.subtitle = body.subtitle.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    body.badge_text = body.badge_text.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    body.image_url = body.image_url.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    if body.bg_color.trim().is_empty() { body.bg_color = default_banner_bg_color(); }
    if body.text_color.trim().is_empty() { body.text_color = default_banner_text_color(); }
    if body.accent_color.trim().is_empty() { body.accent_color = default_banner_accent_color(); }

    let db = get_d1(env)?;
    let json_str = serde_json::to_string(&body).unwrap_or_default();
    let now = now_utc();
    db.prepare("INSERT INTO platform_settings (key, value_json, updated_by, updated_at) VALUES ('home_banner', ?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value_json = ?1, updated_by = ?2, updated_at = ?3")
        .bind(&[json_str.into(), user.id.clone().into(), now.into()])?
        .run()
        .await?;
    write_audit(&db, &user.id, user.role.as_str(), "UPDATE_HOME_BANNER", "PLATFORM", "home_banner", serde_json::to_value(&body).unwrap_or_default()).await;
    json_ok(body, 200)
}

pub async fn list_coupons(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let res = db.prepare("SELECT * FROM coupons ORDER BY created_at DESC").all().await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct CreateCouponReq {
    pub code: String,
    pub description: String,
    pub discount_type: String,
    pub discount_value: i64,
    pub min_order_minor: i64,
    pub max_discount_minor: Option<i64>,
}

pub async fn create_coupon(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let body: CreateCouponReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid coupon payload"),
    };
    let id = new_id("coup");
    let db = get_d1(env)?;
    db.prepare(
        "INSERT INTO coupons (id, code, description, discount_type, discount_value, min_order_minor, max_discount_minor, is_active, valid_from, valid_until)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, '2026-01-01T00:00:00Z', '2028-12-31T23:59:59Z')"
    )
    .bind(&[
        id.clone().into(),
        body.code.trim().to_uppercase().into(),
        body.description.into(),
        body.discount_type.into(),
        d1_int(body.discount_value).into(),
        d1_int(body.min_order_minor).into(),
        d1_int(body.max_discount_minor.unwrap_or(0)).into(),
    ])?
    .run()
    .await?;
    json_ok(serde_json::json!({ "id": id }), 201)
}

pub async fn list_settlements_and_payouts(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settlements = db
        .prepare("SELECT s.*, r.name as restaurant_name FROM restaurant_settlements s JOIN restaurants r ON s.restaurant_id = r.id ORDER BY s.created_at DESC LIMIT 50")
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;
    let payouts = db
        .prepare("SELECT p.*, u.full_name as rider_name FROM rider_payouts p JOIN riders rd ON p.rider_id = rd.id JOIN users u ON rd.user_id = u.id ORDER BY p.requested_at DESC LIMIT 50")
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;
    json_ok(serde_json::json!({ "settlements": settlements, "payouts": payouts }), 200)
}

pub async fn complete_settlement(req: Request, env: &Env, settlement_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let now = now_utc();
    let ref_num = format!("SET-{}", &uuid::Uuid::new_v4().simple().to_string()[..8].to_uppercase());
    let upd = db
        .prepare("UPDATE restaurant_settlements SET status = 'COMPLETED', reference_number = ?1, settled_at = ?2 WHERE id = ?3 AND status = 'PENDING'")
        .bind(&[ref_num.clone().into(), now.into(), settlement_id.into()])?
        .run()
        .await?;
    if upd.meta()?.and_then(|m| m.changes).unwrap_or(0) != 1 {
        return json_err(409, "CONFLICT", "Settlement not found or already completed");
    }
    write_audit(&db, &user.id, user.role.as_str(), "COMPLETE_SETTLEMENT", "SETTLEMENT", settlement_id, serde_json::json!({ "reference": ref_num })).await;
    json_ok(serde_json::json!({ "status": "COMPLETED", "reference_number": ref_num }), 200)
}

pub async fn complete_rider_payout(req: Request, env: &Env, payout_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let payout = db
        .prepare("SELECT rider_id, amount_minor, status FROM rider_payouts WHERE id = ?1 LIMIT 1")
        .bind(&[payout_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(p_row) = payout else {
        return json_err(404, "NOT_FOUND", "Payout not found");
    };
    if val_str(p_row.get("status")) == "COMPLETED" {
        return json_err(400, "ALREADY_COMPLETED", "Payout already completed");
    }

    let now = now_utc();
    let ref_num = format!("PAY-{}", &uuid::Uuid::new_v4().simple().to_string()[..8].to_uppercase());
    let upd = db
        .prepare("UPDATE rider_payouts SET status = 'COMPLETED', reference_number = ?1, processed_by_user_id = ?2, processed_at = ?3 WHERE id = ?4 AND status = 'PENDING'")
        .bind(&[ref_num.clone().into(), user.id.clone().into(), now.clone().into(), payout_id.into()])?
        .run()
        .await?;
    if upd.meta()?.and_then(|m| m.changes).unwrap_or(0) != 1 {
        return json_err(409, "CONFLICT", "Payout already processed concurrently");
    }

    let rider_id = val_str(p_row.get("rider_id"));
    let amt = val_i64(p_row.get("amount_minor"));
    db.prepare("UPDATE riders SET pending_balance_minor = MAX(0, pending_balance_minor - ?1), updated_at = ?2 WHERE id = ?3")
        .bind(&[d1_int(amt).into(), now.into(), rider_id.into()])?
        .run()
        .await?;

    write_audit(&db, &user.id, user.role.as_str(), "COMPLETE_PAYOUT", "PAYOUT", payout_id, serde_json::json!({ "reference": ref_num })).await;
    json_ok(serde_json::json!({ "status": "COMPLETED", "reference_number": ref_num }), 200)
}

pub async fn list_support_tickets_admin(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT t.*, u.full_name AS user_full_name, u.email AS user_email, u.phone AS user_phone,
                    o.order_number, o.status AS order_status, o.total_minor AS order_total_minor,
                    r.name AS restaurant_name
             FROM support_tickets t
             JOIN users u ON t.user_id = u.id
             LEFT JOIN orders o ON o.id = t.order_id
             LEFT JOIN restaurants r ON r.id = o.restaurant_id
             ORDER BY t.created_at DESC",
        )
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct ResolveTicketReq {
    pub status: String,
    pub resolution_note: Option<String>,
}

pub async fn update_support_ticket_admin(mut req: Request, env: &Env, ticket_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: ResolveTicketReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid ticket update"),
    };
    let db = get_d1(env)?;
    db.prepare("UPDATE support_tickets SET status = ?1, resolution_note = ?2, assigned_admin_id = ?3, updated_at = ?4 WHERE id = ?5")
        .bind(&[body.status.into(), body.resolution_note.unwrap_or_default().into(), user.id.into(), now_utc().into(), ticket_id.into()])?
        .run()
        .await?;
    json_ok(serde_json::json!({ "updated": true }), 200)
}

pub async fn list_audit_logs(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let res = db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100").all().await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

pub async fn list_admin_users(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::SuperAdmin]) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let users = db
        .prepare("SELECT id, email, full_name, role, status, created_at FROM users WHERE role LIKE '%ADMIN%' ORDER BY created_at DESC")
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;
    let roles = db.prepare("SELECT * FROM admin_roles").all().await?.results::<HashMap<String, serde_json::Value>>()?;
    let perms = db
        .prepare("SELECT ar.code as role_code, rp.permission FROM role_permissions rp JOIN admin_roles ar ON ar.id = rp.role_id")
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;
    json_ok(serde_json::json!({ "admins": users, "roles": roles, "permissions": perms }), 200)
}

pub async fn update_customer_status_admin(mut req: Request, env: &Env, customer_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: UpdateEntityStatusReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid customer update payload"),
    };
    let status = match body.status.as_deref() {
        Some("ACTIVE") => "ACTIVE",
        Some("SUSPENDED") => "SUSPENDED",
        _ => return json_err(400, "VALIDATION_ERROR", "Status must be ACTIVE or SUSPENDED"),
    };
    let db = get_d1(env)?;
    db.prepare("UPDATE users SET status = ?1, updated_at = ?2 WHERE id = ?3 AND role = 'CUSTOMER'")
        .bind(&[status.into(), now_utc().into(), customer_id.into()])?
        .run()
        .await?;
    write_audit(&db, &user.id, user.role.as_str(), "UPDATE_CUSTOMER_STATUS", "USER", customer_id, serde_json::json!({ "status": status })).await;
    json_ok(serde_json::json!({ "updated": true, "status": status }), 200)
}

pub async fn list_assignments_admin(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT ra.*, o.order_number, o.status AS order_status, r.name AS restaurant_name, u.full_name AS rider_name
             FROM rider_assignments ra
             JOIN orders o ON o.id = ra.order_id
             JOIN restaurants r ON r.id = o.restaurant_id
             JOIN riders rd ON rd.id = ra.rider_id
             JOIN users u ON u.id = rd.user_id
             ORDER BY ra.assigned_at DESC
             LIMIT 100",
        )
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct AssignRiderReq {
    pub rider_id: String,
}

pub async fn assign_rider_admin(mut req: Request, env: &Env, order_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: AssignRiderReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "rider_id is required"),
    };
    let db = get_d1(env)?;
    let now = now_utc();
    let assign_id = new_id("asgn");
    let expires_at = chrono::Utc::now()
        .checked_add_signed(chrono::Duration::minutes(5))
        .map(|t| t.to_rfc3339())
        .unwrap_or_else(|| now.clone());

    db.prepare(
        "INSERT INTO rider_assignments (id, order_id, rider_id, status, assigned_at, expires_at)
         VALUES (?1, ?2, ?3, 'PENDING', ?4, ?5)",
    )
    .bind(&[assign_id.clone().into(), order_id.into(), body.rider_id.clone().into(), now.into(), expires_at.into()])?
    .run()
    .await?;

    write_audit(&db, &user.id, user.role.as_str(), "ASSIGN_RIDER_ADMIN", "ORDER", order_id, serde_json::json!({ "rider_id": body.rider_id, "assignment_id": assign_id })).await;

    if let Some(rider_user_id) =
        crate::notifications::service::resolve_rider_user_id(env, &body.rider_id).await
    {
        let ord_row = db
            .prepare("SELECT order_number FROM orders WHERE id = ?1 LIMIT 1")
            .bind(&[order_id.into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await
            .ok()
            .flatten();
        let order_number = ord_row
            .as_ref()
            .map(|r| val_str(r.get("order_number")))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| order_id.to_string());
        crate::notifications::dispatch_event(
            env,
            &rider_user_id,
            &crate::notifications::NotificationEvent::RiderDeliveryAssigned {
                order_id: order_id.to_string(),
                order_number,
            },
            &format!("rider_admin_assign:{assign_id}"),
        )
        .await;
    }

    json_ok(serde_json::json!({ "assignment_id": assign_id }), 201)
}

pub async fn list_refunds_admin(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT rf.*, o.order_number, p.method AS payment_method
             FROM refunds rf
             JOIN orders o ON o.id = rf.order_id
             JOIN payments p ON p.id = rf.payment_id
             ORDER BY rf.created_at DESC
             LIMIT 100",
        )
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct ToggleDynamicCommissionReq {
    pub dynamic_commission_enabled: bool,
}

pub async fn toggle_restaurant_dynamic_commission(mut req: Request, env: &Env, rest_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: ToggleDynamicCommissionReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid payload"),
    };
    let db = get_d1(env)?;
    let now = now_utc();
    let flag = if body.dynamic_commission_enabled { 1 } else { 0 };
    db.prepare("UPDATE restaurants SET dynamic_commission_enabled = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[d1_int(flag).into(), now.into(), rest_id.into()])?
        .run()
        .await?;
    write_audit(&db, &user.id, user.role.as_str(), "TOGGLE_RECIPE_COMMISSION", "RESTAURANT", rest_id, serde_json::json!({ "dynamic_commission_enabled": body.dynamic_commission_enabled })).await;
    json_ok(serde_json::json!({ "updated": true, "dynamic_commission_enabled": body.dynamic_commission_enabled }), 200)
}

pub async fn get_pricing_commission_admin(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;

    let restaurants = db
        .prepare("SELECT id, name, commission_tier, commission_bps, COALESCE(dynamic_commission_enabled, 0) AS dynamic_commission_enabled, status FROM restaurants ORDER BY name ASC")
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let recipe_rows = db
        .prepare(
            "SELECT mi.id, mi.name AS recipe_name, mi.price_minor, r.id AS restaurant_id, r.name AS restaurant_name,
                    COALESCE((
                      SELECT SUM(oi.quantity)
                      FROM order_items oi
                      JOIN orders o ON o.id = oi.order_id
                      WHERE oi.menu_item_id = mi.id
                        AND o.status != 'CANCELLED'
                        AND o.created_at >= datetime('now', '-30 days')
                    ), 0) AS monthly_orders
             FROM menu_items mi
             JOIN restaurants r ON r.id = mi.restaurant_id
             WHERE COALESCE(r.dynamic_commission_enabled, 0) = 1
             ORDER BY monthly_orders DESC, mi.name ASC",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let recipes: Vec<serde_json::Value> = recipe_rows
        .iter()
        .map(|row| {
            let monthly_orders = val_i64(row.get("monthly_orders"));
            let (tier, bps) = crate::domain::pricing::recipe_commission_tier(monthly_orders);
            serde_json::json!({
                "id": val_str(row.get("id")),
                "recipe_name": val_str(row.get("recipe_name")),
                "restaurant_id": val_str(row.get("restaurant_id")),
                "restaurant_name": val_str(row.get("restaurant_name")),
                "price_minor": val_i64(row.get("price_minor")),
                "monthly_orders": monthly_orders,
                "tier": tier.as_str(),
                "commission_bps": bps,
                "commission_percent": (bps as f64) / 100.0,
            })
        })
        .collect();

    let order_rows = db
        .prepare(
            "SELECT o.id, o.order_number, o.restaurant_id, r.name AS restaurant_name,
                    r.commission_bps, COALESCE(r.dynamic_commission_enabled, 0) AS dynamic_commission_enabled,
                    o.subtotal_minor, o.delivery_fee_minor, o.platform_fee_minor, o.tax_minor, o.discount_minor, o.total_minor,
                    o.payment_method, o.payment_status, COALESCE(o.rider_payment_confirmed, 0) AS rider_payment_confirmed,
                    o.status AS order_status, o.created_at
             FROM orders o
             JOIN restaurants r ON r.id = o.restaurant_id
             WHERE o.status != 'CANCELLED'
             ORDER BY o.created_at DESC
             LIMIT 100",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let item_rows = db
        .prepare(
            "SELECT oi.order_id, oi.item_name, oi.quantity, oi.total_price_minor,
                    COALESCE((
                      SELECT SUM(oi2.quantity)
                      FROM order_items oi2
                      JOIN orders o2 ON o2.id = oi2.order_id
                      WHERE oi2.menu_item_id = oi.menu_item_id
                        AND o2.status != 'CANCELLED'
                        AND o2.created_at >= datetime('now', '-30 days')
                    ), 0) AS monthly_orders
             FROM order_items oi",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let mut items_by_order: HashMap<String, Vec<(String, i64, i64, i64)>> = HashMap::new();
    for ir in item_rows {
        let oid = val_str(ir.get("order_id"));
        items_by_order.entry(oid).or_default().push((
            val_str(ir.get("item_name")),
            val_i64(ir.get("quantity")),
            val_i64(ir.get("total_price_minor")),
            val_i64(ir.get("monthly_orders")),
        ));
    }

    let mut online_orders = 0i64;
    let mut online_confirmed = 0i64;
    let mut online_gross = 0i64;
    let mut online_rest = 0i64;
    let mut online_decuise = 0i64;

    let mut cod_orders = 0i64;
    let mut cod_confirmed = 0i64;
    let mut cod_gross = 0i64;
    let mut cod_rest = 0i64;
    let mut cod_decuise = 0i64;

    let mut live_orders: Vec<serde_json::Value> = Vec::new();
    for o in order_rows {
        let oid = val_str(o.get("id"));
        let subtotal = val_i64(o.get("subtotal_minor"));
        let _delivery_fee = val_i64(o.get("delivery_fee_minor"));
        let _platform_fee = val_i64(o.get("platform_fee_minor"));
        let total = val_i64(o.get("total_minor"));
        let pay_method = val_str(o.get("payment_method"));
        let rider_confirmed = val_i64(o.get("rider_payment_confirmed")) == 1;
        let dyn_enabled = val_i64(o.get("dynamic_commission_enabled")) == 1;
        let std_bps = val_i64(o.get("commission_bps"));

        let raw_items = items_by_order.get(&oid).cloned().unwrap_or_default();
        let mut detail_items: Vec<serde_json::Value> = Vec::new();
        let (commission_minor, restaurant_share_minor, algorithm) = if dyn_enabled {
            let pairs: Vec<(i64, i64)> = raw_items.iter().map(|&(_, _, lt, mo)| (lt, mo)).collect();
            for (item_name, qty, line_total, monthly_orders) in &raw_items {
                let (tier, bps) = crate::domain::pricing::recipe_commission_tier(*monthly_orders);
                let item_comm = (*line_total * bps + 5000) / 10000;
                let item_rest = (*line_total - item_comm).max(0);
                detail_items.push(serde_json::json!({
                    "recipe_name": item_name,
                    "quantity": qty,
                    "line_total_minor": line_total,
                    "live_orders": monthly_orders,
                    "tier": tier.as_str(),
                    "rate_percent": (bps as f64) / 100.0,
                    "commission_minor": item_comm,
                    "restaurant_share_minor": item_rest,
                }));
            }
            if pairs.is_empty() {
                let (c, n) = crate::domain::pricing::calculate_restaurant_settlement(subtotal, 800);
                (c, n, "RECIPE_8_10_12")
            } else {
                let (c, n) = crate::domain::pricing::calculate_dynamic_order_commission(&pairs);
                (c, n, "RECIPE_8_10_12")
            }
        } else {
            for (item_name, qty, line_total, monthly_orders) in &raw_items {
                let item_comm = (*line_total * std_bps + 5000) / 10000;
                let item_rest = (*line_total - item_comm).max(0);
                detail_items.push(serde_json::json!({
                    "recipe_name": item_name,
                    "quantity": qty,
                    "line_total_minor": line_total,
                    "live_orders": monthly_orders,
                    "tier": "STANDARD",
                    "rate_percent": (std_bps as f64) / 100.0,
                    "commission_minor": item_comm,
                    "restaurant_share_minor": item_rest,
                }));
            }
            let (c, n) = crate::domain::pricing::calculate_restaurant_settlement(subtotal, std_bps);
            (c, n, "STANDARD")
        };

        let decuise_share_minor = commission_minor;
        if pay_method == "CASH_ON_DELIVERY" {
            cod_orders += 1;
            if rider_confirmed { cod_confirmed += 1; }
            cod_gross += total;
            cod_rest += restaurant_share_minor;
            cod_decuise += decuise_share_minor;
        } else {
            online_orders += 1;
            if rider_confirmed { online_confirmed += 1; }
            online_gross += total;
            online_rest += restaurant_share_minor;
            online_decuise += decuise_share_minor;
        }

        live_orders.push(serde_json::json!({
            "id": oid,
            "order_number": val_str(o.get("order_number")),
            "restaurant_name": val_str(o.get("restaurant_name")),
            "payment_method": pay_method,
            "payment_status": val_str(o.get("payment_status")),
            "rider_payment_confirmed": rider_confirmed,
            "order_status": val_str(o.get("order_status")),
            "gross_sales_minor": subtotal,
            "total_minor": total,
            "commission_minor": commission_minor,
            "restaurant_share_minor": restaurant_share_minor,
            "decuise_share_minor": decuise_share_minor,
            "algorithm": algorithm,
            "items": detail_items,
            "created_at": val_str(o.get("created_at")),
        }));
    }

    json_ok(
        serde_json::json!({
            "tiers": [
                { "tier": "LOW", "label": "Low Volume", "range": "1 – 100 live recipe orders", "rate_percent": 8, "bps": 800 },
                { "tier": "AVERAGE", "label": "Average Volume", "range": "100 – 500 live recipe orders", "rate_percent": 10, "bps": 1000 },
                { "tier": "HIGHEST", "label": "Highest Volume", "range": "600+ live recipe orders", "rate_percent": 12, "bps": 1200 },
            ],
            "restaurants": restaurants,
            "recipes": recipes,
            "live_orders": live_orders,
            "summary": {
                "overall": {
                    "orders": online_orders + cod_orders,
                    "gross_total_minor": online_gross + cod_gross,
                    "restaurant_total_minor": online_rest + cod_rest,
                    "decuise_total_minor": online_decuise + cod_decuise,
                },
                "online": {
                    "orders": online_orders,
                    "confirmed_by_rider": online_confirmed,
                    "gross_total_minor": online_gross,
                    "restaurant_total_minor": online_rest,
                    "decuise_total_minor": online_decuise,
                },
                "cod": {
                    "orders": cod_orders,
                    "confirmed_by_rider": cod_confirmed,
                    "gross_total_minor": cod_gross,
                    "restaurant_total_minor": cod_rest,
                    "decuise_total_minor": cod_decuise,
                }
            }
        }),
        200,
    )
}

/// Returns active downloaded-app device counts and recent marketing broadcasts (Admin only).
pub async fn get_admin_notification_summary(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }

    let db = get_d1(env)?;
    let rows = db
        .prepare(
            "SELECT app_type, COUNT(*) AS devices, COUNT(DISTINCT user_id) AS users
             FROM device_tokens
             WHERE is_active = 1
             GROUP BY app_type",
        )
        .all()
        .await
        .ok()
        .and_then(|r| r.results::<HashMap<String, serde_json::Value>>().ok())
        .unwrap_or_default();

    let mut customer_devices = 0i64;
    let mut customer_users = 0i64;
    let mut restaurant_devices = 0i64;
    let mut restaurant_users = 0i64;
    let mut rider_devices = 0i64;
    let mut rider_users = 0i64;

    for row in rows {
        let app = val_str(row.get("app_type"));
        let dev = val_i64(row.get("devices"));
        let usr = val_i64(row.get("users"));
        match app.as_str() {
            "customer" => {
                customer_devices = dev;
                customer_users = usr;
            }
            "restaurant" => {
                restaurant_devices = dev;
                restaurant_users = usr;
            }
            "rider" => {
                rider_devices = dev;
                rider_users = usr;
            }
            _ => {}
        }
    }

    let totals_row = db
        .prepare("SELECT COUNT(*) AS devices, COUNT(DISTINCT user_id) AS users FROM device_tokens WHERE is_active = 1")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .ok()
        .flatten()
        .unwrap_or_default();

    let history = db
        .prepare(
            "SELECT id, actor_role, details_json, created_at
             FROM audit_logs
             WHERE action = 'SEND_MARKETING_BROADCAST'
             ORDER BY created_at DESC
             LIMIT 20",
        )
        .all()
        .await
        .ok()
        .and_then(|r| r.results::<HashMap<String, serde_json::Value>>().ok())
        .unwrap_or_default();

    json_ok(
        serde_json::json!({
            "counts": {
                "total_devices": val_i64(totals_row.get("devices")),
                "total_users": val_i64(totals_row.get("users")),
                "customer_devices": customer_devices,
                "customer_users": customer_users,
                "restaurant_devices": restaurant_devices,
                "restaurant_users": restaurant_users,
                "rider_devices": rider_devices,
                "rider_users": rider_users,
            },
            "history": history,
        }),
        200,
    )
}

#[derive(Deserialize)]
pub struct MarketingBroadcastReq {
    pub audience: String, // "ALL" | "customer" | "restaurant" | "rider"
    pub title: String,
    pub body: String,
    pub route: Option<String>,
}

/// Sends a promotional FCM push notification + in-app record to all active devices
/// matching the selected audience. Respects `PROMO` push preferences and never exposes tokens.
pub async fn send_marketing_broadcast(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }

    let body: MarketingBroadcastReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid broadcast payload"),
    };
    let title = body.title.trim().to_string();
    let msg_body = body.body.trim().to_string();
    if title.is_empty() || title.chars().count() > 100 {
        return json_err(400, "VALIDATION_ERROR", "Title must be between 1 and 100 characters");
    }
    if msg_body.is_empty() || msg_body.chars().count() > 300 {
        return json_err(400, "VALIDATION_ERROR", "Message must be between 1 and 300 characters");
    }

    let audience_raw = body.audience.trim().to_string();
    let filter_app = if audience_raw.eq_ignore_ascii_case("ALL") {
        None
    } else {
        match crate::notifications::AppType::from_str_strict(&audience_raw) {
            Some(a) => Some(a),
            None => return json_err(400, "VALIDATION_ERROR", "Audience must be ALL, customer, restaurant, or rider"),
        }
    };

    let db = get_d1(env)?;
    let device_rows = if let Some(app) = filter_app {
        db.prepare("SELECT user_id, app_type, fcm_token FROM device_tokens WHERE is_active = 1 AND app_type = ?1")
            .bind(&[app.as_str().into()])?
            .all()
            .await?
            .results::<HashMap<String, serde_json::Value>>()?
    } else {
        db.prepare("SELECT user_id, app_type, fcm_token FROM device_tokens WHERE is_active = 1")
            .all()
            .await?
            .results::<HashMap<String, serde_json::Value>>()?
    };

    let requested_route = body.route.as_deref().unwrap_or("/").trim();
    let mut seen_users: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut opted_out: std::collections::HashSet<(String, String)> = std::collections::HashSet::new();

    if let Ok(pref_res) = db
        .prepare("SELECT user_id, app_type FROM notification_preferences WHERE UPPER(category) = 'PROMO' AND push_enabled = 0")
        .all()
        .await
    {
        if let Ok(pref_rows) = pref_res.results::<HashMap<String, serde_json::Value>>() {
            for pr in pref_rows {
                opted_out.insert((val_str(pr.get("user_id")), val_str(pr.get("app_type"))));
            }
        }
    }

    let creds_opt = crate::notifications::firebase_auth::load_service_account(env);
    let access_token_opt = match creds_opt.as_ref() {
        Some(c) => crate::notifications::firebase_auth::get_access_token(c).await.ok(),
        None => None,
    };

    let mut push_attempted = 0usize;
    let mut push_sent = 0usize;
    let mut skipped_by_preference = 0usize;
    let mut invalid_removed = 0usize;
    let now = now_utc();

    for row in device_rows {
        let uid = val_str(row.get("user_id"));
        let app_str = val_str(row.get("app_type"));
        let fcm_token = val_str(row.get("fcm_token"));
        let Some(app_type) = crate::notifications::AppType::from_str_strict(&app_str) else {
            continue;
        };
        if uid.is_empty() || fcm_token.is_empty() {
            continue;
        }

        let safe_route = if crate::notifications::validate_app_route(app_type, requested_route) {
            requested_route.to_string()
        } else {
            crate::notifications::payload::default_route(app_type).to_string()
        };

        let notif_id = new_id("ntf");
        if seen_users.insert(uid.clone()) {
            let _ = db
                .prepare(
                    "INSERT INTO notifications (id, user_id, title, body, category, is_read, reference_id, created_at)
                     VALUES (?1, ?2, ?3, ?4, 'PROMO', 0, '', ?5)",
                )
                .bind(&[notif_id.clone().into(), uid.clone().into(), title.clone().into(), msg_body.clone().into(), now.clone().into()])?
                .run()
                .await;
        }

        if opted_out.contains(&(uid.clone(), app_str)) {
            skipped_by_preference += 1;
            continue;
        }

        if let (Some(creds), Some(access_token)) = (creds_opt.as_ref(), access_token_opt.as_deref()) {
            let mut data = std::collections::BTreeMap::new();
            data.insert("notification_id".to_string(), notif_id.clone());
            data.insert("type".to_string(), "PROMO_BROADCAST".to_string());
            data.insert("category".to_string(), "PROMO".to_string());
            data.insert("route".to_string(), safe_route);
            let payload = crate::notifications::NotificationPayload {
                notification_id: notif_id,
                event_type: "PROMO_BROADCAST".to_string(),
                category: "PROMO".to_string(),
                title: title.clone(),
                body: msg_body.clone(),
                data,
            };
            push_attempted += 1;
            match crate::notifications::fcm_client::send_fcm_message(
                &creds.project_id,
                access_token,
                &fcm_token,
                app_type,
                &payload,
            )
            .await
            {
                crate::notifications::fcm_client::FcmSendResult::Sent => {
                    push_sent += 1;
                }
                crate::notifications::fcm_client::FcmSendResult::InvalidToken(_) => {
                    invalid_removed += 1;
                    let _ = db
                        .prepare("UPDATE device_tokens SET is_active = 0, updated_at = ?1 WHERE fcm_token = ?2")
                        .bind(&[now_utc().into(), fcm_token.into()])?
                        .run()
                        .await;
                }
                _ => {}
            }
        }
    }

    let audience_label = filter_app.map(|a| a.as_str()).unwrap_or("ALL");
    let details = serde_json::json!({
        "audience": audience_label,
        "title": title,
        "targeted_users": seen_users.len(),
        "push_attempted": push_attempted,
        "push_sent": push_sent,
        "skipped_by_preference": skipped_by_preference,
        "invalid_removed": invalid_removed,
    });
    write_audit(&db, &user.id, user.role.as_str(), "SEND_MARKETING_BROADCAST", "NOTIFICATION", audience_label, details.clone()).await;

    json_ok(details, 200)
}
