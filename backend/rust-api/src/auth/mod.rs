use crate::domain::models::{AuthenticatedUser, UserRole};
use crate::utils::{get_d1, val_bool, val_i64, val_opt_str, val_str};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use hmac::{Hmac, Mac};
use rsa::pkcs1v15::{Signature as RsaSignature, VerifyingKey as RsaVerifyingKey};
use rsa::signature::Verifier;
use rsa::{BigUint, RsaPublicKey};
use serde::Deserialize;
use sha2::Sha256;
use std::collections::HashMap;
use worker::*;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Deserialize)]
struct JwtHeader {
    pub alg: Option<String>,
    pub kid: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GoogleJwk {
    pub kid: String,
    pub n: String,
    pub e: String,
}

#[derive(Debug, Deserialize)]
struct GoogleJwks {
    pub keys: Vec<GoogleJwk>,
}

#[derive(Debug, Deserialize)]
struct FirebaseJwtClaims {
    pub sub: String,
    pub email: Option<String>,
    pub email_verified: Option<bool>,
    pub aud: Option<String>,
    pub iss: Option<String>,
    pub exp: Option<i64>,
}

fn extract_bearer_or_cookie(req: &Request) -> Option<String> {
    if let Ok(Some(auth_header)) = req.headers().get("Authorization") {
        if let Some(t) = auth_header.strip_prefix("Bearer ").map(str::trim).filter(|t| !t.is_empty()) {
            return Some(t.to_string());
        }
    }
    if let Ok(Some(cookie_header)) = req.headers().get("Cookie") {
        for part in cookie_header.split(';') {
            let trimmed = part.trim();
            if let Some(val) = trimmed.strip_prefix("decuise_partner_session=") {
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
            if let Some(val) = trimmed.strip_prefix("decuise_rider_session=") {
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

/// Extracts and verifies the Bearer token or HttpOnly session cookie, then resolves
/// the authoritative user record from D1. Never trusts frontend-supplied role claims.
pub async fn authenticate_request(req: &Request, env: &Env) -> std::result::Result<AuthenticatedUser, (u16, &'static str, String)> {
    let token = extract_bearer_or_cookie(req)
        .ok_or((401, "UNAUTHORIZED", "Missing authentication token".to_string()))?;

    let is_rider_session = token.starts_with("rider:");
    let (firebase_uid, _token_email, _token_verified) = if token.starts_with("partner:") {
        verify_partner_session_token(&token, env).await?
    } else if is_rider_session {
        verify_rider_session_token(&token, env).await?
    } else {
        verify_firebase_or_dev_token(&token, env).await?
    };

    let db = get_d1(env).map_err(|e| (500, "DB_ERROR", e.to_string()))?;
    let stmt = db
        .prepare("SELECT id, firebase_uid, email, phone, full_name, role, status, email_verified FROM users WHERE firebase_uid = ?1 LIMIT 1")
        .bind(&[firebase_uid.clone().into()])
        .map_err(|e| (500, "DB_ERROR", e.to_string()))?;

    let row = stmt
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .map_err(|e| (500, "DB_ERROR", e.to_string()))?
        .ok_or((401, "USER_NOT_REGISTERED", "Authenticated Firebase account is not registered in DECuise".to_string()))?;

    let status = val_str(row.get("status"));
    if status != "ACTIVE" {
        return Err((403, "ACCOUNT_INACTIVE", format!("Account status is {status}")));
    }

    let role_str = val_str(row.get("role"));
    let role = if is_rider_session {
        UserRole::Rider
    } else {
        UserRole::from_db(&role_str)
            .ok_or((403, "INVALID_ROLE", format!("Unsupported role: {role_str}")))?
    };
    let user_id = val_str(row.get("id"));

    let mut restaurant_id = None;
    if role.is_restaurant() {
        let r_stmt = db
            .prepare("SELECT restaurant_id FROM restaurant_users WHERE user_id = ?1 AND is_active = 1 LIMIT 1")
            .bind(&[user_id.clone().into()])
            .map_err(|e| (500, "DB_ERROR", e.to_string()))?;
        if let Ok(Some(r_row)) = r_stmt.first::<HashMap<String, serde_json::Value>>(None).await {
            restaurant_id = val_opt_str(r_row.get("restaurant_id"));
        }
    }

    let mut rider_id = None;
    if role == UserRole::Rider {
        let rd_stmt = db
            .prepare("SELECT id, status, approval_status FROM riders WHERE user_id = ?1 LIMIT 1")
            .bind(&[user_id.clone().into()])
            .map_err(|e| (500, "DB_ERROR", e.to_string()))?;
        let rd_row = rd_stmt
            .first::<HashMap<String, serde_json::Value>>(None)
            .await
            .map_err(|e| (500, "DB_ERROR", e.to_string()))?
            .ok_or((403, "NO_RIDER", "Rider profile not found".to_string()))?;
        if val_str(rd_row.get("approval_status")) != "APPROVED" || val_str(rd_row.get("status")) != "ACTIVE" {
            return Err((403, "ACCOUNT_INACTIVE", "Rider account is pending approval or suspended".to_string()));
        }
        rider_id = val_opt_str(rd_row.get("id"));
    }

    let mut admin_permissions = Vec::new();
    if role.is_admin() {
        if role == UserRole::SuperAdmin {
            admin_permissions.push("*".to_string());
        } else {
            let p_stmt = db
                .prepare("SELECT rp.permission FROM role_permissions rp JOIN admin_roles ar ON rp.role_id = ar.id WHERE ar.code = ?1")
                .bind(&[role.as_str().into()])
                .map_err(|e| (500, "DB_ERROR", e.to_string()))?;
            if let Ok(res) = p_stmt.all().await {
                if let Ok(rows) = res.results::<HashMap<String, serde_json::Value>>() {
                    for p in rows {
                        let perm = val_str(p.get("permission"));
                        if !perm.is_empty() {
                            admin_permissions.push(perm);
                        }
                    }
                }
            }
        }
    }

    Ok(AuthenticatedUser {
        id: user_id,
        firebase_uid,
        email: val_str(row.get("email")),
        full_name: val_str(row.get("full_name")),
        phone: val_opt_str(row.get("phone")),
        role,
        status,
        email_verified: val_bool(row.get("email_verified")),
        restaurant_id,
        rider_id,
        admin_permissions,
    })
}

fn require_session_secret(var_name: &str, env: &Env) -> std::result::Result<String, (u16, &'static str, String)> {
    if let Ok(val) = env.var(var_name) {
        let s = val.to_string();
        if !s.trim().is_empty() {
            return Ok(s);
        }
    }
    let is_dev = env
        .var("ENVIRONMENT")
        .map(|v| v.to_string() == "development")
        .unwrap_or(false);
    if is_dev {
        return Ok(format!("dev-only-{var_name}"));
    }
    Err((500, "SERVER_CONFIG_ERROR", format!("Missing required secret: {var_name}")))
}

fn hmac_sign_hex(secret: &str, payload: &str) -> std::result::Result<String, (u16, &'static str, String)> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|_| (500, "CRYPTO_ERROR", "Invalid HMAC key".to_string()))?;
    mac.update(payload.as_bytes());
    Ok(hex::encode(mac.finalize().into_bytes()))
}

fn hmac_verify_hex(secret: &str, payload: &str, sig_hex: &str) -> bool {
    let Ok(sig_bytes) = hex::decode(sig_hex) else {
        return false;
    };
    let Ok(mut mac) = HmacSha256::new_from_slice(secret.as_bytes()) else {
        return false;
    };
    mac.update(payload.as_bytes());
    mac.verify_slice(&sig_bytes).is_ok()
}

pub fn issue_partner_session_token(user_id: &str, login_code_hash: &str, env: &Env) -> std::result::Result<String, (u16, &'static str, String)> {
    let secret = require_session_secret("PARTNER_SESSION_SECRET", env)?;
    let exp = (js_sys::Date::now() / 1000.0) as i64 + 7 * 24 * 3600;
    let payload = format!("partner:{user_id}:{login_code_hash}:{exp}");
    let sig = hmac_sign_hex(&secret, &payload)?;
    Ok(format!("partner:{user_id}:{exp}:{sig}"))
}

async fn verify_partner_session_token(
    token: &str,
    env: &Env,
) -> std::result::Result<(String, Option<String>, bool), (u16, &'static str, String)> {
    let parts: Vec<&str> = token.split(':').collect();
    if parts.len() != 4 || parts[0] != "partner" {
        return Err((401, "INVALID_TOKEN", "Malformed partner session token".to_string()));
    }
    let user_id = parts[1];
    let exp: i64 = parts[2]
        .parse()
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid partner token expiry".to_string()))?;
    let sig = parts[3];

    let now = (js_sys::Date::now() / 1000.0) as i64;
    if exp < now {
        return Err((401, "TOKEN_EXPIRED", "Partner session expired. Please sign in again.".to_string()));
    }

    let db = get_d1(env).map_err(|e| (500, "DB_ERROR", e.to_string()))?;
    let row = db
        .prepare(
            "SELECT u.firebase_uid, u.email, ru.login_code_hash, ru.is_active, r.status AS rest_status, r.agreement_status
             FROM users u
             JOIN restaurant_users ru ON ru.user_id = u.id
             JOIN restaurants r ON r.id = ru.restaurant_id
             WHERE u.id = ?1 LIMIT 1",
        )
        .bind(&[user_id.into()])
        .map_err(|e| (500, "DB_ERROR", e.to_string()))?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .map_err(|e| (500, "DB_ERROR", e.to_string()))?
        .ok_or((401, "INVALID_TOKEN", "Partner account not found".to_string()))?;

    if val_i64(row.get("is_active")) != 1
        || val_str(row.get("rest_status")) != "ACTIVE"
        || val_str(row.get("agreement_status")) != "APPROVED"
    {
        return Err((403, "ACCOUNT_INACTIVE", "Restaurant partner account is suspended or not approved".to_string()));
    }

    let login_code_hash = val_str(row.get("login_code_hash"));
    let secret = require_session_secret("PARTNER_SESSION_SECRET", env)?;
    let payload = format!("partner:{user_id}:{login_code_hash}:{exp}");
    if !hmac_verify_hex(&secret, &payload, sig) {
        return Err((401, "INVALID_TOKEN", "Partner session revoked or invalid".to_string()));
    }

    Ok((
        val_str(row.get("firebase_uid")),
        val_opt_str(row.get("email")),
        true,
    ))
}

pub fn issue_rider_session_token(user_id: &str, login_code_hash: &str, env: &Env) -> std::result::Result<String, (u16, &'static str, String)> {
    let secret = require_session_secret("RIDER_SESSION_SECRET", env)?;
    let exp = (js_sys::Date::now() / 1000.0) as i64 + 7 * 24 * 3600;
    let payload = format!("rider:{user_id}:{login_code_hash}:{exp}");
    let sig = hmac_sign_hex(&secret, &payload)?;
    Ok(format!("rider:{user_id}:{exp}:{sig}"))
}

async fn verify_rider_session_token(
    token: &str,
    env: &Env,
) -> std::result::Result<(String, Option<String>, bool), (u16, &'static str, String)> {
    let parts: Vec<&str> = token.split(':').collect();
    if parts.len() != 4 || parts[0] != "rider" {
        return Err((401, "INVALID_TOKEN", "Malformed rider session token".to_string()));
    }
    let user_id = parts[1];
    let exp: i64 = parts[2]
        .parse()
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid rider token expiry".to_string()))?;
    let sig = parts[3];

    let now = (js_sys::Date::now() / 1000.0) as i64;
    if exp < now {
        return Err((401, "TOKEN_EXPIRED", "Rider session expired. Please sign in again.".to_string()));
    }

    let db = get_d1(env).map_err(|e| (500, "DB_ERROR", e.to_string()))?;
    let row = db
        .prepare(
            "SELECT u.firebase_uid, u.email, r.login_code_hash, r.status, r.approval_status
             FROM users u
             JOIN riders r ON r.user_id = u.id
             WHERE u.id = ?1 LIMIT 1",
        )
        .bind(&[user_id.into()])
        .map_err(|e| (500, "DB_ERROR", e.to_string()))?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .map_err(|e| (500, "DB_ERROR", e.to_string()))?
        .ok_or((401, "INVALID_TOKEN", "Rider account not found".to_string()))?;

    if val_str(row.get("approval_status")) != "APPROVED" || val_str(row.get("status")) != "ACTIVE" {
        return Err((403, "ACCOUNT_INACTIVE", "Rider account is pending approval or suspended".to_string()));
    }

    let login_code_hash = val_str(row.get("login_code_hash"));
    let secret = require_session_secret("RIDER_SESSION_SECRET", env)?;
    let payload = format!("rider:{user_id}:{login_code_hash}:{exp}");
    if !hmac_verify_hex(&secret, &payload, sig) {
        return Err((401, "INVALID_TOKEN", "Rider session revoked or invalid".to_string()));
    }

    Ok((
        val_str(row.get("firebase_uid")),
        val_opt_str(row.get("email")),
        true,
    ))
}

pub fn issue_ws_ticket(user_id: &str, channel: &str, env: &Env) -> std::result::Result<String, (u16, &'static str, String)> {
    let secret = require_session_secret("WS_TICKET_SECRET", env)?;
    let exp = (js_sys::Date::now() / 1000.0) as i64 + 60;
    let payload = format!("ws:{user_id}:{channel}:{exp}");
    let sig = hmac_sign_hex(&secret, &payload)?;
    let channel_b64 = URL_SAFE_NO_PAD.encode(channel.as_bytes());
    Ok(format!("{user_id}.{channel_b64}.{exp}.{sig}"))
}

pub fn verify_ws_ticket(ticket: &str, expected_channel: &str, env: &Env) -> std::result::Result<String, (u16, &'static str, String)> {
    let parts: Vec<&str> = ticket.split('.').collect();
    if parts.len() != 4 {
        return Err((401, "INVALID_WS_TICKET", "Malformed WebSocket ticket".to_string()));
    }
    let user_id = parts[0];
    let channel_bytes = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|_| (401, "INVALID_WS_TICKET", "Invalid WebSocket ticket channel".to_string()))?;
    let channel = String::from_utf8(channel_bytes)
        .map_err(|_| (401, "INVALID_WS_TICKET", "Invalid WebSocket ticket encoding".to_string()))?;
    if channel != expected_channel {
        return Err((403, "FORBIDDEN", "WebSocket ticket channel mismatch".to_string()));
    }
    let exp: i64 = parts[2]
        .parse()
        .map_err(|_| (401, "INVALID_WS_TICKET", "Invalid WebSocket ticket expiry".to_string()))?;
    let now = (js_sys::Date::now() / 1000.0) as i64;
    if exp < now {
        return Err((401, "TOKEN_EXPIRED", "WebSocket ticket expired".to_string()));
    }
    let secret = require_session_secret("WS_TICKET_SECRET", env)?;
    let payload = format!("ws:{user_id}:{channel}:{exp}");
    if !hmac_verify_hex(&secret, &payload, parts[3]) {
        return Err((401, "INVALID_WS_TICKET", "Invalid WebSocket ticket signature".to_string()));
    }
    Ok(user_id.to_string())
}

async fn fetch_firebase_jwks() -> std::result::Result<GoogleJwks, (u16, &'static str, String)> {
    const JWKS_URL: &str = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
    let cache = Cache::default();
    if let Ok(Some(mut cached)) = cache.get(JWKS_URL, false).await {
        if let Ok(jwks) = cached.json::<GoogleJwks>().await {
            return Ok(jwks);
        }
    }

    let req = Request::new(JWKS_URL, Method::Get)
        .map_err(|e| (500, "JWKS_FETCH_ERROR", e.to_string()))?;
    let mut resp = Fetch::Request(req)
        .send()
        .await
        .map_err(|e| (502, "JWKS_FETCH_ERROR", e.to_string()))?;
    if resp.status_code() != 200 {
        return Err((502, "JWKS_FETCH_ERROR", format!("Google JWKS returned {}", resp.status_code())));
    }
    let body_text = resp.text().await.map_err(|e| (502, "JWKS_FETCH_ERROR", e.to_string()))?;
    let jwks: GoogleJwks = serde_json::from_str(&body_text)
        .map_err(|e| (502, "JWKS_PARSE_ERROR", e.to_string()))?;

    let headers = Headers::new();
    let _ = headers.set("Content-Type", "application/json");
    let _ = headers.set("Cache-Control", "public, max-age=3600");
    if let Ok(cache_resp) = Response::ok(body_text).map(|r| r.with_headers(headers)) {
        let _ = cache.put(JWKS_URL, cache_resp).await;
    }

    Ok(jwks)
}

pub async fn verify_firebase_or_dev_token(
    token: &str,
    env: &Env,
) -> std::result::Result<(String, Option<String>, bool), (u16, &'static str, String)> {
    let environment = env
        .var("ENVIRONMENT")
        .map(|v| v.to_string())
        .unwrap_or_else(|_| "production".to_string());

    if environment == "development" {
        if let Some(dev_uid) = token.strip_prefix("dev:") {
            if !dev_uid.is_empty() {
                return Ok((dev_uid.to_string(), None, true));
            }
        }
    }

    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return Err((401, "INVALID_TOKEN", "Malformed JWT token".to_string()));
    }

    let header_bytes = URL_SAFE_NO_PAD
        .decode(parts[0])
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid JWT header encoding".to_string()))?;
    let header: JwtHeader = serde_json::from_slice(&header_bytes)
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid JWT header".to_string()))?;
    if header.alg.as_deref() != Some("RS256") {
        return Err((401, "INVALID_TOKEN", "Unsupported JWT algorithm".to_string()));
    }
    let kid = header
        .kid
        .filter(|k| !k.is_empty())
        .ok_or((401, "INVALID_TOKEN", "Missing JWT kid header".to_string()))?;

    let jwks = fetch_firebase_jwks().await?;
    let jwk = jwks
        .keys
        .into_iter()
        .find(|k| k.kid == kid)
        .ok_or((401, "INVALID_TOKEN", "Unknown Firebase signing key".to_string()))?;

    let n_bytes = URL_SAFE_NO_PAD
        .decode(&jwk.n)
        .map_err(|_| (502, "JWKS_PARSE_ERROR", "Invalid JWK modulus".to_string()))?;
    let e_bytes = URL_SAFE_NO_PAD
        .decode(&jwk.e)
        .map_err(|_| (502, "JWKS_PARSE_ERROR", "Invalid JWK exponent".to_string()))?;
    let pub_key = RsaPublicKey::new(BigUint::from_bytes_be(&n_bytes), BigUint::from_bytes_be(&e_bytes))
        .map_err(|_| (502, "JWKS_PARSE_ERROR", "Invalid RSA public key".to_string()))?;
    let verifying_key = RsaVerifyingKey::<Sha256>::new(pub_key);

    let sig_bytes = URL_SAFE_NO_PAD
        .decode(parts[2])
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid JWT signature encoding".to_string()))?;
    let signature = RsaSignature::try_from(sig_bytes.as_slice())
        .map_err(|_| (401, "INVALID_TOKEN", "Malformed RSA signature".to_string()))?;
    let signing_input = format!("{}.{}", parts[0], parts[1]);
    verifying_key
        .verify(signing_input.as_bytes(), &signature)
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid Firebase JWT signature".to_string()))?;

    let payload_bytes = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid JWT payload encoding".to_string()))?;

    let claims: FirebaseJwtClaims = serde_json::from_slice(&payload_bytes)
        .map_err(|_| (401, "INVALID_TOKEN", "Invalid JWT claims".to_string()))?;

    let now = (js_sys::Date::now() / 1000.0) as i64;
    let exp = claims.exp.ok_or((401, "INVALID_TOKEN", "Missing token expiration claim".to_string()))?;
    if exp < now {
        return Err((401, "TOKEN_EXPIRED", "Firebase ID token has expired".to_string()));
    }

    let pid = env
        .var("FIREBASE_PROJECT_ID")
        .map(|v| v.to_string())
        .unwrap_or_default();
    if pid.is_empty() || pid.starts_with("your-") {
        return Err((500, "SERVER_CONFIG_ERROR", "FIREBASE_PROJECT_ID is not configured".to_string()));
    }
    if claims.aud.as_deref() != Some(pid.as_str()) {
        return Err((401, "INVALID_AUDIENCE", "Firebase token audience mismatch".to_string()));
    }
    let expected_iss = format!("https://securetoken.google.com/{pid}");
    if claims.iss.as_deref() != Some(expected_iss.as_str()) {
        return Err((401, "INVALID_ISSUER", "Firebase token issuer mismatch".to_string()));
    }

    if claims.sub.is_empty() {
        return Err((401, "INVALID_TOKEN", "Missing subject claim".to_string()));
    }

    Ok((claims.sub, claims.email, claims.email_verified.unwrap_or(false)))
}

pub fn require_role(user: &AuthenticatedUser, allowed: &[UserRole]) -> std::result::Result<(), (u16, &'static str, String)> {
    if allowed.contains(&user.role) {
        Ok(())
    } else {
        Err((403, "FORBIDDEN", format!("Role {} does not have access to this resource", user.role.as_str())))
    }
}

pub fn require_admin(user: &AuthenticatedUser) -> std::result::Result<(), (u16, &'static str, String)> {
    if user.role.is_admin() {
        Ok(())
    } else {
        Err((403, "FORBIDDEN", "Administrator privileges required".to_string()))
    }
}

pub fn require_permission(user: &AuthenticatedUser, perm: &str) -> std::result::Result<(), (u16, &'static str, String)> {
    require_admin(user)?;
    if user.role == UserRole::SuperAdmin
        || user.admin_permissions.iter().any(|p| p == "*" || p == perm)
    {
        Ok(())
    } else {
        Err((403, "FORBIDDEN", format!("Missing required permission: {perm}")))
    }
}
