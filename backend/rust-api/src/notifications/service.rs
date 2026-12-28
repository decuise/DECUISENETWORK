use super::fcm_client::{send_fcm_message, FcmSendResult};
use super::firebase_auth::{get_access_token, load_service_account};
use super::payload::AppType;
use super::templates::NotificationEvent;
use crate::utils::{d1_int, get_d1, new_id, now_utc, val_i64, val_str};
use std::collections::HashMap;
use worker::*;

#[derive(Debug, Clone, Default)]
pub struct DispatchOutcome {
    pub notification_id: String,
    pub persisted_in_app: bool,
    pub push_attempted: usize,
    pub push_sent: usize,
    pub push_invalid_removed: usize,
    pub skipped_by_preference: bool,
    pub duplicate_skipped: bool,
}

/// Persists an in-app notification row and dispatches an FCM push to all active devices
/// belonging to `user_id` (respecting user preferences and outbox idempotency).
/// Safely no-ops FCM delivery when `FIREBASE_SERVICE_ACCOUNT_JSON` or new tables are not yet applied.
pub async fn dispatch_to_user(
    env: &Env,
    user_id: &str,
    event: &NotificationEvent,
    idempotency_key: &str,
) -> DispatchOutcome {
    let mut outcome = DispatchOutcome::default();
    if user_id.trim().is_empty() {
        return outcome;
    }

    let Ok(db) = get_d1(env) else {
        return outcome;
    };

    let app_type = event.app_type();
    let notification_id = new_id("ntf");
    let payload = event.build_payload(&notification_id);
    let now = now_utc();
    outcome.notification_id = notification_id.clone();

    // 1. Idempotency check via notification_outbox (if migration 0010 is applied)
    let outbox_id = new_id("out");
    let data_json = serde_json::to_string(&payload.data).unwrap_or_else(|_| "{}".to_string());
    let outbox_insert = db
        .prepare(
            "INSERT INTO notification_outbox (id, idempotency_key, user_id, app_type, notification_id, event_type, category, title, body, data_json, status, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'PENDING', ?11, ?11)",
        )
        .bind(&[
            outbox_id.clone().into(),
            idempotency_key.into(),
            user_id.into(),
            app_type.as_str().into(),
            notification_id.clone().into(),
            payload.event_type.clone().into(),
            payload.category.clone().into(),
            payload.title.clone().into(),
            payload.body.clone().into(),
            data_json.into(),
            now.clone().into(),
        ]);

    if let Ok(stmt) = outbox_insert {
        if let Err(err) = stmt.run().await {
            if err.to_string().contains("UNIQUE") {
                outcome.duplicate_skipped = true;
                return outcome;
            }
            // If table does not exist yet (migration 0010 not applied), continue gracefully
        }
    }

    // 2. Always persist the in-app notification record (separate from push preferences)
    let ref_id = payload.data.get("order_id").cloned().unwrap_or_default();
    if let Ok(stmt) = db
        .prepare(
            "INSERT INTO notifications (id, user_id, title, body, category, is_read, reference_id, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7)",
        )
        .bind(&[
            notification_id.clone().into(),
            user_id.into(),
            payload.title.clone().into(),
            payload.body.clone().into(),
            payload.category.clone().into(),
            ref_id.into(),
            now.clone().into(),
        ])
    {
        if stmt.run().await.is_ok() {
            outcome.persisted_in_app = true;
        }
    }

    // 3. Enforce push notification preference (never suppress mandatory security/account alerts)
    if !event.is_mandatory_security_alert() {
        if let Ok(stmt) = db
            .prepare(
                "SELECT push_enabled FROM notification_preferences
                 WHERE user_id = ?1 AND app_type = ?2 AND UPPER(category) = UPPER(?3)
                 LIMIT 1",
            )
            .bind(&[user_id.into(), app_type.as_str().into(), payload.category.clone().into()])
        {
            if let Ok(Some(row)) = stmt.first::<HashMap<String, serde_json::Value>>(None).await {
                if val_i64(row.get("push_enabled")) == 0 {
                    outcome.skipped_by_preference = true;
                    if let Ok(skip_stmt) = db
                        .prepare("UPDATE notification_outbox SET status = 'SKIPPED', updated_at = ?1 WHERE id = ?2")
                        .bind(&[now_utc().into(), outbox_id.into()])
                    {
                        let _ = skip_stmt.run().await;
                    }
                    return outcome;
                }
            }
        }
    }

    // 4. Load Firebase Admin credentials (never hardcoded, never exposed)
    let Some(creds) = load_service_account(env) else {
        if let Ok(skip_stmt) = db
            .prepare(
                "UPDATE notification_outbox
                 SET status = 'SKIPPED', last_error = 'FCM credentials not configured', updated_at = ?1
                 WHERE id = ?2",
            )
            .bind(&[now_utc().into(), outbox_id.into()])
        {
            let _ = skip_stmt.run().await;
        }
        return outcome;
    };
    let Ok(access_token) = get_access_token(&creds).await else {
        if let Ok(fail_stmt) = db
            .prepare(
                "UPDATE notification_outbox
                 SET status = CASE WHEN retry_count + 1 >= max_retries THEN 'DEAD_LETTER' ELSE 'FAILED' END,
                     retry_count = retry_count + 1,
                     last_error = 'OAuth token error',
                     updated_at = ?1
                 WHERE id = ?2",
            )
            .bind(&[now_utc().into(), outbox_id.into()])
        {
            let _ = fail_stmt.run().await;
        }
        return outcome;
    };

    // 5. Fetch all active device tokens for this user + app_type
    let tokens_res = db
        .prepare(
            "SELECT fcm_token FROM device_tokens
             WHERE user_id = ?1 AND app_type = ?2 AND is_active = 1",
        )
        .bind(&[user_id.into(), app_type.as_str().into()]);
    let Ok(stmt) = tokens_res else {
        return outcome;
    };
    let Ok(all_res) = stmt.all().await else {
        return outcome;
    };
    let Ok(rows) = all_res.results::<HashMap<String, serde_json::Value>>() else {
        return outcome;
    };

    let mut last_send_error: Option<String> = None;
    for row in rows {
        let fcm_token = val_str(row.get("fcm_token"));
        if fcm_token.is_empty() {
            continue;
        }
        outcome.push_attempted += 1;
        match send_fcm_message(&creds.project_id, &access_token, &fcm_token, app_type, &payload).await {
            FcmSendResult::Sent => {
                outcome.push_sent += 1;
            }
            FcmSendResult::InvalidToken(_) => {
                outcome.push_invalid_removed += 1;
                if let Ok(deact) = db
                    .prepare("UPDATE device_tokens SET is_active = 0, updated_at = ?1 WHERE fcm_token = ?2 AND user_id = ?3")
                    .bind(&[now_utc().into(), fcm_token.into(), user_id.into()])
                {
                    let _ = deact.run().await;
                }
            }
            FcmSendResult::RetryableError(err) | FcmSendResult::PermanentError(err) => {
                last_send_error = Some(err);
            }
        }
    }

    let final_status = if outcome.push_attempted == 0 || outcome.push_sent > 0 {
        "SENT"
    } else if outcome.push_invalid_removed == outcome.push_attempted {
        "SKIPPED"
    } else {
        "FAILED"
    };
    let err_bind = crate::utils::d1_opt_str(last_send_error.as_deref());
    if let Ok(upd) = db
        .prepare(
            "UPDATE notification_outbox
             SET status = CASE
                     WHEN ?1 = 'FAILED' AND retry_count + 1 >= max_retries THEN 'DEAD_LETTER'
                     ELSE ?1
                 END,
                 retry_count = retry_count + ?2,
                 last_error = COALESCE(?3, last_error),
                 updated_at = ?4
             WHERE id = ?5",
        )
        .bind(&[
            final_status.into(),
            d1_int(if final_status == "FAILED" { 1 } else { 0 }).into(),
            err_bind,
            now_utc().into(),
            outbox_id.into(),
        ])
    {
        let _ = upd.run().await;
    }

    outcome
}

