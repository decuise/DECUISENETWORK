use crate::auth::{authenticate_request, require_admin};
use crate::domain::models::PlatformSettings;
use crate::routes::admin::write_audit;
use crate::utils::{d1_int, get_d1, json_err, json_ok, new_id, now_utc, val_i64, val_str, verify_hmac_sha256};
use serde::Deserialize;
use std::collections::HashMap;
use worker::*;

async fn load_settings(db: &D1Database) -> PlatformSettings {
    db.prepare("SELECT value_json FROM platform_settings WHERE key = 'config' LIMIT 1")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .ok()
        .flatten()
        .and_then(|r| serde_json::from_str(&val_str(r.get("value_json"))).ok())
        .unwrap_or_default()
}

pub async fn get_public_payment_config(_req: Request, env: &Env) -> Result<Response> {
    let db = get_d1(env)?;
    let cfg = load_settings(&db).await;
    json_ok(
        serde_json::json!({
            "currency": cfg.currency,
            "cod_enabled": cfg.cod_enabled,
            "cod_max_order_minor": cfg.cod_max_order_minor,
            "upi_enabled": cfg.upi_enabled,
            "upi_id": cfg.upi_id,
            "upi_payee_name": cfg.upi_payee_name,
            "ownpay_enabled": cfg.ownpay_enabled && !cfg.ownpay_base_url.trim().is_empty(),
        }),
        200,
    )
}

#[derive(Deserialize)]
pub struct InitiatePaymentReq {
    pub order_id: String,
    pub idempotency_key: Option<String>,
    pub upi_reference: Option<String>,
    pub redirect_url: Option<String>,
    pub cancel_url: Option<String>,
}

#[derive(Deserialize)]
pub struct VerifyPaymentReq {
    pub payment_id: String,
    pub provider_reference: String,
    pub simulate_outcome: Option<String>, // "PAID" | "FAILED" in sandbox mode
}

#[derive(Deserialize)]
pub struct RefundReq {
    pub payment_id: String,
    pub amount_minor: i64,
    pub reason: String,
}

