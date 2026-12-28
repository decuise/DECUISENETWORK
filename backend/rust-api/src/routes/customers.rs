use crate::auth::authenticate_request;
use crate::domain::models::UserRole;
use crate::utils::{d1_int, get_d1, json_err, json_ok, new_id, now_utc, val_bool, val_i64, val_str};
use serde::Deserialize;
use std::collections::HashMap;
use worker::*;

#[derive(Deserialize)]
pub struct AddressInput {
    pub label: String,
    pub line1: String,
    pub line2: Option<String>,
    pub city: String,
    pub state: String,
    pub postal_code: String,
    pub country: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub delivery_instructions: Option<String>,
    pub is_default: Option<bool>,
}

#[derive(Deserialize)]
pub struct FavouriteInput {
    pub target_type: String, // "RESTAURANT" | "MENU_ITEM"
    pub target_id: String,
}

#[derive(Deserialize)]
pub struct ReviewInput {
    pub order_id: String,
    pub restaurant_rating: i64,
    pub rider_rating: Option<i64>,
    pub comment: Option<String>,
}

#[derive(Deserialize)]
pub struct SupportTicketInput {
    pub order_id: Option<String>,
    pub subject: String,
    pub message: String,
}

pub async fn list_addresses(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM user_addresses WHERE user_id = ?1 ORDER BY is_default DESC, created_at DESC")
        .bind(&[user.id.into()])?
        .all()
        .await?;
    let rows = res.results::<HashMap<String, serde_json::Value>>()?;
    let list: Vec<_> = rows
        .into_iter()
        .map(|r| {
            serde_json::json!({
                "id": val_str(r.get("id")),
                "user_id": val_str(r.get("user_id")),
                "label": val_str(r.get("label")),
                "line1": val_str(r.get("line1")),
                "line2": r.get("line2").cloned().unwrap_or(serde_json::Value::Null),
                "city": val_str(r.get("city")),
                "state": val_str(r.get("state")),
                "postal_code": val_str(r.get("postal_code")),
                "country": val_str(r.get("country")),
                "latitude": r.get("latitude").cloned().unwrap_or(serde_json::Value::Null),
                "longitude": r.get("longitude").cloned().unwrap_or(serde_json::Value::Null),
                "delivery_instructions": r.get("delivery_instructions").cloned().unwrap_or(serde_json::Value::Null),
                "is_default": val_bool(r.get("is_default")),
                "created_at": val_str(r.get("created_at")),
                "updated_at": val_str(r.get("updated_at")),
            })
        })
        .collect();
    json_ok(list, 200)
}

pub async fn create_address(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: AddressInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid address payload"),
    };
    if body.label.trim().is_empty() || body.line1.trim().is_empty() || body.city.trim().is_empty() {
        return json_err(400, "VALIDATION_ERROR", "Label, line1, and city are required");
    }

    let db = get_d1(env)?;
    let id = new_id("addr");
    let now = now_utc();
    let is_def = if body.is_default.unwrap_or(false) { 1 } else { 0 };
    if is_def == 1 {
        db.prepare("UPDATE user_addresses SET is_default = 0 WHERE user_id = ?1")
            .bind(&[user.id.clone().into()])?
            .run()
            .await?;
    }

    db.prepare(
        "INSERT INTO user_addresses (id, user_id, label, line1, line2, city, state, postal_code, country, latitude, longitude, delivery_instructions, is_default, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14)"
    )
    .bind(&[
        id.clone().into(),
        user.id.into(),
        body.label.trim().into(),
        body.line1.trim().into(),
        body.line2.unwrap_or_default().into(),
        body.city.trim().into(),
        body.state.trim().into(),
        body.postal_code.trim().into(),
        body.country.unwrap_or_else(|| "US".to_string()).into(),
        body.latitude.map(Into::into).unwrap_or(worker::wasm_bindgen::JsValue::NULL),
        body.longitude.map(Into::into).unwrap_or(worker::wasm_bindgen::JsValue::NULL),
        body.delivery_instructions.unwrap_or_default().into(),
        d1_int(is_def).into(),
        now.into(),
    ])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "id": id }), 201)
}

