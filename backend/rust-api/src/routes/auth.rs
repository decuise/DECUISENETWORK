use crate::auth::{authenticate_request, verify_firebase_or_dev_token};
use crate::utils::{d1_int, get_d1, json_err, json_ok, new_id, now_utc, val_bool, val_str};
use serde::Deserialize;
use std::collections::HashMap;
use worker::*;

#[derive(Deserialize)]
pub struct RegisterCustomerReq {
    pub full_name: String,
    pub email: String,
    pub phone: Option<String>,
}

#[derive(Deserialize)]
pub struct UpdateProfileReq {
    pub full_name: Option<String>,
    pub phone: Option<String>,
    pub avatar_url: Option<String>,
    pub marketing_opt_in: Option<bool>,
    pub data_sharing_opt_in: Option<bool>,
}

pub async fn get_me(req: Request, env: &Env) -> Result<Response> {
    match authenticate_request(&req, env).await {
        Ok(user) => json_ok(user, 200),
        Err((status, code, msg)) => json_err(status, code, &msg),
    }
}

/// Public customer self-registration (never grants restaurant, rider, or admin roles).
pub async fn register_customer(mut req: Request, env: &Env) -> Result<Response> {
    let auth_header = match req.headers().get("Authorization").ok().flatten() {
        Some(h) => h,
        None => return json_err(401, "UNAUTHORIZED", "Missing Authorization header"),
    };
    let token = match auth_header.strip_prefix("Bearer ").map(str::trim) {
        Some(t) if !t.is_empty() => t,
        _ => return json_err(401, "UNAUTHORIZED", "Invalid Bearer token"),
    };

    let (firebase_uid, token_email, email_verified) = match verify_firebase_or_dev_token(token, env).await {
        Ok(v) => v,
        Err((s, c, m)) => return json_err(s, c, &m),
    };

    let body: RegisterCustomerReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid registration payload"),
    };

    if body.full_name.trim().is_empty() || body.email.trim().is_empty() {
        return json_err(400, "VALIDATION_ERROR", "Full name and email are required");
    }

    let db = get_d1(env)?;
    let existing = db
        .prepare("SELECT id, email, full_name, role, status FROM users WHERE firebase_uid = ?1 OR email = ?2 LIMIT 1")
        .bind(&[firebase_uid.clone().into(), body.email.trim().to_lowercase().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    if let Some(row) = existing {
        return json_ok(
            serde_json::json!({
                "id": val_str(row.get("id")),
                "email": val_str(row.get("email")),
                "full_name": val_str(row.get("full_name")),
                "role": val_str(row.get("role")),
                "status": val_str(row.get("status"))
            }),
            200,
        );
    }

    let user_id = new_id("usr");
    let now = now_utc();
    let email = token_email.unwrap_or_else(|| body.email.trim().to_lowercase());

    db.prepare(
        "INSERT INTO users (id, firebase_uid, email, phone, full_name, role, status, email_verified, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 'CUSTOMER', 'ACTIVE', ?6, ?7, ?7)"
    )
    .bind(&[
        user_id.clone().into(),
        firebase_uid.into(),
        email.clone().into(),
        body.phone.clone().unwrap_or_default().into(),
        body.full_name.trim().into(),
        d1_int(if email_verified { 1 } else { 0 }).into(),
        now.clone().into(),
    ])?
    .run()
    .await?;

    db.prepare("INSERT INTO user_profiles (user_id, updated_at) VALUES (?1, ?2)")
        .bind(&[user_id.clone().into(), now.into()])?
        .run()
        .await?;

    json_ok(
        serde_json::json!({
            "id": user_id,
            "email": email,
            "full_name": body.full_name.trim(),
            "role": "CUSTOMER",
            "status": "ACTIVE"
        }),
        201,
    )
}

pub async fn update_profile(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };

    let body: UpdateProfileReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid profile payload"),
    };

    let db = get_d1(env)?;
    let now = now_utc();

    if let Some(name) = &body.full_name {
        if !name.trim().is_empty() {
            db.prepare("UPDATE users SET full_name = ?1, updated_at = ?2 WHERE id = ?3")
                .bind(&[name.trim().into(), now.clone().into(), user.id.clone().into()])?
                .run()
                .await?;
        }
    }
    if let Some(phone) = &body.phone {
        db.prepare("UPDATE users SET phone = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[phone.trim().into(), now.clone().into(), user.id.clone().into()])?
            .run()
            .await?;
    }

    db.prepare(
        "INSERT INTO user_profiles (user_id, avatar_url, marketing_opt_in, data_sharing_opt_in, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(user_id) DO UPDATE SET
           avatar_url = COALESCE(?2, avatar_url),
           marketing_opt_in = COALESCE(?3, marketing_opt_in),
           data_sharing_opt_in = COALESCE(?4, data_sharing_opt_in),
           updated_at = ?5"
    )
    .bind(&[
        user.id.clone().into(),
        body.avatar_url.clone().unwrap_or_default().into(),
        d1_int(body.marketing_opt_in.map(|b| if b { 1 } else { 0 }).unwrap_or(0)).into(),
        d1_int(body.data_sharing_opt_in.map(|b| if b { 1 } else { 0 }).unwrap_or(0)).into(),
        now.into(),
    ])?
    .run()
    .await?;

    let profile = db
        .prepare("SELECT avatar_url, marketing_opt_in, data_sharing_opt_in FROM user_profiles WHERE user_id = ?1")
        .bind(&[user.id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();

    json_ok(
        serde_json::json!({
            "updated": true,
            "avatar_url": val_str(profile.get("avatar_url")),
            "marketing_opt_in": val_bool(profile.get("marketing_opt_in")),
            "data_sharing_opt_in": val_bool(profile.get("data_sharing_opt_in"))
        }),
        200,
    )
}