pub async fn initiate_payment(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: InitiatePaymentReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid payment initiation payload"),
    };
    let idem = body.idempotency_key.unwrap_or_else(|| new_id("pay_idem"));

    let db = get_d1(env)?;
    if let Some(existing) = db
        .prepare(
            "SELECT p.* FROM payments p
             JOIN orders o ON o.id = p.order_id
             WHERE p.idempotency_key = ?1 AND o.customer_id = ?2 LIMIT 1",
        )
        .bind(&[idem.clone().into(), user.id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
    {
        return json_ok(existing, 200);
    }

    let order = db
        .prepare("SELECT id, customer_id, total_minor, currency, payment_method, payment_status, status FROM orders WHERE id = ?1 AND customer_id = ?2 LIMIT 1")
        .bind(&[body.order_id.clone().into(), user.id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(order_row) = order else {
        return json_err(404, "ORDER_NOT_FOUND", "Order not found");
    };
    let ord_status = val_str(order_row.get("status"));
    let pay_status = val_str(order_row.get("payment_status"));
    if ord_status == "CANCELLED" {
        return json_err(400, "ORDER_CANCELLED", "Cannot initiate payment for a cancelled order");
    }
    if pay_status == "PAID" {
        return json_err(400, "ALREADY_PAID", "Order is already paid");
    }

    let mode = env
        .var("PAYMENT_GATEWAY_MODE")
        .map(|v| v.to_string())
        .unwrap_or_else(|_| "production".to_string());
    let settings = load_settings(&db).await;
    let payment_id = new_id("pay");
    let now = now_utc();
    let amount_minor = val_i64(order_row.get("total_minor"));
    let method = val_str(order_row.get("payment_method"));
    let currency = val_str(order_row.get("currency"));
    let amount_major = format!("{:.2}", (amount_minor as f64) / 100.0);

    let mut provider = format!("decuise-{mode}");
    let mut provider_ref = body.upi_reference.clone().unwrap_or_default();
    let mut checkout_url: Option<String> = None;
    let mut upi_intent_url: Option<String> = None;

    if method == "CASH_ON_DELIVERY" {
        provider = "cod".to_string();
    } else if method == "ONLINE_WALLET" && settings.upi_enabled {
        provider = "upi-direct".to_string();
        if !settings.upi_id.trim().is_empty() {
            upi_intent_url = Some(format!(
                "upi://pay?pa={}&pn={}&am={}&cu={}&tn=DECuise%20Order",
                settings.upi_id.trim(),
                settings.upi_payee_name.trim().replace(' ', "%20"),
                amount_major,
                currency
            ));
        }
    } else if method == "ONLINE_CARD"
        && settings.ownpay_enabled
        && !settings.ownpay_base_url.trim().is_empty()
        && !settings.ownpay_api_key.trim().is_empty()
    {
        provider = "ownpay".to_string();
        let base = settings.ownpay_base_url.trim_end_matches('/');
        let mut payload = serde_json::json!({
            "amount": amount_major,
            "currency": currency,
            "reference": payment_id,
            "customer_email": user.email,
            "customer_name": user.full_name,
            "redirect_url": body.redirect_url.unwrap_or_default(),
            "cancel_url": body.cancel_url.unwrap_or_default(),
        });
        if !settings.ownpay_gateway.trim().is_empty() {
            payload["gateway"] = serde_json::Value::String(settings.ownpay_gateway.trim().to_string());
        }

        let headers = Headers::new();
        headers.set("Content-Type", "application/json")?;
        headers.set("Authorization", &format!("Bearer {}", settings.ownpay_api_key.trim()))?;
        let mut init = RequestInit::new();
        init.with_method(Method::Post)
            .with_headers(headers)
            .with_body(Some(wasm_bindgen::JsValue::from_str(&payload.to_string())));

        if let Ok(req_out) = Request::new_with_init(&format!("{base}/api/v1/payments"), &init) {
            if let Ok(mut resp) = Fetch::Request(req_out).send().await {
                if let Ok(json_resp) = resp.json::<serde_json::Value>().await {
                    let data = json_resp.get("data").unwrap_or(&json_resp);
                    if let Some(url) = data
                        .get("checkout_url")
                        .or_else(|| data.get("payment_url"))
                        .or_else(|| data.get("url"))
                        .and_then(|v| v.as_str())
                    {
                        checkout_url = Some(url.to_string());
                    }
                    if let Some(ext_id) = data
                        .get("id")
                        .or_else(|| data.get("payment_intent_id"))
                        .and_then(|v| v.as_str())
                    {
                        provider_ref = ext_id.to_string();
                    }
                }
            }
        }
    }

    db.prepare(
        "INSERT INTO payments (id, order_id, customer_id, amount_minor, currency, method, status, provider, provider_reference, idempotency_key, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'PENDING', ?7, ?8, ?9, ?10, ?10)"
    )
    .bind(&[
        payment_id.clone().into(),
        body.order_id.into(),
        user.id.into(),
        d1_int(amount_minor).into(),
        currency.clone().into(),
        method.into(),
        provider.clone().into(),
        provider_ref.clone().into(),
        idem.into(),
        now.into(),
    ])?
    .run()
    .await?;

    json_ok(
        serde_json::json!({
            "payment_id": payment_id,
            "amount_minor": amount_minor,
            "currency": currency,
            "status": "PENDING",
            "provider": provider,
            "provider_reference": provider_ref,
            "gateway_mode": mode,
            "checkout_url": checkout_url,
            "upi_id": if settings.upi_enabled { Some(settings.upi_id) } else { None },
            "upi_payee_name": if settings.upi_enabled { Some(settings.upi_payee_name) } else { None },
            "upi_intent_url": upi_intent_url,
            "client_secret": if mode == "sandbox" { Some(format!("sandbox_secret_{payment_id}")) } else { None }
        }),
        201,
    )
}

/// Verifies payment outcome via gateway (or sandbox gateway simulation).
/// Never trusts raw frontend status claims in production mode.
pub async fn verify_payment(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: VerifyPaymentReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid verify payload"),
    };

    let db = get_d1(env)?;
    let pay = db
        .prepare("SELECT id, order_id, customer_id, status FROM payments WHERE id = ?1 AND customer_id = ?2 LIMIT 1")
        .bind(&[body.payment_id.clone().into(), user.id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(pay_row) = pay else {
        return json_err(404, "PAYMENT_NOT_FOUND", "Payment record not found");
    };

    let environment = env
        .var("ENVIRONMENT")
        .map(|v| v.to_string())
        .unwrap_or_else(|_| "production".to_string());
    let mode = env
        .var("PAYMENT_GATEWAY_MODE")
        .map(|v| v.to_string())
        .unwrap_or_else(|_| "production".to_string());
    if environment != "development" || mode != "sandbox" {
        return json_err(400, "USE_WEBHOOK", "Production payments must be confirmed by gateway webhook or rider verification");
    }

    let next_status = match body.simulate_outcome.as_deref() {
        Some("FAILED") => "FAILED",
        _ => "PAID",
    };

    let now = now_utc();
    let order_id = val_str(pay_row.get("order_id"));
    db.prepare("UPDATE payments SET status = ?1, provider_reference = ?2, updated_at = ?3 WHERE id = ?4")
        .bind(&[next_status.into(), body.provider_reference.into(), now.clone().into(), body.payment_id.clone().into()])?
        .run()
        .await?;

    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[next_status.into(), now.into(), order_id.clone().into()])?
        .run()
        .await?;

    dispatch_payment_outcome_notifications(
        env,
        &db,
        &order_id,
        &body.payment_id,
        next_status,
        &format!("sandbox_verify:{}:{}", body.payment_id, next_status),
    )
    .await;

    json_ok(serde_json::json!({ "payment_id": body.payment_id, "order_id": order_id, "status": next_status }), 200)
}

pub async fn payment_webhook(mut req: Request, env: &Env) -> Result<Response> {
    let secret = env
        .var("PAYMENT_WEBHOOK_SECRET")
        .map(|v| v.to_string())
        .unwrap_or_default();
    if secret.trim().is_empty() {
        return json_err(500, "SERVER_CONFIG_ERROR", "PAYMENT_WEBHOOK_SECRET is not configured");
    }
    let signature = req.headers().get("X-Webhook-Signature").ok().flatten().unwrap_or_default();
    let raw_bytes = req.bytes().await?;

    if !verify_hmac_sha256(&secret, &raw_bytes, &signature) {
        return json_err(401, "INVALID_SIGNATURE", "Webhook signature verification failed");
    }

    let payload: serde_json::Value = serde_json::from_slice(&raw_bytes)
        .map_err(|e| Error::RustError(e.to_string()))?;
    let payment_id = payload.get("payment_id").and_then(|v| v.as_str()).unwrap_or_default();
    let raw_status = payload.get("status").and_then(|v| v.as_str()).unwrap_or("PAID").to_uppercase();
    let status = match raw_status.as_str() {
        "PAID" | "SUCCEEDED" | "COMPLETED" => "PAID",
        "FAILED" | "CANCELLED" => "FAILED",
        "PENDING" => "PENDING",
        _ => return json_err(400, "INVALID_STATUS", "Unsupported webhook payment status"),
    };
    let provider_ref = payload.get("provider_reference").and_then(|v| v.as_str()).unwrap_or("");

    let db = get_d1(env)?;
    let pay = db
        .prepare("SELECT order_id, status FROM payments WHERE id = ?1 LIMIT 1")
        .bind(&[payment_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(pay_row) = pay else {
        return json_err(404, "PAYMENT_NOT_FOUND", "Payment not found");
    };
    let cur_status = val_str(pay_row.get("status"));
    if matches!(cur_status.as_str(), "PAID" | "REFUNDED" | "PARTIALLY_REFUNDED") && (status == "FAILED" || status == "PENDING") {
        return json_ok(serde_json::json!({ "received": true, "ignored": "terminal_or_paid" }), 200);
    }
    let order_id = val_str(pay_row.get("order_id"));
    let now = now_utc();

    db.prepare("UPDATE payments SET status = ?1, provider_reference = ?2, updated_at = ?3 WHERE id = ?4")
        .bind(&[status.into(), provider_ref.into(), now.clone().into(), payment_id.into()])?
        .run()
        .await?;
    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[status.into(), now.into(), order_id.clone().into()])?
        .run()
        .await?;

    if status != cur_status {
        dispatch_payment_outcome_notifications(
            env,
            &db,
            &order_id,
            payment_id,
            status,
            &format!("webhook:{payment_id}:{status}"),
        )
        .await;
    }

    json_ok(serde_json::json!({ "received": true }), 200)
}

pub async fn list_my_payments(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT p.id, p.order_id, p.customer_id, p.method, p.amount_minor, p.currency,
                    CASE WHEN p.status = 'PENDING' AND o.status = 'CANCELLED' THEN 'CANCELLED' ELSE p.status END AS status,
                    p.provider_reference, p.created_at, p.updated_at,
                    o.order_number, o.status AS order_status
             FROM payments p
             LEFT JOIN orders o ON o.id = p.order_id
             WHERE p.customer_id = ?1
             ORDER BY p.created_at DESC
             LIMIT 50",
        )
        .bind(&[user.id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

pub async fn admin_refund_payment(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = crate::auth::require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let body: RefundReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid refund payload"),
    };
    if body.amount_minor <= 0 {
        return json_err(400, "VALIDATION_ERROR", "Refund amount must be positive");
    }

    let db = get_d1(env)?;
    let pay = db
        .prepare("SELECT id, order_id, amount_minor, status FROM payments WHERE id = ?1 LIMIT 1")
        .bind(&[body.payment_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(pay_row) = pay else {
        return json_err(404, "PAYMENT_NOT_FOUND", "Payment not found");
    };
    let cur_pay_status = val_str(pay_row.get("status"));
    if cur_pay_status != "PAID" && cur_pay_status != "PARTIALLY_REFUNDED" {
        return json_err(400, "INVALID_PAYMENT_STATE", "Only PAID or PARTIALLY_REFUNDED payments can be refunded");
    }
    let prior_row = db
        .prepare("SELECT COALESCE(SUM(amount_minor), 0) AS refunded_minor FROM refunds WHERE payment_id = ?1")
        .bind(&[body.payment_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();
    let prior_refunded = val_i64(prior_row.get("refunded_minor"));
    let total_paid = val_i64(pay_row.get("amount_minor"));
    if prior_refunded + body.amount_minor > total_paid {
        return json_err(400, "EXCESSIVE_REFUND", "Cumulative refund exceeds paid amount");
    }

    let refund_id = new_id("ref");
    let order_id = val_str(pay_row.get("order_id"));
    let now = now_utc();
    let new_status = if prior_refunded + body.amount_minor == total_paid {
        "REFUNDED"
    } else {
        "PARTIALLY_REFUNDED"
    };

    db.prepare(
        "INSERT INTO refunds (id, payment_id, order_id, amount_minor, reason, status, processed_by_user_id, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 'COMPLETED', ?6, ?7)"
    )
    .bind(&[
        refund_id.clone().into(),
        body.payment_id.clone().into(),
        order_id.clone().into(),
        d1_int(body.amount_minor).into(),
        body.reason.into(),
        user.id.clone().into(),
        now.clone().into(),
    ])?
    .run()
    .await?;

    db.prepare("UPDATE payments SET status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[new_status.into(), now.clone().into(), body.payment_id.clone().into()])?
        .run()
        .await?;
    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[new_status.into(), now.into(), order_id.clone().into()])?
        .run()
        .await?;

    dispatch_payment_outcome_notifications(
        env,
        &db,
        &order_id,
        &body.payment_id,
        new_status,
        &format!("refund:{refund_id}"),
    )
    .await;

    json_ok(serde_json::json!({ "refund_id": refund_id, "status": new_status }), 201)
}

pub async fn ownpay_webhook(mut req: Request, env: &Env) -> Result<Response> {
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    let secret = if !settings.ownpay_webhook_secret.trim().is_empty() {
        settings.ownpay_webhook_secret
    } else {
        env.var("PAYMENT_WEBHOOK_SECRET")
            .map(|v| v.to_string())
            .unwrap_or_default()
    };
    if secret.trim().is_empty() {
        return json_err(500, "SERVER_CONFIG_ERROR", "Webhook secret is not configured");
    }
    let signature = req
        .headers()
        .get("X-OwnPay-Signature")
        .ok()
        .flatten()
        .or_else(|| req.headers().get("X-Webhook-Signature").ok().flatten())
        .unwrap_or_default();
    let raw_bytes = req.bytes().await?;

    if !verify_hmac_sha256(&secret, &raw_bytes, &signature) {
        return json_err(401, "INVALID_SIGNATURE", "OwnPay webhook signature verification failed");
    }

    let payload: serde_json::Value = serde_json::from_slice(&raw_bytes)
        .map_err(|e| Error::RustError(e.to_string()))?;
    let payment_id = payload
        .get("reference")
        .or_else(|| payload.get("payment_id"))
        .and_then(|v| v.as_str())
        .unwrap_or_default();
    let event_status = payload
        .get("status")
        .and_then(|v| v.as_str())
        .unwrap_or("PAID")
        .to_uppercase();
    let mapped_status = match event_status.as_str() {
        "COMPLETED" | "SUCCEEDED" | "PAID" => "PAID",
        "FAILED" | "CANCELLED" => "FAILED",
        "REFUNDED" => "REFUNDED",
        _ => "PENDING",
    };
    let provider_ref = payload
        .get("id")
        .or_else(|| payload.get("provider_reference"))
        .and_then(|v| v.as_str())
        .unwrap_or("");

    let pay = db
        .prepare("SELECT order_id, status FROM payments WHERE id = ?1 LIMIT 1")
        .bind(&[payment_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(pay_row) = pay else {
        return json_err(404, "PAYMENT_NOT_FOUND", "Payment not found");
    };
    let cur_status = val_str(pay_row.get("status"));
    if matches!(cur_status.as_str(), "PAID" | "REFUNDED" | "PARTIALLY_REFUNDED")
        && (mapped_status == "FAILED" || mapped_status == "PENDING")
    {
        return json_ok(serde_json::json!({ "received": true, "ignored": "terminal_or_paid" }), 200);
    }
    let order_id = val_str(pay_row.get("order_id"));
    let now = now_utc();

    db.prepare("UPDATE payments SET status = ?1, provider_reference = COALESCE(NULLIF(?2, ''), provider_reference), updated_at = ?3 WHERE id = ?4")
        .bind(&[mapped_status.into(), provider_ref.into(), now.clone().into(), payment_id.into()])?
        .run()
        .await?;
    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[mapped_status.into(), now.into(), order_id.clone().into()])?
        .run()
        .await?;

    if mapped_status != cur_status {
        dispatch_payment_outcome_notifications(
            env,
            &db,
            &order_id,
            payment_id,
            mapped_status,
            &format!("ownpay_webhook:{payment_id}:{mapped_status}"),
        )
        .await;
    }

    json_ok(serde_json::json!({ "received": true, "status": mapped_status }), 200)
}

pub async fn list_admin_payments(req: Request, env: &Env) -> Result<Response> {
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
            "SELECT p.*, o.order_number, o.payment_method, u.full_name AS customer_name, u.email AS customer_email
             FROM payments p
             LEFT JOIN orders o ON o.id = p.order_id
             LEFT JOIN users u ON u.id = p.customer_id
             ORDER BY p.created_at DESC
             LIMIT 100",
        )
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct AdminVerifyPaymentReq {
    pub status: String, // "PAID" | "FAILED"
    pub provider_reference: Option<String>,
}

pub async fn admin_verify_payment(mut req: Request, env: &Env, payment_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let body: AdminVerifyPaymentReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid verification payload"),
    };
    let next_status = match body.status.as_str() {
        "PAID" => "PAID",
        "FAILED" => "FAILED",
        _ => return json_err(400, "VALIDATION_ERROR", "Status must be PAID or FAILED"),
    };

    let db = get_d1(env)?;
    let pay = db
        .prepare("SELECT id, order_id FROM payments WHERE id = ?1 LIMIT 1")
        .bind(&[payment_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(pay_row) = pay else {
        return json_err(404, "PAYMENT_NOT_FOUND", "Payment not found");
    };
    let order_id = val_str(pay_row.get("order_id"));
    let now = now_utc();
    let pref = body.provider_reference.unwrap_or_default();

    db.prepare("UPDATE payments SET status = ?1, provider_reference = COALESCE(NULLIF(?2, ''), provider_reference), updated_at = ?3 WHERE id = ?4")
        .bind(&[next_status.into(), pref.into(), now.clone().into(), payment_id.into()])?
        .run()
        .await?;
    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[next_status.into(), now.into(), order_id.clone().into()])?
        .run()
        .await?;

    write_audit(
        &db,
        &user.id,
        user.role.as_str(),
        "ADMIN_VERIFY_PAYMENT",
        "PAYMENT",
        payment_id,
        serde_json::json!({ "order_id": order_id, "status": next_status }),
    )
    .await;

    dispatch_payment_outcome_notifications(
        env,
        &db,
        &order_id,
        payment_id,
        next_status,
        &format!("admin_verify:{payment_id}:{next_status}"),
    )
    .await;

    json_ok(serde_json::json!({ "payment_id": payment_id, "status": next_status }), 200)
}

pub async fn admin_test_ownpay(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    if settings.ownpay_base_url.trim().is_empty() {
        return json_err(400, "OWNPAY_NOT_CONFIGURED", "OwnPay server URL is not configured");
    }
    let base = settings.ownpay_base_url.trim_end_matches('/');
    let headers = Headers::new();
    if !settings.ownpay_api_key.trim().is_empty() {
        headers.set("Authorization", &format!("Bearer {}", settings.ownpay_api_key.trim()))?;
    }
    let mut init = RequestInit::new();
    init.with_method(Method::Get).with_headers(headers);
    let req_out = Request::new_with_init(&format!("{base}/api/v1/health"), &init)?;
    match Fetch::Request(req_out).send().await {
        Ok(resp) => {
            let status = resp.status_code();
            if status >= 200 && status < 300 {
                json_ok(serde_json::json!({ "connected": true, "status_code": status }), 200)
            } else {
                json_err(502, "OWNPAY_UNREACHABLE", &format!("OwnPay health check returned HTTP {status}"))
            }
        }
        Err(e) => json_err(502, "OWNPAY_UNREACHABLE", &format!("Failed to reach OwnPay: {e}")),
    }
}

/// Dispatches privacy-safe payment and refund notifications after a verified DB state update.
/// Never fails or rolls back the calling payment/refund operation.
async fn dispatch_payment_outcome_notifications(
    env: &Env,
    db: &D1Database,
    order_id: &str,
    _payment_id: &str,
    status: &str,
    idempotency_scope: &str,
) {
    if !crate::notifications::payload::is_valid_identifier(order_id) {
        return;
    }
    let ord_row = db
        .prepare("SELECT order_number, customer_id, restaurant_id FROM orders WHERE id = ?1 LIMIT 1")
        .bind(&[order_id.into()])
        .ok()
        .map(|s| s);
    let Some(stmt) = ord_row else {
        return;
    };
    let Ok(Some(row)) = stmt
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
    else {
        return;
    };

    let customer_id = val_str(row.get("customer_id"));
    let restaurant_id = val_str(row.get("restaurant_id"));
    let order_number = {
        let n = val_str(row.get("order_number"));
        if n.is_empty() {
            order_id.to_string()
        } else {
            n
        }
    };

    match status {
        "PAID" => {
            if !customer_id.is_empty() {
                crate::notifications::dispatch_event(
                    env,
                    &customer_id,
                    &crate::notifications::NotificationEvent::CustomerPaymentSucceeded {
                        order_id: order_id.to_string(),
                        order_number,
                    },
                    &format!("{idempotency_scope}:customer"),
                )
                .await;
            }
        }
        "FAILED" => {
            if !customer_id.is_empty() {
                crate::notifications::dispatch_event(
                    env,
                    &customer_id,
                    &crate::notifications::NotificationEvent::CustomerPaymentFailed {
                        order_id: order_id.to_string(),
                        order_number,
                    },
                    &format!("{idempotency_scope}:customer"),
                )
                .await;
            }
        }
        "REFUNDED" | "PARTIALLY_REFUNDED" => {
            if !customer_id.is_empty() {
                crate::notifications::dispatch_event(
                    env,
                    &customer_id,
                    &crate::notifications::NotificationEvent::CustomerRefundCompleted {
                        order_id: order_id.to_string(),
                        order_number: order_number.clone(),
                    },
                    &format!("{idempotency_scope}:customer"),
                )
                .await;
            }
            if !restaurant_id.is_empty() {
                crate::notifications::dispatch_to_restaurant(
                    env,
                    &restaurant_id,
                    &crate::notifications::NotificationEvent::PartnerRefundOrDispute {
                        order_id: order_id.to_string(),
                        order_number,
                    },
                    &format!("{idempotency_scope}:partner"),
                )
                .await;
            }
        }
        _ => {}
    }
}