pub async fn update_address(mut req: Request, env: &Env, addr_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: AddressInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid address payload"),
    };
    let db = get_d1(env)?;
    let now = now_utc();
    let is_def = if body.is_default.unwrap_or(false) { 1 } else { 0 };
    if is_def == 1 {
        db.prepare("UPDATE user_addresses SET is_default = 0 WHERE user_id = ?1")
            .bind(&[user.id.clone().into()])?
            .run()
            .await?;
    }

    db.prepare(
        "UPDATE user_addresses SET label = ?1, line1 = ?2, line2 = ?3, city = ?4, state = ?5, postal_code = ?6, latitude = ?7, longitude = ?8, delivery_instructions = ?9, is_default = ?10, updated_at = ?11
         WHERE id = ?12 AND user_id = ?13"
    )
    .bind(&[
        body.label.trim().into(),
        body.line1.trim().into(),
        body.line2.unwrap_or_default().into(),
        body.city.trim().into(),
        body.state.trim().into(),
        body.postal_code.trim().into(),
        body.latitude.map(Into::into).unwrap_or(worker::wasm_bindgen::JsValue::NULL),
        body.longitude.map(Into::into).unwrap_or(worker::wasm_bindgen::JsValue::NULL),
        body.delivery_instructions.unwrap_or_default().into(),
        d1_int(is_def).into(),
        now.into(),
        addr_id.into(),
        user.id.into(),
    ])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "updated": true }), 200)
}

pub async fn delete_address(req: Request, env: &Env, addr_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    db.prepare("DELETE FROM user_addresses WHERE id = ?1 AND user_id = ?2")
        .bind(&[addr_id.into(), user.id.into()])?
        .run()
        .await?;
    json_ok(serde_json::json!({ "deleted": true }), 200)
}