/// Dispatches a restaurant event to all active owner/staff accounts linked to `restaurant_id`.
pub async fn dispatch_to_restaurant(
    env: &Env,
    restaurant_id: &str,
    event: &NotificationEvent,
    idempotency_prefix: &str,
) {
    if restaurant_id.trim().is_empty() {
        return;
    }
    let Ok(db) = get_d1(env) else {
        return;
    };
    let Ok(stmt) = db
        .prepare("SELECT user_id FROM restaurant_users WHERE restaurant_id = ?1 AND is_active = 1")
        .bind(&[restaurant_id.into()])
    else {
        return;
    };
    let Ok(res) = stmt.all().await else {
        return;
    };
    let Ok(rows) = res.results::<HashMap<String, serde_json::Value>>() else {
        return;
    };
    for row in rows {
        let uid = val_str(row.get("user_id"));
        if !uid.is_empty() {
            let key = format!("{idempotency_prefix}:{uid}");
            let _ = dispatch_to_user(env, &uid, event, &key).await;
        }
    }
}

/// Convenience helper for dispatching to a single user by role-resolved ID.
pub async fn dispatch_event(
    env: &Env,
    user_id: &str,
    event: &NotificationEvent,
    idempotency_key: &str,
) {
    let _ = dispatch_to_user(env, user_id, event, idempotency_key).await;
}

/// Helper to resolve a rider's `user_id` from `rider_id` before dispatching notifications.
pub async fn resolve_rider_user_id(env: &Env, rider_id: &str) -> Option<String> {
    if rider_id.trim().is_empty() {
        return None;
    }
    let db = get_d1(env).ok()?;
    let row = db
        .prepare("SELECT user_id FROM riders WHERE id = ?1 LIMIT 1")
        .bind(&[rider_id.into()])
        .ok()?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .ok()??;
    let uid = val_str(row.get("user_id"));
    if uid.is_empty() { None } else { Some(uid) }
}

/// Deletes notifications and outbox rows older than 7 days from D1.
/// Uses UTC ISO-8601 format (`%Y-%m-%dT%H:%M:%SZ`) to match `now_utc()`.
pub async fn cleanup_old_notifications(env: &Env) {
    let Ok(db) = get_d1(env) else {
        return;
    };
    let cutoff = (chrono::Utc::now() - chrono::Duration::days(7))
        .format("%Y-%m-%dT%H:%M:%SZ")
        .to_string();

    if let Ok(stmt) = db
        .prepare("DELETE FROM notifications WHERE created_at < ?1")
        .bind(&[cutoff.clone().into()])
    {
        let _ = stmt.run().await;
    }

    if let Ok(stmt) = db
        .prepare("DELETE FROM notification_outbox WHERE created_at < ?1")
        .bind(&[cutoff.into()])
    {
        let _ = stmt.run().await;
    }
}

/// Suppresses unused import warning in builds without `AppType` direct calls.
#[allow(dead_code)]
fn _app_type_marker(_: AppType) {}
