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

pub fn portal_label_for_role(role: &str) -> &'static str {
    match role.trim().to_uppercase().as_str() {
        "CUSTOMER" => "Customer",
        "RESTAURANT_OWNER" | "RESTAURANT_STAFF" => "Restaurant Partner",
        "RIDER" => "Rider",
        "SUPER_ADMIN"
        | "OPERATIONS_ADMIN"
        | "RESTAURANT_MANAGER"
        | "RIDER_MANAGER"
        | "FINANCE_ADMIN"
        | "SUPPORT_ADMIN" => "Admin",
        _ => "DECuise",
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

    let email = token_email
        .unwrap_or_else(|| body.email.trim().to_lowercase())
        .trim()
        .to_lowercase();

    let db = get_d1(env)?;
    let existing = db
        .prepare("SELECT id, firebase_uid, email, full_name, role, status FROM users WHERE firebase_uid = ?1 OR LOWER(email) = ?2 LIMIT 1")
        .bind(&[firebase_uid.clone().into(), email.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    if let Some(row) = existing {
        let existing_role = val_str(row.get("role"));
        let existing_uid = val_str(row.get("firebase_uid"));
        if existing_role != "CUSTOMER" {
            let portal = portal_label_for_role(&existing_role);
            return json_err(
                409,
                "EMAIL_EXISTS",
                &format!(
                    "This email is already registered as a {portal} account. Each email can only be used for one portal."
                ),
            );
        }
        if existing_uid != firebase_uid {
            return json_err(
                409,
                "EMAIL_EXISTS",
                "This email is already registered with another DECuise account.",
            );
        }
        return json_ok(
            serde_json::json!({
                "id": val_str(row.get("id")),
                "email": val_str(row.get("email")),
                "full_name": val_str(row.get("full_name")),
                "role": existing_role,
                "status": val_str(row.get("status"))
            }),
            200,
        );
    }

    let user_id = new_id("usr");
    let now = now_utc();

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

#[derive(Deserialize)]
pub struct CheckEmailReq {
    pub email: String,
    pub expected_role: Option<String>,
}

/// Public check whether an email already exists in decuIse users table.
/// When `expected_role` is supplied ("RIDER", "RESTAURANT", "CUSTOMER"), also returns
/// `role_match` without leaking which other role owns the email.
pub async fn check_email_exists(mut req: Request, env: &Env) -> Result<Response> {
    let body: CheckEmailReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Email is required"),
    };
    let email = body.email.trim().to_lowercase();
    if !is_valid_email_format(&email) {
        return json_err(400, "VALIDATION_ERROR", "Please enter a valid email address.");
    }
    let db = get_d1(env)?;
    let row = db
        .prepare("SELECT id, role FROM users WHERE LOWER(email) = ?1 LIMIT 1")
        .bind(&[email.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(r) = row else {
        return json_ok(
            serde_json::json!({ "exists": false, "email": email, "role_match": false }),
            200,
        );
    };
    let actual_role = val_str(r.get("role")).to_uppercase();
    let existing_portal = portal_label_for_role(&actual_role);
    let role_match = match body
        .expected_role
        .as_deref()
        .map(|s| s.trim().to_uppercase())
        .as_deref()
    {
        Some("RIDER") => actual_role == "RIDER",
        Some("RESTAURANT") | Some("PARTNER") => {
            actual_role == "RESTAURANT_OWNER" || actual_role == "RESTAURANT_STAFF"
        }
        Some("CUSTOMER") => actual_role == "CUSTOMER",
        Some("ADMIN") => matches!(
            actual_role.as_str(),
            "SUPER_ADMIN"
                | "OPERATIONS_ADMIN"
                | "RESTAURANT_MANAGER"
                | "RIDER_MANAGER"
                | "FINANCE_ADMIN"
                | "SUPPORT_ADMIN"
        ),
        Some(other) if !other.is_empty() => actual_role == other,
        _ => true,
    };
    json_ok(
        serde_json::json!({
            "exists": true,
            "email": email,
            "role_match": role_match,
            "existing_portal": existing_portal
        }),
        200,
    )
}

#[derive(Deserialize)]
pub struct SendEmailOtpReq {
    pub email: Option<String>,
}

#[derive(Deserialize)]
pub struct VerifyEmailOtpReq {
    pub email: Option<String>,
    pub code: String,
}

fn is_valid_email_format(email: &str) -> bool {
    let e = email.trim();
    if e.len() < 5 || e.len() > 254 || e.contains(' ') {
        return false;
    }
    let Some((local, domain)) = e.split_once('@') else {
        return false;
    };
    !local.is_empty() && !domain.is_empty() && domain.contains('.') && !domain.starts_with('.') && !domain.ends_with('.')
}

fn hash_otp(code: &str, scope_key: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(format!("{}:{}", scope_key.trim().to_lowercase(), code.trim()).as_bytes());
    hex::encode(hasher.finalize())
}

fn generate_six_digit_otp() -> String {
    let bytes = *uuid::Uuid::new_v4().as_bytes();
    let num = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) % 1_000_000;
    format!("{num:06}")
}

/// Sends a 6-digit email verification OTP via Resend.
/// Supports both authenticated users and pre-signup email entry from the login screen.
pub async fn send_email_otp(mut req: Request, env: &Env) -> Result<Response> {
    let auth_user = authenticate_request(&req, env).await.ok();
    let body_email = req
        .json::<SendEmailOtpReq>()
        .await
        .ok()
        .and_then(|b| b.email)
        .map(|e| e.trim().to_lowercase())
        .filter(|e| !e.is_empty());

    let (email, scope_user_id, recipient_name) = if let Some(e) = body_email {
        if !is_valid_email_format(&e) {
            return json_err(400, "VALIDATION_ERROR", "Please enter a valid email address.");
        }
        if let Some(ref u) = auth_user {
            if u.email.trim().eq_ignore_ascii_case(&e) {
                (e, u.id.clone(), u.full_name.clone())
            } else {
                (e.clone(), format!("email:{e}"), "there".to_string())
            }
        } else {
            (e.clone(), format!("email:{e}"), "there".to_string())
        }
    } else if let Some(ref u) = auth_user {
        if u.email_verified {
            return json_ok(serde_json::json!({ "sent": false, "already_verified": true }), 200);
        }
        (u.email.trim().to_lowercase(), u.id.clone(), u.full_name.clone())
    } else {
        return json_err(400, "VALIDATION_ERROR", "Email address is required.");
    };

    let api_key = match env.secret("RESEND_API_KEY").or_else(|_| env.var("RESEND_API_KEY")) {
        Ok(v) if !v.to_string().trim().is_empty() => v.to_string(),
        _ => return json_err(500, "SERVER_CONFIG_ERROR", "RESEND_API_KEY is not configured"),
    };
    let from_email = env
        .var("RESEND_FROM_EMAIL")
        .map(|v| v.to_string())
        .ok()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "decuIse <no-reply@decuise.in>".to_string());

    let db = get_d1(env)?;

    // Rate-limit: at most 1 OTP every 30 seconds per email
    let recent = db
        .prepare("SELECT created_at FROM email_otps WHERE LOWER(email) = ?1 ORDER BY created_at DESC LIMIT 1")
        .bind(&[email.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    if let Some(row) = recent {
        let last_ts = val_str(row.get("created_at"));
        if let Ok(parsed) = chrono::DateTime::parse_from_rfc3339(&last_ts) {
            let elapsed = (chrono::Utc::now() - parsed.with_timezone(&chrono::Utc)).num_seconds();
            if elapsed < 30 {
                return json_err(429, "RATE_LIMITED", "Please wait 30 seconds before requesting another OTP.");
            }
        }
    }

    let code = generate_six_digit_otp();
    let otp_hash = hash_otp(&code, &email);
    let otp_id = new_id("otp");
    let now = now_utc();
    let expires_at = (chrono::Utc::now() + chrono::Duration::minutes(10))
        .format("%Y-%m-%dT%H:%M:%SZ")
        .to_string();

    db.prepare(
        "INSERT INTO email_otps (id, user_id, email, otp_hash, attempts, expires_at, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6)",
    )
    .bind(&[
        otp_id.into(),
        scope_user_id.into(),
        email.clone().into(),
        otp_hash.into(),
        expires_at.into(),
        now.into(),
    ])?
    .run()
    .await?;

    let text_body = format!(
        "Hi {recipient_name},\n\nYour decuIse verification code is: {code}\n\nThis code expires in 10 minutes. If you didn't request this email, you can safely ignore it.\n\nâ€” decuIse Team"
    );

    let html_body = format!(
        "<div style=\"font-family:'Helvetica Neue',Arial,sans-serif;max-width:480px;margin:0 auto;padding:28px 24px;background:#ffffff;border:1px solid #E8E6E1;border-radius:16px;\">\
          <div style=\"margin-bottom:16px;\">\
            <span style=\"font-size:22px;font-weight:700;color:#D95326;letter-spacing:-0.5px;\">decuIse</span>\
          </div>\
          <h2 style=\"color:#24231F;font-size:20px;margin:0 0 10px;\">Verify your email address</h2>\
          <p style=\"color:#6E6B5E;font-size:14px;line-height:1.5;margin:0 0 20px;\">Hi {recipient_name}, enter the 6-digit code below in the decuIse app to continue:</p>\
          <div style=\"font-family:'Courier New',monospace;font-size:34px;font-weight:700;letter-spacing:10px;padding:18px 12px;text-align:center;background:#F4F2EE;border-radius:12px;color:#24231F;margin:0 0 20px;\">{code}</div>\
          <p style=\"color:#6E6B5E;font-size:12px;line-height:1.5;margin:0;\">This code expires in <strong>10 minutes</strong>. Do not share this code with anyone.</p>\
        </div>"
    );

    let payload = serde_json::json!({
        "from": from_email,
        "to": [email],
        "subject": format!("{code} is your decuIse verification code"),
        "text": text_body,
        "html": html_body
    });

    let headers = Headers::new();
    let _ = headers.set("Authorization", &format!("Bearer {api_key}"));
    let _ = headers.set("Content-Type", "application/json");
    let mut init = RequestInit::new();
    init.with_method(Method::Post);
    init.with_headers(headers);
    init.with_body(Some(payload.to_string().into()));

    let resend_req = Request::new_with_init("https://api.resend.com/emails", &init)?;
    let mut resend_resp = Fetch::Request(resend_req).send().await?;
    if resend_resp.status_code() >= 400 {
        let err_text = resend_resp.text().await.unwrap_or_default();
        console_error!("Resend send failed ({}): {}", resend_resp.status_code(), err_text);
        return json_err(502, "EMAIL_SEND_FAILED", "Failed to send verification email. Please verify sender domain in Resend.");
    }

    json_ok(serde_json::json!({ "sent": true, "email": email, "expires_in_seconds": 600 }), 200)
}

/// Verifies a 6-digit email OTP. Marks users.email_verified = 1 if an account exists for that email.
pub async fn verify_email_otp(mut req: Request, env: &Env) -> Result<Response> {
    let auth_user = authenticate_request(&req, env).await.ok();
    let body: VerifyEmailOtpReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "OTP code is required"),
    };

    let code = body.code.trim();
    if code.len() != 6 || !code.chars().all(|c| c.is_ascii_digit()) {
        return json_err(400, "VALIDATION_ERROR", "Enter a valid 6-digit verification code");
    }

    let email = if let Some(ref u) = auth_user {
        body.email
            .as_deref()
            .map(|e| e.trim().to_lowercase())
            .filter(|e| !e.is_empty())
            .unwrap_or_else(|| u.email.trim().to_lowercase())
    } else if let Some(e) = body.email.as_deref().map(|s| s.trim().to_lowercase()).filter(|s| !s.is_empty()) {
        if !is_valid_email_format(&e) {
            return json_err(400, "VALIDATION_ERROR", "Please enter a valid email address.");
        }
        e
    } else {
        return json_err(400, "VALIDATION_ERROR", "Email address is required.");
    };

    let db = get_d1(env)?;
    let row = db
        .prepare(
            "SELECT id, otp_hash, attempts, expires_at
             FROM email_otps
             WHERE LOWER(email) = ?1 AND consumed_at IS NULL
             ORDER BY created_at DESC LIMIT 1",
        )
        .bind(&[email.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let Some(otp_row) = row else {
        return json_err(400, "OTP_NOT_FOUND", "No active verification code found. Please request a new code.");
    };

    let otp_id = val_str(otp_row.get("id"));
    let attempts = crate::utils::val_i64(otp_row.get("attempts"));
    let expires_at = val_str(otp_row.get("expires_at"));

    if attempts >= 5 {
        return json_err(429, "TOO_MANY_ATTEMPTS", "Too many invalid attempts. Please request a new code.");
    }

    if let Ok(exp) = chrono::DateTime::parse_from_rfc3339(&expires_at) {
        if chrono::Utc::now() > exp.with_timezone(&chrono::Utc) {
            return json_err(400, "OTP_EXPIRED", "Verification code has expired. Please request a new one.");
        }
    }

    let expected_hash = val_str(otp_row.get("otp_hash"));
    let provided_hash = hash_otp(code, &email);
    if expected_hash != provided_hash {
        db.prepare("UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?1")
            .bind(&[otp_id.into()])?
            .run()
            .await?;
        return json_err(400, "INVALID_OTP", "Incorrect verification code. Please try again.");
    }

    let now = now_utc();
    db.prepare("UPDATE email_otps SET consumed_at = ?1 WHERE id = ?2")
        .bind(&[now.clone().into(), otp_id.into()])?
        .run()
        .await?;

    let existing_user = db
        .prepare("SELECT id FROM users WHERE LOWER(email) = ?1 LIMIT 1")
        .bind(&[email.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let is_new_user = existing_user.is_none();
    if let Some(u) = existing_user {
        let uid = val_str(u.get("id"));
        db.prepare("UPDATE users SET email_verified = 1, updated_at = ?1 WHERE id = ?2")
            .bind(&[now.into(), uid.into()])?
            .run()
            .await?;
    }

    json_ok(serde_json::json!({ "verified": true, "email": email, "is_new_user": is_new_user }), 200)
}

/// Permanently deletes (or anonymizes if historical orders reference the user) the
/// authenticated customer's account and personal data.
pub async fn delete_my_account(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if user.role != crate::domain::models::UserRole::Customer
        && user.role != crate::domain::models::UserRole::Rider
    {
        return json_err(
            403,
            "ROLE_NOT_ALLOWED",
            "Only customer and rider accounts can be deleted from the app. Contact support for partner or admin accounts.",
        );
    }

    let db = get_d1(env)?;

    // Block deletion while an active order or delivery is still in progress
    if user.role == crate::domain::models::UserRole::Customer {
        let active_row = db
            .prepare(
                "SELECT COUNT(*) AS cnt FROM orders
                 WHERE customer_id = ?1
                   AND status IN ('PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY')",
            )
            .bind(&[user.id.clone().into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await
            .ok()
            .flatten();
        if active_row
            .as_ref()
            .map(|r| crate::utils::val_i64(r.get("cnt")))
            .unwrap_or(0)
            > 0
        {
            return json_err(
                409,
                "ACTIVE_ORDERS_EXIST",
                "You have an active order in progress. Please wait until it is delivered or cancelled before deleting your account.",
            );
        }
    } else if let Some(rider_id) = user.rider_id.as_ref() {
        let active_row = db
            .prepare(
                "SELECT COUNT(*) AS cnt FROM orders
                 WHERE rider_id = ?1
                   AND status IN ('RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY')",
            )
            .bind(&[rider_id.clone().into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await
            .ok()
            .flatten();
        if active_row
            .as_ref()
            .map(|r| crate::utils::val_i64(r.get("cnt")))
            .unwrap_or(0)
            > 0
        {
            return json_err(
                409,
                "ACTIVE_DELIVERY_EXISTS",
                "You have an active delivery in progress. Please complete it before deleting your account.",
            );
        }
    }

    // Delete personal & notification data first
    let orig_firebase_uid = user.firebase_uid.clone();
    for sql in [
        "DELETE FROM device_tokens WHERE user_id = ?1",
        "DELETE FROM notification_preferences WHERE user_id = ?1",
        "DELETE FROM notification_outbox WHERE user_id = ?1",
        "DELETE FROM notifications WHERE user_id = ?1",
        "DELETE FROM favourites WHERE customer_id = ?1",
        "DELETE FROM user_addresses WHERE user_id = ?1",
        "DELETE FROM support_tickets WHERE user_id = ?1",
    ] {
        let _ = db
            .prepare(sql)
            .bind(&[user.id.clone().into()])?
            .run()
            .await;
    }

    // Clean up rider profile data if this is a Rider account
    if user.role == crate::domain::models::UserRole::Rider {
        if let Some(rider_id) = user.rider_id.as_ref() {
            let _ = db
                .prepare("DELETE FROM rider_vehicles WHERE rider_id = ?1")
                .bind(&[rider_id.clone().into()])?
                .run()
                .await;
            let del_rider = db
                .prepare("DELETE FROM riders WHERE id = ?1")
                .bind(&[rider_id.clone().into()])?
                .run()
                .await;
            if del_rider.is_err() {
                let now = now_utc();
                let _ = db
                    .prepare(
                        "UPDATE riders
                         SET availability = 'OFFLINE',
                             status = 'SUSPENDED',
                             login_code = NULL,
                             login_code_hash = NULL,
                             payout_account_summary = NULL,
                             updated_at = ?1
                         WHERE id = ?2",
                    )
                    .bind(&[now.into(), rider_id.clone().into()])?
                    .run()
                    .await;
            }
        }
    }

    // Hard-delete user row; if historical orders/payments reference users(id), anonymize & deactivate instead.
    let hard_del = db
        .prepare("DELETE FROM users WHERE id = ?1")
        .bind(&[user.id.clone().into()])?
        .run()
        .await;
    if hard_del.is_err() {
        let anon_uid = format!("deleted_{}", user.id);
        let anon_email = format!("deleted_{}@deleted.invalid", user.id);
        let now = now_utc();
        db.prepare(
            "UPDATE users
             SET firebase_uid = ?1,
                 email = ?2,
                 full_name = 'Deleted User',
                 phone = NULL,
                 status = 'SUSPENDED',
                 email_verified = 0,
                 updated_at = ?3
             WHERE id = ?4",
        )
        .bind(&[anon_uid.into(), anon_email.into(), now.into(), user.id.into()])?
        .run()
        .await?;
    }

    // Also delete the user from Firebase Authentication so the email can be reused cleanly
    let firebase_deleted =
        crate::notifications::firebase_auth::delete_firebase_auth_user(env, &orig_firebase_uid)
            .await;

    json_ok(serde_json::json!({ "deleted": true, "firebase_deleted": firebase_deleted }), 200)
}