pub async fn list_favourites(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM favourites WHERE user_id = ?1 ORDER BY created_at DESC")
        .bind(&[user.id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

pub async fn toggle_favourite(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: FavouriteInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid favourite payload"),
    };
    if body.target_type != "RESTAURANT" && body.target_type != "MENU_ITEM" {
        return json_err(400, "VALIDATION_ERROR", "target_type must be RESTAURANT or MENU_ITEM");
    }

    let db = get_d1(env)?;
    let existing = db
        .prepare("SELECT id FROM favourites WHERE user_id = ?1 AND target_type = ?2 AND target_id = ?3 LIMIT 1")
        .bind(&[user.id.clone().into(), body.target_type.clone().into(), body.target_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    if let Some(row) = existing {
        let fid = val_str(row.get("id"));
        db.prepare("DELETE FROM favourites WHERE id = ?1").bind(&[fid.into()])?.run().await?;
        return json_ok(serde_json::json!({ "favourited": false }), 200);
    }

    let id = new_id("fav");
    db.prepare("INSERT INTO favourites (id, user_id, target_type, target_id) VALUES (?1, ?2, ?3, ?4)")
        .bind(&[id.into(), user.id.into(), body.target_type.into(), body.target_id.into()])?
        .run()
        .await?;
    json_ok(serde_json::json!({ "favourited": true }), 201)
}

pub async fn list_notifications(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM notifications WHERE user_id = ?1 ORDER BY created_at DESC LIMIT 50")
        .bind(&[user.id.into()])?
        .all()
        .await?;
    let rows = res.results::<HashMap<String, serde_json::Value>>()?;
    let list: Vec<_> = rows
        .into_iter()
        .map(|r| {
            serde_json::json!({
                "id": val_str(r.get("id")),
                "user_id": val_str(r.get("user_id")),
                "title": val_str(r.get("title")),
                "body": val_str(r.get("body")),
                "category": val_str(r.get("category")),
                "is_read": val_bool(r.get("is_read")),
                "reference_id": r.get("reference_id").cloned().unwrap_or(serde_json::Value::Null),
                "created_at": val_str(r.get("created_at")),
            })
        })
        .collect();
    json_ok(list, 200)
}

pub async fn mark_notification_read(req: Request, env: &Env, notif_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ?1 AND user_id = ?2")
        .bind(&[notif_id.into(), user.id.into()])?
        .run()
        .await?;
    json_ok(serde_json::json!({ "read": true }), 200)
}

pub async fn submit_review(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: ReviewInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid review payload"),
    };
    if !(1..=5).contains(&body.restaurant_rating) {
        return json_err(400, "VALIDATION_ERROR", "Rating must be between 1 and 5");
    }

    let db = get_d1(env)?;
    let order = db
        .prepare("SELECT id, restaurant_id, rider_id, status FROM orders WHERE id = ?1 AND customer_id = ?2 LIMIT 1")
        .bind(&[body.order_id.clone().into(), user.id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let Some(order_row) = order else {
        return json_err(404, "ORDER_NOT_FOUND", "Order not found");
    };
    if val_str(order_row.get("status")) != "DELIVERED" {
        return json_err(400, "ORDER_NOT_DELIVERED", "Reviews can only be submitted for delivered orders");
    }

    let restaurant_id = val_str(order_row.get("restaurant_id"));
    let rider_id = order_row.get("rider_id").and_then(|v| v.as_str()).map(|s| s.to_string());
    let id = new_id("rev");

    db.prepare(
        "INSERT INTO reviews (id, order_id, customer_id, restaurant_id, rider_id, restaurant_rating, rider_rating, comment)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
    )
    .bind(&[
        id.clone().into(),
        body.order_id.into(),
        user.id.into(),
        restaurant_id.clone().into(),
        rider_id.unwrap_or_default().into(),
        d1_int(body.restaurant_rating).into(),
        d1_int(body.rider_rating.unwrap_or(5)).into(),
        body.comment.unwrap_or_default().into(),
    ])?
    .run()
    .await?;

    // Recalculate restaurant rating
    if let Some(stats) = db
        .prepare("SELECT COUNT(*) as cnt, AVG(restaurant_rating) as avg_r FROM reviews WHERE restaurant_id = ?1")
        .bind(&[restaurant_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
    {
        let cnt = val_i64(stats.get("cnt"));
        let avg_r = stats.get("avg_r").and_then(|v| v.as_f64()).unwrap_or(5.0);
        db.prepare("UPDATE restaurants SET rating_avg = ?1, rating_count = ?2 WHERE id = ?3")
            .bind(&[avg_r.into(), d1_int(cnt).into(), restaurant_id.into()])?
            .run()
            .await?;
    }

    json_ok(serde_json::json!({ "id": id }), 201)
}

pub async fn create_support_ticket(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: SupportTicketInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid support ticket payload"),
    };
    if body.subject.trim().is_empty() || body.message.trim().is_empty() {
        return json_err(400, "VALIDATION_ERROR", "Subject and message are required");
    }

    let db = get_d1(env)?;
    let id = new_id("tkt");
    db.prepare(
        "INSERT INTO support_tickets (id, user_id, user_role, order_id, subject, message) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
    )
    .bind(&[
        id.clone().into(),
        user.id.into(),
        user.role.as_str().into(),
        crate::utils::d1_opt_str(
            body.order_id
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty()),
        ),
        body.subject.trim().into(),
        body.message.trim().into(),
    ])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "id": id, "status": "OPEN" }), 201)
}

pub async fn list_my_support_tickets(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM support_tickets WHERE user_id = ?1 ORDER BY created_at DESC")
        .bind(&[user.id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct RegisterDeviceTokenReq {
    pub app_type: String, // "customer" | "restaurant" | "rider"
    pub fcm_token: String,
    pub platform: Option<String>,
    pub device_id: Option<String>,
    pub app_version: Option<String>,
    pub permission_status: Option<String>,
}

#[derive(Deserialize)]
pub struct UnregisterDeviceTokenReq {
    pub fcm_token: String,
}

/// Registers or refreshes an authenticated user's FCM device token.
/// Retry-safe: upserting by unique `fcm_token` avoids duplicate active tokens and
/// cleanly reassigns ownership if a different user signs in on the same device.
pub async fn register_device_token(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: RegisterDeviceTokenReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid device registration payload"),
    };

    let Some(app_enum) = crate::notifications::AppType::from_str_strict(&body.app_type) else {
        return json_err(400, "VALIDATION_ERROR", "app_type must be customer, restaurant, or rider");
    };
    if !crate::notifications::role_matches_app_type(&user.role, app_enum) {
        return json_err(403, "ROLE_APP_MISMATCH", "Authenticated role cannot register tokens for this app_type");
    }
    let app_type = app_enum.as_str().to_string();

    let token = body.fcm_token.trim().to_string();
    if token.len() < 20 || token.len() > 4096 {
        return json_err(400, "VALIDATION_ERROR", "Invalid FCM token");
    }

    let platform = body.platform.as_deref().unwrap_or("android").trim().to_lowercase();
    if platform != "android" && platform != "ios" && platform != "web" {
        return json_err(400, "VALIDATION_ERROR", "platform must be android, ios, or web");
    }

    let perm = body.permission_status.as_deref().unwrap_or("granted").trim().to_lowercase();
    let permission_status = match perm.as_str() {
        "granted" | "denied" | "prompt" | "prompt-with-rationale" => perm,
        _ => "granted".to_string(),
    };

    let db = get_d1(env)?;
    let id = new_id("dev");
    let now = now_utc();

    db.prepare(
        "INSERT INTO device_tokens (id, user_id, app_type, fcm_token, platform, device_id, app_version, permission_status, is_active, last_seen_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?9, ?9)
         ON CONFLICT(fcm_token) DO UPDATE SET
           user_id = excluded.user_id,
           app_type = excluded.app_type,
           platform = excluded.platform,
           device_id = COALESCE(excluded.device_id, device_tokens.device_id),
           app_version = COALESCE(excluded.app_version, device_tokens.app_version),
           permission_status = excluded.permission_status,
           is_active = 1,
           last_seen_at = excluded.last_seen_at,
           updated_at = excluded.updated_at"
    )
    .bind(&[
        id.clone().into(),
        user.id.into(),
        app_type.clone().into(),
        token.into(),
        platform.clone().into(),
        crate::utils::d1_opt_str(body.device_id.as_deref()),
        crate::utils::d1_opt_str(body.app_version.as_deref()),
        permission_status.into(),
        now.into(),
    ])?
    .run()
    .await?;

    json_ok(
        serde_json::json!({
            "registered": true,
            "app_type": app_type,
            "platform": platform
        }),
        200,
    )
}

/// Deactivates a device token owned by the authenticated user (e.g. on logout).
/// Strictly scoped by `user_id` so one user cannot unregister another user's token.
pub async fn unregister_device_token(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: UnregisterDeviceTokenReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid device unregister payload"),
    };
    let token = body.fcm_token.trim().to_string();
    if token.is_empty() {
        return json_err(400, "VALIDATION_ERROR", "fcm_token is required");
    }

    let db = get_d1(env)?;
    db.prepare(
        "UPDATE device_tokens SET is_active = 0, updated_at = ?1 WHERE fcm_token = ?2 AND user_id = ?3"
    )
    .bind(&[now_utc().into(), token.into(), user.id.into()])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "unregistered": true }), 200)
}

