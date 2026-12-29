use crate::domain::models::{ApiMeta, ApiResponse};
use hmac::{Hmac, Mac};
use serde::Serialize;
use sha2::Sha256;
use worker::*;

type HmacSha256 = Hmac<Sha256>;

pub fn now_utc() -> String {
    chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string()
}

pub fn new_id(prefix: &str) -> String {
    format!("{}_{}", prefix, uuid::Uuid::new_v4().simple())
}

pub fn json_ok<T: Serialize>(data: T, status: u16) -> Result<Response> {
    let body = serde_json::to_string(&ApiResponse::ok(data))
        .map_err(|e| Error::RustError(e.to_string()))?;
    Response::ok(body).map(|r| r.with_status(status))
}

pub fn json_ok_meta<T: Serialize>(data: T, meta: ApiMeta, status: u16) -> Result<Response> {
    let body = serde_json::to_string(&ApiResponse::ok_with_meta(data, meta))
        .map_err(|e| Error::RustError(e.to_string()))?;
    Response::ok(body).map(|r| r.with_status(status))
}

pub fn json_err(status: u16, code: &str, message: &str) -> Result<Response> {
    let body = serde_json::to_string(&ApiResponse::<serde_json::Value>::err(code, message))
        .map_err(|e| Error::RustError(e.to_string()))?;
    Response::ok(body).map(|r| r.with_status(status))
}

pub fn apply_cors(resp: Response, req: &Request, env: &Env) -> Result<Response> {
    let origin = req.headers().get("Origin").ok().flatten().unwrap_or_default();
    apply_cors_with_origin(resp, &origin, env)
}

pub fn apply_cors_with_origin(mut resp: Response, origin: &str, env: &Env) -> Result<Response> {
    let allowed = env
        .var("CORS_ALLOWED_ORIGINS")
        .map(|v| v.to_string())
        .unwrap_or_default();

    let allow_origin = if allowed == "*" {
        if !origin.is_empty() { origin.to_string() } else { "*".to_string() }
    } else if !origin.is_empty() && allowed.split(',').any(|o| o.trim() == origin) {
        origin.to_string()
    } else {
        allowed.split(',').next().unwrap_or("").trim().to_string()
    };

    let headers = resp.headers_mut();
    if !allow_origin.is_empty() {
        headers.set("Access-Control-Allow-Origin", &allow_origin)?;
        if allow_origin != "*" {
            headers.set("Access-Control-Allow-Credentials", "true")?;
        }
    }
    headers.set("Vary", "Origin")?;
    headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")?;
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, Idempotency-Key, X-Webhook-Signature, X-OwnPay-Signature")?;
    headers.set("X-Content-Type-Options", "nosniff")?;
    if headers.get("Content-Type").ok().flatten().is_none() {
        headers.set("Content-Type", "application/json")?;
    }
    Ok(resp)
}

pub fn verify_hmac_sha256(secret: &str, payload: &[u8], signature_hex: &str) -> bool {
    let Ok(mut mac) = HmacSha256::new_from_slice(secret.as_bytes()) else {
        return false;
    };
    mac.update(payload);
    let Ok(sig_bytes) = hex::decode(signature_hex.trim()) else {
        return false;
    };
    mac.verify_slice(&sig_bytes).is_ok()
}

pub fn get_d1(env: &Env) -> Result<D1Database> {
    env.d1("DB")
}

pub fn val_str(v: Option<&serde_json::Value>) -> String {
    v.and_then(|x| x.as_str()).unwrap_or_default().to_string()
}

pub fn val_opt_str(v: Option<&serde_json::Value>) -> Option<String> {
    v.and_then(|x| x.as_str()).map(|s| s.to_string())
}

pub fn val_i64(v: Option<&serde_json::Value>) -> i64 {
    v.and_then(|x| x.as_i64()).unwrap_or(0)
}

pub fn val_f64(v: Option<&serde_json::Value>) -> f64 {
    v.and_then(|x| x.as_f64()).unwrap_or(0.0)
}

pub fn val_bool(v: Option<&serde_json::Value>) -> bool {
    v.and_then(|x| x.as_i64()).map(|n| n != 0).unwrap_or(false)
}

/// Cloudflare D1 JS bindings reject `BigInt` (`i64`); convert integers to `f64` (JS `number`).
pub fn d1_int(v: i64) -> f64 {
    v as f64
}

/// Bind optional strings as SQL `NULL` when `None` or empty so nullable foreign keys succeed.
pub fn d1_opt_str(v: Option<&str>) -> worker::wasm_bindgen::JsValue {
    match v {
        Some(s) if !s.trim().is_empty() => worker::wasm_bindgen::JsValue::from_str(s),
        _ => worker::wasm_bindgen::JsValue::NULL,
    }
}
