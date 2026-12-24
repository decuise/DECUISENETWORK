use crate::auth::{authenticate_request, require_admin, require_permission};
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
            "youpi_enabled": cfg.youpi_enabled
                && !cfg.youpi_api_url.trim().is_empty()
                && !cfg.youpi_merchant_id.trim().is_empty()
                && !cfg.youpi_api_key.trim().is_empty(),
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
    } else if (method == "ONLINE_CARD" || (method == "ONLINE_WALLET" && !settings.upi_enabled))
        && settings.youpi_enabled
        && !settings.youpi_api_url.trim().is_empty()
        && !settings.youpi_merchant_id.trim().is_empty()
        && !settings.youpi_api_key.trim().is_empty()
    {
        provider = "youpi".to_string();
        let base = settings.youpi_api_url.trim_end_matches('/');
        let mut payload = serde_json::json!({
            "orderId": body.order_id,
            "amount": amount_major,
            "currency": currency,
            "customer": {
                "name": user.full_name,
                "email": user.email,
            },
            "description": format!("DECuise Order {}", body.order_id),
            "metadata": {
                "decuise_payment_id": payment_id,
                "decuise_order_id": body.order_id,
            },
        });
        if let Some(ref ret_url) = body.redirect_url {
            if !ret_url.trim().is_empty() {
                payload["returnUrl"] = serde_json::Value::String(ret_url.trim().to_string());
            }
        }

        let headers = Headers::new();
        headers.set("Content-Type", "application/json")?;
        headers.set("X-Merchant-Id", settings.youpi_merchant_id.trim())?;
        headers.set("X-Merchant-Key", settings.youpi_api_key.trim())?;
        headers.set("Idempotency-Key", &idem)?;

        let mut init = RequestInit::new();
        init.with_method(Method::Post)
            .with_headers(headers)
            .with_body(Some(wasm_bindgen::JsValue::from_str(&payload.to_string())));

        let req_out = Request::new_with_init(&format!("{base}/api/v1/payments"), &init)?;
        let mut resp = match Fetch::Request(req_out).send().await {
            Ok(r) => r,
            Err(e) => return json_err(502, "YOUPI_UNREACHABLE", &format!("Failed to reach YouPI-PG: {e}")),
        };
        let status_code = resp.status_code();
        let json_resp: serde_json::Value = resp.json().await.unwrap_or(serde_json::Value::Null);
        if !(200..300).contains(&status_code) {
            let err_msg = json_resp
                .get("error")
                .or_else(|| json_resp.get("message"))
                .and_then(|v| v.as_str())
                .unwrap_or("YouPI-PG payment creation failed");
            return json_err(502, "YOUPI_GATEWAY_ERROR", err_msg);
        }
        let data = json_resp.get("data").unwrap_or(&json_resp);
        if let Some(url) = data
            .get("checkoutUrl")
            .or_else(|| data.get("checkout_url"))
            .and_then(|v| v.as_str())
        {
            checkout_url = Some(url.to_string());
        }
        if let Some(ext_id) = data
            .get("paymentId")
            .or_else(|| data.get("id"))
            .and_then(|v| v.as_str())
        {
            provider_ref = ext_id.to_string();
        }
        if checkout_url.is_none() {
            return json_err(502, "YOUPI_GATEWAY_ERROR", "YouPI-PG did not return a checkoutUrl");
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
            "client_secret": format!("sandbox_secret_{payment_id}")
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
        .bind(&[status.into(), now.into(), order_id.into()])?
        .run()
        .await?;

    json_ok(serde_json::json!({ "received": true }), 200)
}

pub async fn list_my_payments(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM payments WHERE customer_id = ?1 ORDER BY created_at DESC LIMIT 50")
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
        .bind(&[new_status.into(), now.clone().into(), body.payment_id.into()])?
        .run()
        .await?;
    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[new_status.into(), now.into(), order_id.into()])?
        .run()
        .await?;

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
        .prepare("SELECT order_id FROM payments WHERE id = ?1 LIMIT 1")
        .bind(&[payment_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(pay_row) = pay else {
        return json_err(404, "PAYMENT_NOT_FOUND", "Payment not found");
    };
    let order_id = val_str(pay_row.get("order_id"));
    let now = now_utc();

    db.prepare("UPDATE payments SET status = ?1, provider_reference = COALESCE(NULLIF(?2, ''), provider_reference), updated_at = ?3 WHERE id = ?4")
        .bind(&[mapped_status.into(), provider_ref.into(), now.clone().into(), payment_id.into()])?
        .run()
        .await?;
    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[mapped_status.into(), now.into(), order_id.into()])?
        .run()
        .await?;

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

pub async fn youpi_webhook(mut req: Request, env: &Env) -> Result<Response> {
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    let secret = if !settings.youpi_webhook_secret.trim().is_empty() {
        settings.youpi_webhook_secret
    } else {
        env.var("PAYMENT_WEBHOOK_SECRET")
            .map(|v| v.to_string())
            .unwrap_or_default()
    };
    if secret.trim().is_empty() {
        return json_err(500, "SERVER_CONFIG_ERROR", "YouPI webhook secret is not configured");
    }

    let sig_v1 = req
        .headers()
        .get("X-Gateway-Signature")
        .ok()
        .flatten()
        .or_else(|| req.headers().get("X-Youpi-Signature").ok().flatten())
        .or_else(|| req.headers().get("X-Webhook-Signature").ok().flatten())
        .unwrap_or_default();
    let sig_v2 = req
        .headers()
        .get("X-Gateway-Signature-V2")
        .ok()
        .flatten()
        .unwrap_or_default();
    let timestamp = req
        .headers()
        .get("X-Gateway-Timestamp")
        .ok()
        .flatten()
        .unwrap_or_default();
    let raw_bytes = req.bytes().await?;

    let strip_sha256 = |s: &str| -> String {
        let trimmed = s.trim();
        trimmed
            .strip_prefix("sha256=")
            .or_else(|| trimmed.strip_prefix("SHA256="))
            .unwrap_or(trimmed)
            .to_string()
    };

    let v1_ok = !sig_v1.is_empty() && verify_hmac_sha256(&secret, &raw_bytes, &strip_sha256(&sig_v1));
    let v2_ok = if !sig_v2.is_empty() && !timestamp.is_empty() {
        let mut signed_buf = Vec::with_capacity(timestamp.len() + 1 + raw_bytes.len());
        signed_buf.extend_from_slice(timestamp.trim().as_bytes());
        signed_buf.push(b'.');
        signed_buf.extend_from_slice(&raw_bytes);
        verify_hmac_sha256(&secret, &signed_buf, &strip_sha256(&sig_v2))
    } else {
        false
    };

    if !v1_ok && !v2_ok {
        return json_err(401, "INVALID_SIGNATURE", "YouPI webhook signature verification failed");
    }

    let payload: serde_json::Value = serde_json::from_slice(&raw_bytes)
        .map_err(|e| Error::RustError(e.to_string()))?;

    let event_status = payload
        .get("event")
        .or_else(|| payload.get("status"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_uppercase();
    let mapped_status = match event_status.as_str() {
        "SUCCESS" | "PAID" | "SUCCEEDED" | "COMPLETED" | "RECONCILED" => "PAID",
        "FAILED" | "EXPIRED" | "CANCELLED" => "FAILED",
        "REFUNDED" => "REFUNDED",
        _ => "PENDING",
    };

    let decuise_payment_id = payload
        .get("metadata")
        .and_then(|m| m.get("decuise_payment_id"))
        .and_then(|v| v.as_str())
        .unwrap_or_default();
    let youpi_payment_id = payload
        .get("paymentId")
        .or_else(|| payload.get("id"))
        .and_then(|v| v.as_str())
        .unwrap_or_default();
    let order_id_from_payload = payload
        .get("orderId")
        .or_else(|| payload.get("metadata").and_then(|m| m.get("decuise_order_id")))
        .and_then(|v| v.as_str())
        .unwrap_or_default();
    let utr = payload
        .get("utr")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim();
    let provider_ref = if !utr.is_empty() { utr } else { youpi_payment_id };

    let pay_row = if !decuise_payment_id.is_empty() {
        db.prepare("SELECT id, order_id FROM payments WHERE id = ?1 LIMIT 1")
            .bind(&[decuise_payment_id.into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await?
    } else if !youpi_payment_id.is_empty() {
        db.prepare("SELECT id, order_id FROM payments WHERE provider_reference = ?1 LIMIT 1")
            .bind(&[youpi_payment_id.into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await?
    } else {
        None
    };

    let pay_row = match pay_row {
        Some(r) => Some(r),
        None if !order_id_from_payload.is_empty() => {
            db.prepare("SELECT id, order_id FROM payments WHERE order_id = ?1 ORDER BY created_at DESC LIMIT 1")
                .bind(&[order_id_from_payload.into()])?
                .first::<HashMap<String, serde_json::Value>>(None)
                .await?
        }
        None => None,
    };

    let Some(row) = pay_row else {
        return json_err(404, "PAYMENT_NOT_FOUND", "Payment not found");
    };
    let payment_id = val_str(row.get("id"));
    let order_id = val_str(row.get("order_id"));
    let now = now_utc();

    db.prepare("UPDATE payments SET status = ?1, provider_reference = COALESCE(NULLIF(?2, ''), provider_reference), updated_at = ?3 WHERE id = ?4")
        .bind(&[mapped_status.into(), provider_ref.into(), now.clone().into(), payment_id.into()])?
        .run()
        .await?;
    db.prepare("UPDATE orders SET payment_status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[mapped_status.into(), now.into(), order_id.into()])?
        .run()
        .await?;

    json_ok(serde_json::json!({ "received": true, "status": mapped_status }), 200)
}

pub async fn admin_test_youpi(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_admin(&user) {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    if settings.youpi_api_url.trim().is_empty() {
        return json_err(400, "YOUPI_NOT_CONFIGURED", "YouPI-PG API URL is not configured");
    }
    let base = settings.youpi_api_url.trim_end_matches('/');
    let headers = Headers::new();
    if !settings.youpi_merchant_id.trim().is_empty() {
        headers.set("X-Merchant-Id", settings.youpi_merchant_id.trim())?;
    }
    if !settings.youpi_api_key.trim().is_empty() {
        headers.set("X-Merchant-Key", settings.youpi_api_key.trim())?;
    }
    let mut init = RequestInit::new();
    init.with_method(Method::Get).with_headers(headers);
    let req_out = Request::new_with_init(&format!("{base}/api/v1/health"), &init)?;
    match Fetch::Request(req_out).send().await {
        Ok(resp) => {
            let status = resp.status_code();
            if (200..300).contains(&status) {
                json_ok(serde_json::json!({ "connected": true, "status_code": status }), 200)
            } else {
                json_err(502, "YOUPI_UNREACHABLE", &format!("YouPI-PG health check returned HTTP {status}"))
            }
        }
        Err(e) => json_err(502, "YOUPI_UNREACHABLE", &format!("Failed to reach YouPI-PG: {e}")),
    }
}

async fn youpi_admin_fetch(
    settings: &PlatformSettings,
    method: Method,
    path: &str,
    body: Option<serde_json::Value>,
) -> std::result::Result<(u16, serde_json::Value), (u16, &'static str, String)> {
    let base = settings.youpi_api_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return Err((400, "YOUPI_NOT_CONFIGURED", "YouPI-PG API URL is not configured".to_string()));
    }
    let admin_tok = settings.youpi_admin_token.trim();
    if admin_tok.is_empty() {
        return Err((400, "YOUPI_ADMIN_TOKEN_MISSING", "YouPI Admin API Token is not configured".to_string()));
    }
    let headers = Headers::new();
    let _ = headers.set("Authorization", &format!("Bearer {admin_tok}"));
    let _ = headers.set("Content-Type", "application/json");
    if !settings.youpi_merchant_id.trim().is_empty() {
        let _ = headers.set("X-Merchant-Id", settings.youpi_merchant_id.trim());
    }

    let mut init = RequestInit::new();
    init.with_method(method).with_headers(headers);
    if let Some(payload) = body {
        init.with_body(Some(wasm_bindgen::JsValue::from_str(&payload.to_string())));
    }
    let url = format!("{base}{path}");
    let req_out = Request::new_with_init(&url, &init)
        .map_err(|e| (500, "INTERNAL_ERROR", format!("Invalid YouPI URL: {e:?}")))?;
    let mut resp = Fetch::Request(req_out)
        .send()
        .await
        .map_err(|e| (502, "YOUPI_UNREACHABLE", format!("Failed to reach YouPI-PG: {e}")))?;
    let status = resp.status_code();
    let json_val: serde_json::Value = resp.json().await.unwrap_or(serde_json::Value::Null);
    Ok((status, json_val))
}

pub async fn youpi_admin_overview(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    if settings.youpi_api_url.trim().is_empty() || settings.youpi_admin_token.trim().is_empty() {
        return json_err(
            400,
            "YOUPI_NOT_CONFIGURED",
            "Configure YouPI-PG API URL and YouPI Admin API Token first.",
        );
    }

    let merchant_q = if !settings.youpi_merchant_id.trim().is_empty() {
        format!("?merchantId={}", settings.youpi_merchant_id.trim())
    } else {
        String::new()
    };

    let health_res = youpi_admin_fetch(&settings, Method::Get, "/api/v1/health", None).await;
    let queue_res = youpi_admin_fetch(&settings, Method::Get, &format!("/api/v1/admin/queue{merchant_q}"), None).await;
    let obs_res = youpi_admin_fetch(&settings, Method::Get, "/api/v1/admin/observers", None).await;
    let upi_res = youpi_admin_fetch(&settings, Method::Get, &format!("/api/v1/admin/upi-accounts{merchant_q}"), None).await;
    let pay_res = youpi_admin_fetch(&settings, Method::Get, &format!("/api/v1/admin/payments{merchant_q}"), None).await;

    let extract = |r: std::result::Result<(u16, serde_json::Value), (u16, &'static str, String)>| -> serde_json::Value {
        match r {
            Ok((st, v)) if (200..300).contains(&st) => v,
            Ok((st, v)) => serde_json::json!({ "error": v.get("error").and_then(|e| e.as_str()).unwrap_or("Request failed"), "status": st }),
            Err((_, _, msg)) => serde_json::json!({ "error": msg }),
        }
    };

    let connected = matches!(&health_res, Ok((st, _)) if (200..300).contains(st));
    json_ok(
        serde_json::json!({
            "connected": connected,
            "health": extract(health_res),
            "queue": extract(queue_res),
            "observers": extract(obs_res),
            "upi_accounts": extract(upi_res),
            "payments": extract(pay_res),
        }),
        200,
    )
}

pub async fn youpi_admin_queue_clear(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    let payload = serde_json::json!({ "merchantId": settings.youpi_merchant_id.trim() });
    match youpi_admin_fetch(&settings, Method::Post, "/api/v1/admin/queue/clear", Some(payload)).await {
        Ok((st, v)) if (200..300).contains(&st) => json_ok(v, 200),
        Ok((st, v)) => json_err(st, "YOUPI_ADMIN_ERROR", v.get("error").and_then(|e| e.as_str()).unwrap_or("Failed to clear queue")),
        Err((s, c, m)) => json_err(s, c, &m),
    }
}

pub async fn youpi_admin_confirm_payment(req: Request, env: &Env, payment_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    let payload = serde_json::json!({
        "operatorId": user.email,
        "notes": "Confirmed from decuIse Admin Payment Gateway Hub",
    });
    match youpi_admin_fetch(&settings, Method::Post, &format!("/api/v1/admin/payments/{payment_id}/confirm"), Some(payload)).await {
        Ok((st, v)) if (200..300).contains(&st) => {
            write_audit(&db, &user.id, user.role.as_str(), "YOUPI_CONFIRM_PAYMENT", "PAYMENT", payment_id, serde_json::json!({})).await;
            json_ok(v, 200)
        }
        Ok((st, v)) => json_err(st, "YOUPI_ADMIN_ERROR", v.get("error").and_then(|e| e.as_str()).unwrap_or("Failed to confirm payment")),
        Err((s, c, m)) => json_err(s, c, &m),
    }
}

#[derive(Deserialize)]
pub struct YoupiUpiAccountReq {
    #[serde(rename = "upiId")]
    pub upi_id: String,
    #[serde(rename = "payeeName")]
    pub payee_name: Option<String>,
    #[serde(rename = "isActive")]
    pub is_active: Option<bool>,
}

pub async fn youpi_admin_add_upi(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let body: YoupiUpiAccountReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid UPI account payload"),
    };
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    let payload = serde_json::json!({
        "merchantId": settings.youpi_merchant_id.trim(),
        "upiId": body.upi_id.trim(),
        "payeeName": body.payee_name.unwrap_or_else(|| "decuIse".to_string()),
        "isActive": body.is_active.unwrap_or(true),
    });
    match youpi_admin_fetch(&settings, Method::Post, "/api/v1/admin/upi-accounts", Some(payload)).await {
        Ok((st, v)) if (200..300).contains(&st) => json_ok(v, 200),
        Ok((st, v)) => json_err(st, "YOUPI_ADMIN_ERROR", v.get("error").and_then(|e| e.as_str()).unwrap_or("Failed to add UPI VPA")),
        Err((s, c, m)) => json_err(s, c, &m),
    }
}

pub async fn youpi_admin_upi_action(req: Request, env: &Env, account_id: &str, action: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;
    let (method, path) = match action {
        "activate" => (Method::Post, format!("/api/v1/admin/upi-accounts/{account_id}/activate")),
        "toggle" => (Method::Post, format!("/api/v1/admin/upi-accounts/{account_id}/toggle")),
        "delete" => (Method::Delete, format!("/api/v1/admin/upi-accounts/{account_id}")),
        _ => return json_err(400, "VALIDATION_ERROR", "Unsupported UPI account action"),
    };
    match youpi_admin_fetch(&settings, method, &path, None).await {
        Ok((st, v)) if (200..300).contains(&st) => json_ok(v, 200),
        Ok((st, v)) => json_err(st, "YOUPI_ADMIN_ERROR", v.get("error").and_then(|e| e.as_str()).unwrap_or("Failed to update UPI VPA")),
        Err((s, c, m)) => json_err(s, c, &m),
    }
}

#[derive(Deserialize)]
pub struct YoupiRotateKeyReq {
    pub target: String, // "api_key" | "webhook_secret"
}

pub async fn youpi_admin_rotate_keys(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let body: YoupiRotateKeyReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid rotate key payload"),
    };
    let path = match body.target.as_str() {
        "api_key" => "/api/v1/admin/merchant-key/rotate",
        "webhook_secret" => "/api/v1/admin/webhook-secret/rotate",
        _ => return json_err(400, "VALIDATION_ERROR", "target must be api_key or webhook_secret"),
    };
    let db = get_d1(env)?;
    let mut settings = load_settings(&db).await;
    let payload = serde_json::json!({ "merchantId": settings.youpi_merchant_id.trim() });
    match youpi_admin_fetch(&settings, Method::Post, path, Some(payload)).await {
        Ok((st, v)) if (200..300).contains(&st) => {
            if body.target == "api_key" {
                if let Some(new_key) = v.get("merchantKey").and_then(|x| x.as_str()) {
                    settings.youpi_api_key = new_key.to_string();
                }
            } else if let Some(new_sec) = v.get("webhookSecret").and_then(|x| x.as_str()) {
                settings.youpi_webhook_secret = new_sec.to_string();
            }
            let json_str = serde_json::to_string(&settings).unwrap_or_default();
            let now = now_utc();
            db.prepare("INSERT INTO platform_settings (key, value_json, updated_by, updated_at) VALUES ('config', ?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value_json = ?1, updated_by = ?2, updated_at = ?3")
                .bind(&[json_str.into(), user.id.clone().into(), now.into()])?
                .run()
                .await?;
            write_audit(&db, &user.id, user.role.as_str(), "YOUPI_ROTATE_AND_SYNC_KEY", "PLATFORM", &body.target, serde_json::json!({})).await;
            json_ok(serde_json::json!({ "rotated": true, "synced_to_decuise": true, "target": body.target }), 200)
        }
        Ok((st, v)) => json_err(st, "YOUPI_ADMIN_ERROR", v.get("error").and_then(|e| e.as_str()).unwrap_or("Failed to rotate key")),
        Err((s, c, m)) => json_err(s, c, &m),
    }
}

/// Strictly allowlisted proxy forwarding every operational Decuise Pay / YouPI-PG
/// admin API route through the Rust Worker so `admin_api_token` never leaves the server.
pub async fn youpi_admin_proxy(
    mut req: Request,
    env: &Env,
    method: Method,
    upstream_path: &str,
) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_permission(&user, "MANAGE_FINANCE") {
        return json_err(s, c, &m);
    }
    let db = get_d1(env)?;
    let settings = load_settings(&db).await;

    let body: Option<serde_json::Value> = if matches!(method, Method::Post | Method::Put | Method::Patch) {
        req.json().await.ok()
    } else {
        None
    };

    // Preserve merchantId query param on GET requests when configured
    let full_path = if matches!(method, Method::Get) && !settings.youpi_merchant_id.trim().is_empty() && !upstream_path.contains('?') {
        let sep = if upstream_path.contains('?') { "&" } else { "?" };
        format!("{upstream_path}{sep}merchantId={}", settings.youpi_merchant_id.trim())
    } else {
        upstream_path.to_string()
    };

    match youpi_admin_fetch(&settings, method, &full_path, body).await {
        Ok((st, v)) if (200..300).contains(&st) => json_ok(v, st),
        Ok((st, v)) => {
            let msg = v
                .get("error")
                .or_else(|| v.get("message"))
                .and_then(|e| e.as_str())
                .unwrap_or("Decuise Pay request failed");
            json_err(st, "DECUISPAY_ADMIN_ERROR", msg)
        }
        Err((s, c, m)) => json_err(s, c, &m),
    }
}