/// Lists active registered devices belonging to the authenticated user.
pub async fn list_my_device_tokens(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT id, app_type, platform, device_id, app_version, permission_status, is_active, last_seen_at, created_at, updated_at
             FROM device_tokens
             WHERE user_id = ?1 AND is_active = 1
             ORDER BY updated_at DESC"
        )
        .bind(&[user.id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct UpdateNotificationPrefReq {
    pub app_type: String,
    pub category: String,
    pub push_enabled: bool,
}

fn default_categories_for_app(app_type: crate::notifications::AppType) -> &'static [&'static str] {
    match app_type {
        crate::notifications::AppType::Customer => &["ORDER", "DELIVERY", "PAYMENT", "PROMO"],
        crate::notifications::AppType::Restaurant => &["NEW_ORDERS", "ORDER_UPDATES", "FINANCE", "OPERATIONAL"],
        crate::notifications::AppType::Rider => &["ASSIGNMENTS", "DELIVERY_UPDATES", "EARNINGS", "OPERATIONAL"],
    }
}

pub async fn get_notification_preferences(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let app_type = match user.role {
        UserRole::Customer => crate::notifications::AppType::Customer,
        UserRole::RestaurantOwner | UserRole::RestaurantStaff => crate::notifications::AppType::Restaurant,
        UserRole::Rider => crate::notifications::AppType::Rider,
        _ => crate::notifications::AppType::Customer,
    };

    let db = get_d1(env)?;
    let rows = db
        .prepare("SELECT category, push_enabled FROM notification_preferences WHERE user_id = ?1 AND app_type = ?2")
        .bind(&[user.id.into(), app_type.as_str().into()])?
        .all()
        .await
        .ok()
        .and_then(|r| r.results::<HashMap<String, serde_json::Value>>().ok())
        .unwrap_or_default();

    let mut map: HashMap<String, bool> = HashMap::new();
    for cat in default_categories_for_app(app_type) {
        map.insert((*cat).to_string(), true);
    }
    for row in rows {
        let cat = val_str(row.get("category")).to_uppercase();
        if !cat.is_empty() {
            map.insert(cat, val_bool(row.get("push_enabled")));
        }
    }

    json_ok(
        serde_json::json!({
            "app_type": app_type.as_str(),
            "preferences": map
        }),
        200,
    )
}

pub async fn update_notification_preferences(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: UpdateNotificationPrefReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid preference payload"),
    };
    let Some(app_type) = crate::notifications::AppType::from_str_strict(&body.app_type) else {
        return json_err(400, "VALIDATION_ERROR", "Invalid app_type");
    };
    if !crate::notifications::role_matches_app_type(&user.role, app_type) {
        return json_err(403, "ROLE_APP_MISMATCH", "Cannot update preferences for another app role");
    }
    let category = body.category.trim().to_uppercase();
    if !default_categories_for_app(app_type).contains(&category.as_str()) {
        return json_err(400, "VALIDATION_ERROR", "Unsupported notification category");
    }

    let db = get_d1(env)?;
    let id = new_id("nprf");
    let now = now_utc();
    db.prepare(
        "INSERT INTO notification_preferences (id, user_id, app_type, category, push_enabled, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(user_id, app_type, category) DO UPDATE SET
           push_enabled = excluded.push_enabled,
           updated_at = excluded.updated_at",
    )
    .bind(&[
        id.into(),
        user.id.into(),
        app_type.as_str().into(),
        category.clone().into(),
        d1_int(if body.push_enabled { 1 } else { 0 }).into(),
        now.into(),
    ])?
    .run()
    .await?;

    json_ok(
        serde_json::json!({
            "app_type": app_type.as_str(),
            "category": category,
            "push_enabled": body.push_enabled
        }),
        200,
    )
}
