use super::payload::{AppType, NotificationPayload};
use serde_json::json;
use worker::*;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FcmSendResult {
    Sent,
    InvalidToken(String),
    RetryableError(String),
    PermanentError(String),
}

/// Builds the official Firebase Cloud Messaging HTTP v1 message body.
pub fn build_fcm_message(
    fcm_token: &str,
    app_type: AppType,
    payload: &NotificationPayload,
) -> serde_json::Value {
    let is_urgent_alert = matches!(app_type, AppType::Restaurant | AppType::Rider);
    let sound = if is_urgent_alert { "order_alert" } else { "default" };
    let mut android_notif = json!({
        "channel_id": app_type.channel_id(),
        "sound": sound,
        "visibility": "PUBLIC",
        "default_vibrate_timings": true,
    });
    if is_urgent_alert {
        android_notif["notification_priority"] = json!("PRIORITY_MAX");
        android_notif["notification_count"] = json!(1);
    }
    json!({
        "message": {
            "token": fcm_token,
            "notification": {
                "title": payload.title,
                "body": payload.body,
            },
            "data": payload.data,
            "android": {
                "priority": "HIGH",
                "notification": android_notif,
            }
        }
    })
}

/// Classifies an FCM HTTP v1 response status + error body into a safe action.
pub fn classify_fcm_response(status: u16, body_text: &str) -> FcmSendResult {
    if (200..300).contains(&status) {
        return FcmSendResult::Sent;
    }
    let upper = body_text.to_uppercase();
    if status == 404
        || upper.contains("UNREGISTERED")
        || upper.contains("NOT_FOUND")
        || (status == 400 && upper.contains("INVALID_ARGUMENT") && upper.contains("REGISTRATION"))
    {
        return FcmSendResult::InvalidToken("Token unregistered or invalid".to_string());
    }
    if status == 429 || (500..600).contains(&status) {
        return FcmSendResult::RetryableError(format!("FCM transient error HTTP {status}"));
    }
    FcmSendResult::PermanentError(format!("FCM error HTTP {status}"))
}

/// Sends a single notification via FCM HTTP v1 with bounded retries (max 3 attempts).
/// Never logs complete device tokens or OAuth bearer tokens.
pub async fn send_fcm_message(
    project_id: &str,
    access_token: &str,
    fcm_token: &str,
    app_type: AppType,
    payload: &NotificationPayload,
) -> FcmSendResult {
    let url = format!("https://fcm.googleapis.com/v1/projects/{project_id}/messages:send");
    let body_json = serde_json::to_string(&build_fcm_message(fcm_token, app_type, payload))
        .unwrap_or_default();

    let max_attempts = 3;
    let mut last_err = FcmSendResult::PermanentError("FCM send failed".to_string());

    for attempt in 1..=max_attempts {
        let headers = Headers::new();
        let _ = headers.set("Authorization", &format!("Bearer {access_token}"));
        let _ = headers.set("Content-Type", "application/json");

        let mut init = RequestInit::new();
        init.with_method(Method::Post)
            .with_headers(headers)
            .with_body(Some(body_json.clone().into()));

        let req = match Request::new_with_init(&url, &init) {
            Ok(r) => r,
            Err(e) => return FcmSendResult::PermanentError(e.to_string()),
        };

        match Fetch::Request(req).send().await {
            Ok(mut resp) => {
                let status = resp.status_code();
                let text = resp.text().await.unwrap_or_default();
                let result = classify_fcm_response(status, &text);
                match &result {
                    FcmSendResult::RetryableError(_) if attempt < max_attempts => {
                        last_err = result;
                        continue;
                    }
                    _ => return result,
                }
            }
            Err(e) => {
                last_err = FcmSendResult::RetryableError(e.to_string());
                if attempt == max_attempts {
                    return last_err;
                }
            }
        }
    }

    last_err
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::notifications::templates::NotificationEvent;

    #[test]
    fn test_classify_fcm_responses() {
        assert_eq!(classify_fcm_response(200, r#"{"name":"projects/p/messages/1"}"#), FcmSendResult::Sent);
        assert!(matches!(
            classify_fcm_response(404, r#"{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}"#),
            FcmSendResult::InvalidToken(_)
        ));
        assert!(matches!(
            classify_fcm_response(400, r#"{"error":{"status":"INVALID_ARGUMENT","message":"The registration token is not valid"}}"#),
            FcmSendResult::InvalidToken(_)
        ));
        assert!(matches!(classify_fcm_response(429, "quota"), FcmSendResult::RetryableError(_)));
        assert!(matches!(classify_fcm_response(503, "unavailable"), FcmSendResult::RetryableError(_)));
        assert!(matches!(classify_fcm_response(403, "permission denied"), FcmSendResult::PermanentError(_)));
    }

    #[test]
    fn test_build_fcm_message_uses_app_channel() {
        let ev = NotificationEvent::RiderDeliveryAssigned {
            order_id: "ord_99".into(),
            order_number: "DEC-99".into(),
        };
        let payload = ev.build_payload("ntf_99");
        let msg = build_fcm_message("tok_abc", AppType::Rider, &payload);
        assert_eq!(msg["message"]["android"]["notification"]["channel_id"], "decuise_rider_dispatch_v2");
        assert_eq!(msg["message"]["android"]["notification"]["sound"], "order_alert");
        assert_eq!(msg["message"]["data"]["route"], "/");
    }
}
