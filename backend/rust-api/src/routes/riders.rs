use crate::auth::{authenticate_request, require_role};
use crate::domain::models::{OrderStatus, UserRole};
use crate::domain::pricing::calculate_restaurant_settlement;
use crate::domain::state_machine::validate_order_transition;
use crate::realtime::{publish_event, RealtimeEvent};
use crate::utils::{d1_int, get_d1, json_err, json_ok, new_id, now_utc, val_f64, val_i64, val_str};
use serde::Deserialize;
use std::collections::HashMap;
use worker::*;

#[derive(Deserialize)]
pub struct ToggleAvailabilityReq {
    pub availability: String, // "ONLINE" | "OFFLINE"
}

#[derive(Deserialize)]
pub struct LocationUpdateReq {
    pub order_id: String,
    pub latitude: f64,
    pub longitude: f64,
}

#[derive(Deserialize)]
pub struct PayoutRequestReq {
    pub amount_minor: i64,
}

#[derive(Deserialize)]
pub struct UpdateVehicleReq {
    pub vehicle_type: String,
    pub make_model: Option<String>,
    pub plate_number: Option<String>,
    pub payout_account_summary: Option<String>,
}

const OFFER_TTL_SECONDS: i64 = 15;

/// Expires stale 15-second rider offers and sequentially assigns each unassigned
/// PREPARING/READY_FOR_PICKUP order to exactly one ONLINE rider at a time.
/// The partial unique index `idx_one_active_assignment_per_order` guarantees
/// no two riders can ever hold an active OFFERED/ACCEPTED row for the same order.
async fn dispatch_pending_orders(env: &Env, db: &D1Database) -> Result<()> {
    let now = now_utc();

    // 1. Expire any OFFERED rows whose 15s window has elapsed
    let _ = db
        .prepare(
            "UPDATE rider_assignments
             SET status = 'EXPIRED', responded_at = ?1
             WHERE status = 'OFFERED' AND expires_at <= ?1",
        )
        .bind(&[now.clone().into()])?
        .run()
        .await;

    // 2. Cancel stale OFFERED rows whose order is already assigned or no longer dispatchable
    let _ = db
        .prepare(
            "UPDATE rider_assignments
             SET status = 'CANCELLED', responded_at = ?1
             WHERE status = 'OFFERED'
               AND order_id IN (
                 SELECT id FROM orders
                 WHERE rider_id IS NOT NULL OR status NOT IN ('PREPARING', 'READY_FOR_PICKUP')
               )",
        )
        .bind(&[now.clone().into()])?
        .run()
        .await;

    // 3. Load eligible ONLINE riders in fair rotation order
    let online_riders = db
        .prepare(
            "SELECT id FROM riders
             WHERE availability = 'ONLINE'
               AND status = 'ACTIVE'
               AND approval_status = 'APPROVED'
             ORDER BY total_deliveries ASC, updated_at ASC, id ASC",
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    if online_riders.is_empty() {
        return Ok(());
    }
    let online_ids: Vec<String> = online_riders
        .iter()
        .map(|r| val_str(r.get("id")))
        .filter(|id| !id.is_empty())
        .collect();
    if online_ids.is_empty() {
        return Ok(());
    }

    // 4. Find unassigned dispatchable orders with NO active OFFERED or ACCEPTED row
    let pending_orders = db
        .prepare(
            "SELECT o.id, o.order_number, o.delivery_fee_minor
             FROM orders o
             WHERE o.status IN ('PREPARING', 'READY_FOR_PICKUP')
               AND o.rider_id IS NULL
               AND NOT EXISTS (
                 SELECT 1 FROM rider_assignments ra
                 WHERE ra.order_id = o.id
                   AND ra.status IN ('OFFERED', 'ACCEPTED')
                   AND (ra.status = 'ACCEPTED' OR ra.expires_at > ?1)
               )
             ORDER BY o.created_at ASC
             LIMIT 20",
        )
        .bind(&[now.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let expires = (chrono::Utc::now() + chrono::Duration::seconds(OFFER_TTL_SECONDS))
        .format("%Y-%m-%dT%H:%M:%SZ")
        .to_string();

    for ord in pending_orders {
        let order_id = val_str(ord.get("id"));
        if order_id.is_empty() {
            continue;
        }
        let order_number = val_str(ord.get("order_number"));
        let fee = val_i64(ord.get("delivery_fee_minor"));

        // Find each rider's most recent attempt timestamp for this order
        let history = db
            .prepare(
                "SELECT rider_id, MAX(offered_at) as last_offered_at, MAX(COALESCE(responded_at, expires_at)) as last_ended_at
                 FROM rider_assignments
                 WHERE order_id = ?1
                 GROUP BY rider_id",
            )
            .bind(&[order_id.clone().into()])?
            .all()
            .await?
            .results::<HashMap<String, serde_json::Value>>()?;

        let mut last_offered_map: HashMap<String, String> = HashMap::new();
        let mut last_ended_map: HashMap<String, String> = HashMap::new();
        let mut most_recent_rider: Option<(String, String)> = None;
        for h in history {
            let rid = val_str(h.get("rider_id"));
            if !rid.is_empty() {
                let lo = val_str(h.get("last_offered_at"));
                let le = val_str(h.get("last_ended_at"));
                last_offered_map.insert(rid.clone(), lo.clone());
                last_ended_map.insert(rid.clone(), le);
                if most_recent_rider
                    .as_ref()
                    .map(|(_, prev)| lo.as_str() > prev.as_str())
                    .unwrap_or(true)
                {
                    most_recent_rider = Some((rid, lo));
                }
            }
        }
        let last_rider_id = most_recent_rider.map(|(rid, _)| rid);
        let cooldown_cutoff = (chrono::Utc::now() - chrono::Duration::seconds(OFFER_TTL_SECONDS))
            .format("%Y-%m-%dT%H:%M:%SZ")
            .to_string();

        // 1. Prefer the first ONLINE rider who hasn't been offered this order yet.
        // 2. If every ONLINE rider already saw/expired/rejected it, pick the one who saw it longest ago
        //    (avoiding offering to the exact same rider back-to-back when other riders exist).
        // 3. If the same rider is the only online rider, wait for a cooldown before re-offering.
        let target_rider = online_ids
            .iter()
            .find(|rid| !last_offered_map.contains_key(*rid))
            .cloned()
            .or_else(|| {
                let other_riders: Vec<&String> = if online_ids.len() > 1 {
                    online_ids
                        .iter()
                        .filter(|rid| Some((*rid).as_str()) != last_rider_id.as_deref())
                        .collect()
                } else {
                    online_ids.iter().collect()
                };
                other_riders
                    .into_iter()
                    .min_by_key(|rid| last_offered_map.get(*rid).map(|s| s.as_str()).unwrap_or(""))
                    .filter(|rid| {
                        // Enforce cooldown when re-offering to the exact same rider
                        if Some((*rid).as_str()) == last_rider_id.as_deref() {
                            last_ended_map
                                .get(*rid)
                                .map(|le| le.as_str() <= cooldown_cutoff.as_str())
                                .unwrap_or(true)
                        } else {
                            true
                        }
                    })
                    .cloned()
            });

        if let Some(rider_id) = target_rider {
            let assign_id = new_id("asg");
            // Ignore conflict if another concurrent poll just created an OFFERED row
            let ins = db
                .prepare(
                    "INSERT INTO rider_assignments (id, order_id, rider_id, status, delivery_fee_minor, offered_at, expires_at)
                     VALUES (?1, ?2, ?3, 'OFFERED', ?4, ?5, ?6)",
                )
                .bind(&[
                    assign_id.clone().into(),
                    order_id.clone().into(),
                    rider_id.clone().into(),
                    d1_int(fee).into(),
                    now.clone().into(),
                    expires.clone().into(),
                ])?
                .run()
                .await;

            if ins.is_ok() {
                if let Some(rider_user_id) =
                    crate::notifications::service::resolve_rider_user_id(env, &rider_id).await
                {
                    let display_num = if order_number.is_empty() {
                        order_id.clone()
                    } else {
                        order_number.clone()
                    };
                    crate::notifications::dispatch_event(
                        env,
                        &rider_user_id,
                        &crate::notifications::NotificationEvent::RiderDeliveryAssigned {
                            order_id: order_id.clone(),
                            order_number: display_num,
                        },
                        &format!("rider_offer:{assign_id}"),
                    )
                    .await;
                }
            }
        }
    }

    Ok(())
}

pub async fn rider_dashboard(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id else {
        return json_err(403, "NO_RIDER", "No rider profile linked");
    };

    let db = get_d1(env)?;
    let _ = dispatch_pending_orders(env, &db).await;

    let rider = db
        .prepare("SELECT * FROM riders WHERE id = ?1 LIMIT 1")
        .bind(&[rider_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .ok_or_else(|| Error::RustError("Rider not found".into()))?;

    let now = now_utc();
    // Only return orders exclusively OFFERED to this rider within their active 15s window
    let available_orders = if val_str(rider.get("availability")) == "ONLINE" {
        db.prepare(
            "SELECT o.id, o.order_number, o.status, o.delivery_fee_minor, o.delivery_address_snapshot, o.created_at,
                    r.name as restaurant_name, r.address_line1 as restaurant_address,
                    r.latitude as restaurant_latitude, r.longitude as restaurant_longitude,
                    ra.id as assignment_id, ra.offered_at as offer_offered_at, ra.expires_at as offer_expires_at
             FROM rider_assignments ra
             JOIN orders o ON ra.order_id = o.id
             JOIN restaurants r ON o.restaurant_id = r.id
             WHERE ra.rider_id = ?1
               AND ra.status = 'OFFERED'
               AND ra.expires_at > ?2
               AND o.status IN ('PREPARING', 'READY_FOR_PICKUP')
               AND o.rider_id IS NULL
             ORDER BY ra.offered_at ASC LIMIT 20",
        )
        .bind(&[rider_id.clone().into(), now.into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?
    } else {
        Vec::new()
    };

    let active_orders = db
        .prepare(
            "SELECT o.*, r.name as restaurant_name, r.address_line1 as restaurant_address, r.phone as restaurant_phone,
                    r.latitude as restaurant_latitude, r.longitude as restaurant_longitude,
                    cu.full_name as customer_name, cu.phone as customer_phone,
                    (SELECT ua.latitude FROM user_addresses ua
                     WHERE ua.user_id = o.customer_id AND (ua.latitude != 0 OR ua.longitude != 0)
                     ORDER BY CASE WHEN COALESCE(TRIM(ua.line1), '') != '' AND INSTR(LOWER(o.delivery_address_snapshot), LOWER(TRIM(ua.line1))) > 0 THEN 0 ELSE 1 END,
                              ua.is_default DESC, ua.updated_at DESC
                     LIMIT 1) as delivery_latitude,
                    (SELECT ua.longitude FROM user_addresses ua
                     WHERE ua.user_id = o.customer_id AND (ua.latitude != 0 OR ua.longitude != 0)
                     ORDER BY CASE WHEN COALESCE(TRIM(ua.line1), '') != '' AND INSTR(LOWER(o.delivery_address_snapshot), LOWER(TRIM(ua.line1))) > 0 THEN 0 ELSE 1 END,
                              ua.is_default DESC, ua.updated_at DESC
                     LIMIT 1) as delivery_longitude
             FROM orders o
             JOIN restaurants r ON o.restaurant_id = r.id
             JOIN users cu ON o.customer_id = cu.id
             WHERE o.rider_id = ?1 AND o.status IN ('RIDER_ASSIGNED','PICKED_UP','OUT_FOR_DELIVERY')
             ORDER BY o.updated_at DESC"
        )
        .bind(&[rider_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let earnings = db
        .prepare(
            "SELECT re.*,
                    o.order_number,
                    o.delivery_address_snapshot,
                    o.total_minor as order_total_minor,
                    o.payment_method,
                    o.updated_at as delivered_at,
                    o.created_at as order_created_at,
                    r.name as restaurant_name,
                    r.address_line1 as restaurant_address,
                    r.latitude as restaurant_latitude,
                    r.longitude as restaurant_longitude,
                    (SELECT ua.latitude FROM user_addresses ua
                     WHERE ua.user_id = o.customer_id AND (ua.latitude != 0 OR ua.longitude != 0)
                     ORDER BY CASE WHEN COALESCE(TRIM(ua.line1), '') != '' AND INSTR(LOWER(o.delivery_address_snapshot), LOWER(TRIM(ua.line1))) > 0 THEN 0 ELSE 1 END,
                              ua.is_default DESC, ua.updated_at DESC
                     LIMIT 1) as delivery_latitude,
                    (SELECT ua.longitude FROM user_addresses ua
                     WHERE ua.user_id = o.customer_id AND (ua.latitude != 0 OR ua.longitude != 0)
                     ORDER BY CASE WHEN COALESCE(TRIM(ua.line1), '') != '' AND INSTR(LOWER(o.delivery_address_snapshot), LOWER(TRIM(ua.line1))) > 0 THEN 0 ELSE 1 END,
                              ua.is_default DESC, ua.updated_at DESC
                     LIMIT 1) as delivery_longitude,
                    (SELECT dt.latitude FROM delivery_tracking dt
                     WHERE dt.order_id = re.order_id AND dt.rider_id = re.rider_id AND (dt.latitude != 0 OR dt.longitude != 0)
                     ORDER BY dt.recorded_at ASC
                     LIMIT 1) as accept_latitude,
                    (SELECT dt.longitude FROM delivery_tracking dt
                     WHERE dt.order_id = re.order_id AND dt.rider_id = re.rider_id AND (dt.latitude != 0 OR dt.longitude != 0)
                     ORDER BY dt.recorded_at ASC
                     LIMIT 1) as accept_longitude
             FROM rider_earnings re
             LEFT JOIN orders o ON re.order_id = o.id
             LEFT JOIN restaurants r ON o.restaurant_id = r.id
             WHERE re.rider_id = ?1
             ORDER BY re.created_at DESC
             LIMIT 30",
        )
        .bind(&[rider_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let payouts = db
        .prepare("SELECT * FROM rider_payouts WHERE rider_id = ?1 ORDER BY requested_at DESC LIMIT 20")
        .bind(&[rider_id.into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    json_ok(
        serde_json::json!({
            "rider": {
                "id": val_str(rider.get("id")),
                "full_name": user.full_name,
                "email": user.email,
                "phone": user.phone,
                "availability": val_str(rider.get("availability")),
                "status": val_str(rider.get("status")),
                "approval_status": val_str(rider.get("approval_status")),
                "rating_avg": val_f64(rider.get("rating_avg")),
                "total_deliveries": val_i64(rider.get("total_deliveries")),
                "available_balance_minor": val_i64(rider.get("available_balance_minor")),
                "pending_balance_minor": val_i64(rider.get("pending_balance_minor")),
                "payout_account_summary": rider.get("payout_account_summary").cloned().unwrap_or(serde_json::Value::Null),
            },
            "available_orders": available_orders,
            "active_orders": active_orders,
            "earnings": earnings,
            "payouts": payouts
        }),
        200,
    )
}

pub async fn toggle_availability(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id else {
        return json_err(403, "NO_RIDER", "No rider profile");
    };
    let body: ToggleAvailabilityReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid availability payload"),
    };
    if body.availability != "ONLINE" && body.availability != "OFFLINE" {
        return json_err(400, "VALIDATION_ERROR", "Availability must be ONLINE or OFFLINE");
    }

    let db = get_d1(env)?;
    let now = now_utc();
    db.prepare("UPDATE riders SET availability = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[body.availability.clone().into(), now.into(), rider_id.into()])?
        .run()
        .await?;

    json_ok(serde_json::json!({ "availability": body.availability }), 200)
}

/// Atomically claims a READY_FOR_PICKUP order for the authenticated rider.
/// The partial unique index `idx_one_active_assignment_per_order` + conditional UPDATE
/// prevent two riders from simultaneously claiming the same delivery.
pub async fn accept_delivery(req: Request, env: &Env, order_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id else {
        return json_err(403, "NO_RIDER", "No rider profile");
    };

    let db = get_d1(env)?;
    let order = db
        .prepare("SELECT id, order_number, customer_id, restaurant_id, status, rider_id, delivery_fee_minor FROM orders WHERE id = ?1 LIMIT 1")
        .bind(&[order_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(order_row) = order else {
        return json_err(404, "ORDER_NOT_FOUND", "Order not found");
    };

    let current_status = val_str(order_row.get("status"));
    if (current_status != "PREPARING" && current_status != "READY_FOR_PICKUP")
        || order_row.get("rider_id").and_then(|v| v.as_str()).is_some()
    {
        return json_err(409, "ALREADY_CLAIMED", "Order is no longer available for pickup");
    }

    let now = now_utc();
    // Expire any elapsed offers before checking ownership
    let _ = db
        .prepare("UPDATE rider_assignments SET status = 'EXPIRED', responded_at = ?1 WHERE order_id = ?2 AND status = 'OFFERED' AND expires_at <= ?1")
        .bind(&[now.clone().into(), order_id.into()])?
        .run()
        .await;

    let active_offer = db
        .prepare("SELECT id, rider_id FROM rider_assignments WHERE order_id = ?1 AND status = 'OFFERED' AND expires_at > ?2 LIMIT 1")
        .bind(&[order_id.into(), now.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let assign_id = if let Some(offer_row) = active_offer {
        let offered_rider = val_str(offer_row.get("rider_id"));
        if offered_rider != rider_id {
            return json_err(409, "OFFERED_TO_ANOTHER_RIDER", "This order is currently offered to another rider");
        }
        let oid = val_str(offer_row.get("id"));
        let upd_offer = db
            .prepare("UPDATE rider_assignments SET status = 'ACCEPTED', responded_at = ?1 WHERE id = ?2 AND rider_id = ?3 AND status = 'OFFERED'")
            .bind(&[now.clone().into(), oid.clone().into(), rider_id.clone().into()])?
            .run()
            .await?;
        if upd_offer.meta()?.and_then(|m| m.changes).unwrap_or(0) != 1 {
            return json_err(409, "OFFER_EXPIRED", "This offer has expired and moved to another rider");
        }
        oid
    } else {
        let aid = new_id("asg");
        let expires = (chrono::Utc::now() + chrono::Duration::seconds(OFFER_TTL_SECONDS))
            .format("%Y-%m-%dT%H:%M:%SZ")
            .to_string();
        let fee = val_i64(order_row.get("delivery_fee_minor"));
        let insert_res = db
            .prepare(
                "INSERT INTO rider_assignments (id, order_id, rider_id, status, delivery_fee_minor, offered_at, expires_at, responded_at)
                 VALUES (?1, ?2, ?3, 'ACCEPTED', ?4, ?5, ?6, ?5)"
            )
            .bind(&[aid.clone().into(), order_id.into(), rider_id.clone().into(), d1_int(fee).into(), now.clone().into(), expires.into()])?
            .run()
            .await;

        if insert_res.is_err() {
            return json_err(409, "ALREADY_CLAIMED", "Another rider already claimed this delivery");
        }
        aid
    };

    let upd = db
        .prepare("UPDATE orders SET status = 'RIDER_ASSIGNED', rider_id = ?1, updated_at = ?2 WHERE id = ?3 AND rider_id IS NULL AND status IN ('PREPARING', 'READY_FOR_PICKUP')")
        .bind(&[rider_id.clone().into(), now.clone().into(), order_id.into()])?
        .run()
        .await?;
    if upd.meta()?.and_then(|m| m.changes).unwrap_or(0) != 1 {
        let _ = db
            .prepare("DELETE FROM rider_assignments WHERE id = ?1")
            .bind(&[assign_id.into()])?
            .run()
            .await;
        return json_err(409, "ALREADY_CLAIMED", "Order is no longer available for pickup");
    }

    db.prepare("UPDATE riders SET availability = 'ON_DELIVERY', updated_at = ?1 WHERE id = ?2")
        .bind(&[now.clone().into(), rider_id.clone().into()])?
        .run()
        .await?;

    let hist_id = new_id("osh");
    db.prepare(
        "INSERT INTO order_status_history (id, order_id, from_status, to_status, changed_by_user_id, changed_by_role, note, created_at)
         VALUES (?1, ?2, ?3, 'RIDER_ASSIGNED', ?4, 'RIDER', 'Rider accepted delivery', ?5)"
    )
    .bind(&[hist_id.into(), order_id.into(), current_status.into(), user.id.into(), now.clone().into()])?
    .run()
    .await?;

    let rest_id_for_evt = val_str(order_row.get("restaurant_id"));
    let cust_id_for_evt = val_str(order_row.get("customer_id"));
    let event = RealtimeEvent {
        event_type: "RIDER_ASSIGNMENT_UPDATED".to_string(),
        order_id: Some(order_id.to_string()),
        restaurant_id: Some(rest_id_for_evt.clone()),
        rider_id: Some(rider_id.clone()),
        customer_id: Some(cust_id_for_evt.clone()),
        payload: serde_json::json!({ "status": "RIDER_ASSIGNED" }),
        timestamp: now,
    };
    publish_event(env, &format!("order:{order_id}"), event.clone()).await;
    if !rest_id_for_evt.is_empty() {
        publish_event(env, &format!("restaurant:{rest_id_for_evt}"), event).await;
    }

    let disp_num = {
        let n = val_str(order_row.get("order_number"));
        if n.is_empty() { order_id.to_string() } else { n }
    };
    crate::notifications::dispatch_event(
        env,
        &cust_id_for_evt,
        &crate::notifications::NotificationEvent::CustomerRiderAssigned {
            order_id: order_id.to_string(),
            order_number: disp_num.clone(),
        },
        &format!("order:{order_id}:rider_assigned:customer"),
    )
    .await;
    if !rest_id_for_evt.is_empty() {
        crate::notifications::dispatch_to_restaurant(
            env,
            &rest_id_for_evt,
            &crate::notifications::NotificationEvent::PartnerRiderAssigned {
                order_id: order_id.to_string(),
                order_number: disp_num,
            },
            &format!("order:{order_id}:rider_assigned:partner"),
        )
        .await;
    }

    json_ok(serde_json::json!({ "assignment_id": assign_id, "order_id": order_id, "status": "RIDER_ASSIGNED" }), 200)
}

/// Rejects/skips the current rider's active 15s offer and immediately dispatches
/// the order to the next eligible ONLINE rider.
pub async fn reject_delivery(req: Request, env: &Env, order_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id else {
        return json_err(403, "NO_RIDER", "No rider profile");
    };

    let db = get_d1(env)?;
    let now = now_utc();
    db.prepare(
        "UPDATE rider_assignments
         SET status = 'REJECTED', responded_at = ?1
         WHERE order_id = ?2 AND rider_id = ?3 AND status = 'OFFERED'",
    )
    .bind(&[now.into(), order_id.into(), rider_id.into()])?
    .run()
    .await?;

    // Immediately rotate this order to the next available ONLINE rider
    let _ = dispatch_pending_orders(env, &db).await;

    json_ok(serde_json::json!({ "order_id": order_id, "status": "REJECTED" }), 200)
}

#[derive(Deserialize)]
pub struct RiderStatusReq {
    pub status: String, // "PICKED_UP" | "OUT_FOR_DELIVERY" | "DELIVERED"
    pub payment_confirmed: Option<bool>,
}

pub async fn update_delivery_status(mut req: Request, env: &Env, order_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id.clone() else {
        return json_err(403, "NO_RIDER", "No rider profile");
    };
    let body: RiderStatusReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid status payload"),
    };
    let Some(target) = OrderStatus::from_db(&body.status) else {
        return json_err(400, "INVALID_STATUS", "Unknown status");
    };

    let db = get_d1(env)?;
    let order = db
        .prepare("SELECT id, order_number, customer_id, restaurant_id, rider_id, status, subtotal_minor, delivery_fee_minor, payment_method FROM orders WHERE id = ?1 AND rider_id = ?2 LIMIT 1")
        .bind(&[order_id.into(), rider_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(order_row) = order else {
        return json_err(404, "ORDER_NOT_FOUND", "Active delivery not found for rider");
    };

    let current = OrderStatus::from_db(&val_str(order_row.get("status")))
        .ok_or_else(|| Error::RustError("Corrupt order status".into()))?;
    if let Err(err) = validate_order_transition(&current, &target, &user.role) {
        return json_err(400, "INVALID_TRANSITION", &err.to_string());
    }
    if target == OrderStatus::Delivered && body.payment_confirmed != Some(true) {
        return json_err(400, "PAYMENT_CONFIRMATION_REQUIRED", "Rider must confirm payment (Cash on Delivery or Online) before completing delivery");
    }

    let now = now_utc();
    let upd = db
        .prepare("UPDATE orders SET status = ?1, updated_at = ?2 WHERE id = ?3 AND status = ?4")
        .bind(&[target.as_str().into(), now.clone().into(), order_id.into(), current.as_str().into()])?
        .run()
        .await?;
    if upd.meta()?.and_then(|m| m.changes).unwrap_or(0) != 1 {
        return json_err(409, "CONFLICT", "Order status changed concurrently; please refresh");
    }

    let hist_id = new_id("osh");
    db.prepare(
        "INSERT INTO order_status_history (id, order_id, from_status, to_status, changed_by_user_id, changed_by_role, note, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 'RIDER', 'Rider updated delivery status', ?6)"
    )
    .bind(&[hist_id.into(), order_id.into(), current.as_str().into(), target.as_str().into(), user.id.clone().into(), now.clone().into()])?
    .run()
    .await?;

    // On DELIVERED: finalize rider earning, restaurant settlement, COD payment, and set rider back ONLINE
    if target == OrderStatus::Delivered {
        let base_fee = val_i64(order_row.get("delivery_fee_minor")).max(299);
        let earn_id = new_id("earn");
        db.prepare("INSERT INTO rider_earnings (id, rider_id, order_id, base_fee_minor, bonus_minor, tip_minor, total_minor, created_at) VALUES (?1, ?2, ?3, ?4, 0, 0, ?4, ?5)")
            .bind(&[earn_id.into(), rider_id.clone().into(), order_id.into(), d1_int(base_fee).into(), now.clone().into()])?
            .run()
            .await?;

        db.prepare("UPDATE riders SET availability = 'ONLINE', total_deliveries = total_deliveries + 1, available_balance_minor = available_balance_minor + ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[d1_int(base_fee).into(), now.clone().into(), rider_id.clone().into()])?
            .run()
            .await?;

        db.prepare("UPDATE rider_assignments SET status = 'COMPLETED' WHERE order_id = ?1 AND rider_id = ?2 AND status = 'ACCEPTED'")
            .bind(&[order_id.into(), rider_id.clone().into()])?
            .run()
            .await?;

        let pay_method = val_str(order_row.get("payment_method"));
        db.prepare("UPDATE orders SET payment_status = 'PAID', rider_payment_confirmed = 1, rider_payment_confirmed_at = ?1, updated_at = ?1 WHERE id = ?2")
            .bind(&[now.clone().into(), order_id.into()])?
            .run()
            .await?;
        let _ = db
            .prepare("UPDATE payments SET status = 'PAID', updated_at = ?1 WHERE order_id = ?2 AND status = 'PENDING'")
            .bind(&[now.clone().into(), order_id.into()])?
            .run()
            .await;

        // Record restaurant settlement entry (3-level recipe commission if enabled for restaurant, else standard)
        let rest_id = val_str(order_row.get("restaurant_id"));
        let gross = val_i64(order_row.get("subtotal_minor"));
        let rest_row = db
            .prepare("SELECT commission_bps, COALESCE(dynamic_commission_enabled, 0) AS dynamic_commission_enabled FROM restaurants WHERE id = ?1")
            .bind(&[rest_id.clone().into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await?;
        let comm_bps = rest_row.as_ref().map(|r| val_i64(r.get("commission_bps"))).unwrap_or(1500);
        let dynamic_enabled = rest_row.as_ref().map(|r| val_i64(r.get("dynamic_commission_enabled")) == 1).unwrap_or(false);

        let (commission, net, tier_label) = if dynamic_enabled {
            let item_rows = db
                .prepare(
                    "SELECT oi.total_price_minor,
                            COALESCE((
                              SELECT SUM(oi2.quantity)
                              FROM order_items oi2
                              JOIN orders o2 ON o2.id = oi2.order_id
                              WHERE oi2.menu_item_id = oi.menu_item_id
                                AND o2.status != 'CANCELLED'
                                AND o2.created_at >= datetime('now', '-30 days')
                            ), 0) AS monthly_orders
                     FROM order_items oi
                     WHERE oi.order_id = ?1",
                )
                .bind(&[order_id.into()])?
                .all()
                .await?
                .results::<HashMap<String, serde_json::Value>>()?;
            let pairs: Vec<(i64, i64)> = item_rows
                .iter()
                .map(|r| (val_i64(r.get("total_price_minor")), val_i64(r.get("monthly_orders"))))
                .collect();
            let (c, n) = crate::domain::pricing::calculate_dynamic_order_commission(&pairs);
            (c, n, "DYNAMIC_RECIPE_8_10_12")
        } else {
            let (c, n) = calculate_restaurant_settlement(gross, comm_bps);
            (c, n, "STANDARD")
        };

        let set_id = new_id("set");
        let _ = db
            .prepare("INSERT INTO restaurant_settlements (id, restaurant_id, order_id, payment_method, commission_tier, period_start, period_end, gross_sales_minor, commission_minor, net_payout_minor, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7, ?8, ?9, 'PENDING', ?6)")
            .bind(&[
                set_id.into(),
                rest_id.into(),
                order_id.into(),
                pay_method.into(),
                tier_label.into(),
                now.clone().into(),
                d1_int(gross).into(),
                d1_int(commission).into(),
                d1_int(net).into(),
            ])?
            .run()
            .await;
    }

    let rest_id_for_evt = val_str(order_row.get("restaurant_id"));
    let cust_id_for_evt = val_str(order_row.get("customer_id"));
    let event = RealtimeEvent {
        event_type: "ORDER_STATUS_UPDATED".to_string(),
        order_id: Some(order_id.to_string()),
        restaurant_id: Some(rest_id_for_evt.clone()),
        rider_id: Some(rider_id),
        customer_id: Some(cust_id_for_evt.clone()),
        payload: serde_json::json!({ "status": target.as_str() }),
        timestamp: now,
    };
    publish_event(env, &format!("order:{order_id}"), event.clone()).await;
    if !rest_id_for_evt.is_empty() {
        publish_event(env, &format!("restaurant:{rest_id_for_evt}"), event).await;
    }

    let disp_num = {
        let n = val_str(order_row.get("order_number"));
        if n.is_empty() { order_id.to_string() } else { n }
    };
    match target {
        OrderStatus::PickedUp => {
            crate::notifications::dispatch_event(
                env,
                &cust_id_for_evt,
                &crate::notifications::NotificationEvent::CustomerOrderPickedUp {
                    order_id: order_id.to_string(),
                    order_number: disp_num.clone(),
                },
                &format!("order:{order_id}:picked_up:customer"),
            )
            .await;
            if !rest_id_for_evt.is_empty() {
                crate::notifications::dispatch_to_restaurant(
                    env,
                    &rest_id_for_evt,
                    &crate::notifications::NotificationEvent::PartnerOrderPickedUp {
                        order_id: order_id.to_string(),
                        order_number: disp_num.clone(),
                    },
                    &format!("order:{order_id}:picked_up:partner"),
                )
                .await;
            }
        }
        OrderStatus::OutForDelivery => {
            crate::notifications::dispatch_event(
                env,
                &cust_id_for_evt,
                &crate::notifications::NotificationEvent::CustomerRiderApproaching {
                    order_id: order_id.to_string(),
                    order_number: disp_num.clone(),
                },
                &format!("order:{order_id}:out_for_delivery:customer"),
            )
            .await;
        }
        OrderStatus::Delivered => {
            crate::notifications::dispatch_event(
                env,
                &cust_id_for_evt,
                &crate::notifications::NotificationEvent::CustomerOrderDelivered {
                    order_id: order_id.to_string(),
                    order_number: disp_num,
                },
                &format!("order:{order_id}:delivered:customer"),
            )
            .await;
            crate::notifications::dispatch_event(
                env,
                &user.id,
                &crate::notifications::NotificationEvent::RiderEarningsCredited {
                    reference_id: order_id.to_string(),
                },
                &format!("order:{order_id}:earnings_credited:rider"),
            )
            .await;
        }
        _ => {}
    }

    json_ok(serde_json::json!({ "order_id": order_id, "status": target.as_str() }), 200)
}

pub async fn update_location(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id else {
        return json_err(403, "NO_RIDER", "No rider profile");
    };
    let body: LocationUpdateReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid location payload"),
    };

    let db = get_d1(env)?;
    let assigned = db
        .prepare("SELECT 1 FROM orders WHERE id = ?1 AND rider_id = ?2 AND status IN ('RIDER_ASSIGNED','PICKED_UP','OUT_FOR_DELIVERY') LIMIT 1")
        .bind(&[body.order_id.clone().into(), rider_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    if assigned.is_none() {
        return json_err(403, "FORBIDDEN", "Order is not actively assigned to this rider");
    }

    let id = new_id("trk");
    let now = now_utc();
    db.prepare("INSERT INTO delivery_tracking (id, order_id, rider_id, latitude, longitude, recorded_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
        .bind(&[id.into(), body.order_id.clone().into(), rider_id.clone().into(), body.latitude.into(), body.longitude.into(), now.clone().into()])?
        .run()
        .await?;

    let event = RealtimeEvent {
        event_type: "DELIVERY_LOCATION_UPDATED".to_string(),
        order_id: Some(body.order_id.clone()),
        restaurant_id: None,
        rider_id: Some(rider_id),
        customer_id: None,
        payload: serde_json::json!({ "latitude": body.latitude, "longitude": body.longitude }),
        timestamp: now,
    };
    publish_event(env, &format!("order:{}", body.order_id), event).await;

    json_ok(serde_json::json!({ "recorded": true }), 200)
}

pub async fn request_payout(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id else {
        return json_err(403, "NO_RIDER", "No rider profile");
    };
    let body: PayoutRequestReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid payout payload"),
    };
    if body.amount_minor <= 0 {
        return json_err(400, "VALIDATION_ERROR", "Payout amount must be positive");
    }

    let db = get_d1(env)?;
    let rider = db
        .prepare("SELECT available_balance_minor, payout_account_summary FROM riders WHERE id = ?1 LIMIT 1")
        .bind(&[rider_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .ok_or_else(|| Error::RustError("Rider not found".into()))?;

    let avail = val_i64(rider.get("available_balance_minor"));
    if body.amount_minor > avail {
        return json_err(400, "INSUFFICIENT_BALANCE", "Requested amount exceeds available balance");
    }

    let id = new_id("payo");
    let now = now_utc();
    let upd = db
        .prepare("UPDATE riders SET available_balance_minor = available_balance_minor - ?1, pending_balance_minor = pending_balance_minor + ?1, updated_at = ?2 WHERE id = ?3 AND available_balance_minor >= ?1")
        .bind(&[d1_int(body.amount_minor).into(), now.clone().into(), rider_id.clone().into()])?
        .run()
        .await?;
    if upd.meta()?.and_then(|m| m.changes).unwrap_or(0) != 1 {
        return json_err(409, "INSUFFICIENT_BALANCE", "Insufficient available balance");
    }

    db.prepare(
        "INSERT INTO rider_payouts (id, rider_id, amount_minor, status, payment_account_summary, requested_at)
         VALUES (?1, ?2, ?3, 'PENDING', ?4, ?5)"
    )
    .bind(&[id.clone().into(), rider_id.into(), d1_int(body.amount_minor).into(), val_str(rider.get("payout_account_summary")).into(), now.into()])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "id": id, "status": "PENDING" }), 201)
}

pub async fn update_vehicle_and_payout_account(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::Rider]) {
        return json_err(s, c, &m);
    }
    let Some(rider_id) = user.rider_id else {
        return json_err(403, "NO_RIDER", "No rider profile");
    };
    let body: UpdateVehicleReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid vehicle payload"),
    };

    let db = get_d1(env)?;
    if let Some(acc) = body.payout_account_summary {
        db.prepare("UPDATE riders SET payout_account_summary = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[acc.into(), now_utc().into(), rider_id.clone().into()])?
            .run()
            .await?;
    }

    let vid = new_id("veh");
    db.prepare("DELETE FROM rider_vehicles WHERE rider_id = ?1")
        .bind(&[rider_id.clone().into()])?
        .run()
        .await?;
    db.prepare("INSERT INTO rider_vehicles (id, rider_id, vehicle_type, make_model, plate_number, is_active) VALUES (?1, ?2, ?3, ?4, ?5, 1)")
        .bind(&[
            vid.into(),
            rider_id.into(),
            body.vehicle_type.into(),
            body.make_model.unwrap_or_default().into(),
            body.plate_number.unwrap_or_default().into(),
        ])?
        .run()
        .await?;

    json_ok(serde_json::json!({ "updated": true }), 200)
}

#[derive(Deserialize)]
pub struct RiderRegisterSelfReq {
    pub full_name: String,
    pub phone: String,
    pub rider_code: String,
    pub vehicle_type: Option<String>,
    pub email: Option<String>,
    pub make_model: Option<String>,
    pub plate_number: Option<String>,
    pub rc_number: Option<String>,
    pub rc_image_url: Option<String>,
    pub dl_number: Option<String>,
    pub dl_image_url: Option<String>,
    pub pan_number: Option<String>,
    pub pan_image_url: Option<String>,
    pub aadhaar_number: Option<String>,
    pub aadhaar_image_url: Option<String>,
}

fn validate_opt_storage_url(url: &Option<String>) -> std::result::Result<(), &'static str> {
    if let Some(u) = url.as_deref() {
        let trimmed = u.trim().to_lowercase();
        if trimmed.starts_with("data:") {
            return Err("Inline base64 images are not allowed in D1. Upload document images to Supabase Storage.");
        }
    }
    Ok(())
}

fn normalize_phone(phone: &str) -> String {
    phone.chars().filter(|c| c.is_ascii_digit()).collect()
}

const RIDER_HASH_ROUNDS: usize = 10_000;

fn hash_rider_secret_salted(secret: &str) -> String {
    use sha2::{Digest, Sha256};
    let salt = uuid::Uuid::new_v4().simple().to_string();
    let trimmed = secret.trim();
    let mut digest = Sha256::digest(format!("{salt}:{trimmed}").as_bytes());
    for _ in 1..RIDER_HASH_ROUNDS {
        let mut h = Sha256::new();
        h.update(&digest);
        h.update(salt.as_bytes());
        digest = h.finalize();
    }
    format!("v2:{salt}:{}", hex::encode(digest))
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ab = a.as_bytes();
    let bb = b.as_bytes();
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn verify_rider_secret(secret: &str, stored_hash: &str) -> (bool, bool) {
    use sha2::{Digest, Sha256};
    let trimmed = secret.trim();
    if let Some(rest) = stored_hash.strip_prefix("v2:") {
        let Some((salt, expected_hex)) = rest.split_once(':') else {
            return (false, false);
        };
        let mut digest = Sha256::digest(format!("{salt}:{trimmed}").as_bytes());
        for _ in 1..RIDER_HASH_ROUNDS {
            let mut h = Sha256::new();
            h.update(&digest);
            h.update(salt.as_bytes());
            digest = h.finalize();
        }
        return (constant_time_eq(&hex::encode(digest), expected_hex), false);
    }
    // Legacy unsalted SHA-256 verification (signals caller to upgrade hash transparently)
    let legacy = hex::encode(Sha256::digest(trimmed.as_bytes()));
    (constant_time_eq(&legacy, stored_hash), true)
}

fn hash_rider_code(code: &str) -> String {
    hash_rider_secret_salted(code)
}

pub async fn rider_register_self(mut req: Request, env: &Env) -> Result<Response> {
    let body: RiderRegisterSelfReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Name, phone number, and rider code are required"),
    };
    let full_name = body.full_name.trim().to_string();
    let phone = body.phone.trim().to_string();
    let phone_digits = normalize_phone(&phone);
    let rider_code = body.rider_code.trim().to_string();
    if full_name.is_empty() || phone_digits.len() < 6 || rider_code.len() < 4 {
        return json_err(400, "VALIDATION_ERROR", "Full name, valid phone number, and rider code (min 4 chars) are required");
    }

    for url in [
        &body.rc_image_url,
        &body.dl_image_url,
        &body.pan_image_url,
        &body.aadhaar_image_url,
    ] {
        if let Err(msg) = validate_opt_storage_url(url) {
            return json_err(400, "INVALID_IMAGE_URL", msg);
        }
    }

    let db = get_d1(env)?;
    let existing = db
        .prepare("SELECT u.id FROM users u JOIN riders r ON r.user_id = u.id WHERE REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(u.phone, ''), ' ', ''), '-', ''), '+', ''), '(', '') = ?1 LIMIT 1")
        .bind(&[phone_digits.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    if existing.is_some() {
        return json_err(409, "PHONE_EXISTS", "A rider with this phone number is already registered");
    }

    let mut uid = new_id("usr");
    let rider_id = new_id("rider");
    let veh_id = new_id("veh");
    let now = now_utc();
    let fb_uid = format!("rider-{}", uuid::Uuid::new_v4().simple());
    let supplied_email = body
        .email
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| s.contains('@'));
    let email = supplied_email
        .clone()
        .unwrap_or_else(|| format!("rider.{}.{}@decuise.rider", phone_digits, &uid[uid.len().saturating_sub(4)..]));

    // Allow a CUSTOMER to also register as a RIDER using the same email,
    // ONLY after proving email ownership via a recently consumed OTP (within 30 minutes).
    let mut reuse_existing_user = false;
    if supplied_email.is_some() {
        let cutoff = (chrono::Utc::now() - chrono::Duration::minutes(30))
            .format("%Y-%m-%dT%H:%M:%SZ")
            .to_string();
        let verified_otp = db
            .prepare(
                "SELECT id FROM email_otps
                 WHERE LOWER(email) = ?1 AND consumed_at IS NOT NULL AND consumed_at >= ?2
                 ORDER BY consumed_at DESC LIMIT 1",
            )
            .bind(&[email.clone().into(), cutoff.into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await?;
        if verified_otp.is_none() {
            return json_err(
                403,
                "EMAIL_NOT_VERIFIED",
                "Please verify your email address with OTP before submitting your application.",
            );
        }

        let email_row = db
            .prepare("SELECT id, role FROM users WHERE LOWER(email) = ?1 LIMIT 1")
            .bind(&[email.clone().into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await?;
        if let Some(u) = email_row {
            let existing_uid = val_str(u.get("id"));
            let existing_role = val_str(u.get("role"));
            let has_rider = db
                .prepare("SELECT id FROM riders WHERE user_id = ?1 LIMIT 1")
                .bind(&[existing_uid.clone().into()])?
                .first::<HashMap<String, serde_json::Value>>(None)
                .await?;
            if has_rider.is_some() || existing_role == "RIDER" {
                return json_err(409, "EMAIL_EXISTS", "A rider account with this email address is already registered.");
            }
            // Existing Customer (or other non-rider role): reuse user_id so both Customer & Rider logins work.
            uid = existing_uid;
            reuse_existing_user = true;
        }
    }

    let code_hash = hash_rider_code(&rider_code);
    let vehicle_type = body.vehicle_type.unwrap_or_else(|| "SCOOTER".to_string());
    let make_model = body.make_model.unwrap_or_default().trim().to_string();
    let plate_number = body.plate_number.unwrap_or_default().trim().to_uppercase();

    if !reuse_existing_user {
        db.prepare("INSERT INTO users (id, firebase_uid, email, phone, full_name, role, status, email_verified, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, 'RIDER', 'ACTIVE', 1, ?6, ?6)")
            .bind(&[uid.clone().into(), fb_uid.into(), email.clone().into(), phone.clone().into(), full_name.clone().into(), now.clone().into()])?
            .run()
            .await?;
    } else {
        // Fill phone if the existing customer account didn't have one yet, without altering their role.
        let _ = db
            .prepare("UPDATE users SET phone = COALESCE(NULLIF(TRIM(phone), ''), ?1), updated_at = ?2 WHERE id = ?3")
            .bind(&[phone.clone().into(), now.clone().into(), uid.clone().into()])?
            .run()
            .await;
    }

    db.prepare("INSERT INTO riders (id, user_id, availability, status, approval_status, login_code, login_code_hash, source, created_at, updated_at) VALUES (?1, ?2, 'OFFLINE', 'PENDING', 'PENDING', ?3, ?4, 'SELF_SIGNUP', ?5, ?5)")
        .bind(&[rider_id.clone().into(), uid.clone().into(), rider_code.into(), code_hash.into(), now.clone().into()])?
        .run()
        .await?;

    db.prepare("INSERT INTO rider_vehicles (id, rider_id, vehicle_type, make_model, plate_number, is_active) VALUES (?1, ?2, ?3, ?4, ?5, 1)")
        .bind(&[veh_id.into(), rider_id.clone().into(), vehicle_type.into(), make_model.into(), plate_number.into()])?
        .run()
        .await?;

    // Save KYC metadata & Supabase Storage URLs into rider_kyc_documents (best-effort until migration 0012 is applied)
    let kyc_id = new_id("kyc");
    let _ = db
        .prepare(
            "INSERT INTO rider_kyc_documents
             (id, rider_id, user_id, full_name_gov_id, email, email_verified, phone,
              rc_number, rc_image_url, dl_number, dl_image_url,
              pan_number, pan_image_url, aadhaar_number, aadhaar_image_url,
              verification_status, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 'PENDING', ?15, ?15)",
        )
        .bind(&[
            kyc_id.into(),
            rider_id.clone().into(),
            uid.into(),
            full_name.into(),
            email.into(),
            phone.into(),
            body.rc_number.unwrap_or_default().trim().to_uppercase().into(),
            body.rc_image_url.unwrap_or_default().trim().into(),
            body.dl_number.unwrap_or_default().trim().to_uppercase().into(),
            body.dl_image_url.unwrap_or_default().trim().into(),
            body.pan_number.unwrap_or_default().trim().to_uppercase().into(),
            body.pan_image_url.unwrap_or_default().trim().into(),
            body.aadhaar_number.unwrap_or_default().trim().into(),
            body.aadhaar_image_url.unwrap_or_default().trim().into(),
            now.into(),
        ])?
        .run()
        .await;

    json_ok(
        serde_json::json!({
            "rider_id": rider_id,
            "approval_status": "PENDING",
            "message": "Application & documents submitted. Admin approval is required to activate your rider account."
        }),
        201,
    )
}

#[derive(Deserialize)]
pub struct RiderLoginCodeReq {
    pub full_name: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub password: Option<String>,
    pub rider_code: Option<String>,
}

pub async fn rider_login_with_code(mut req: Request, env: &Env) -> Result<Response> {
    let body: RiderLoginCodeReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Email and password are required"),
    };

    let secret_raw = body
        .password
        .as_deref()
        .or(body.rider_code.as_deref())
        .unwrap_or("")
        .trim();
    if secret_raw.is_empty() {
        return json_err(400, "VALIDATION_ERROR", "Password is required");
    }

    let db = get_d1(env)?;
    let email_opt = body
        .email
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .filter(|s| !s.is_empty());

    let row = if let Some(email) = email_opt {
        db.prepare(
            "SELECT u.id as user_id, u.email, u.phone, u.full_name, u.role, u.status as user_status,
                    r.id as rider_id, r.status as rider_status, r.approval_status, r.login_code_hash
             FROM users u
             JOIN riders r ON r.user_id = u.id
             WHERE LOWER(u.email) = ?1
             LIMIT 1",
        )
        .bind(&[email.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
    } else {
        let phone_digits = normalize_phone(body.phone.as_deref().unwrap_or(""));
        if phone_digits.is_empty() {
            return json_err(400, "VALIDATION_ERROR", "Email or phone number is required");
        }
        db.prepare(
            "SELECT u.id as user_id, u.email, u.phone, u.full_name, u.role, u.status as user_status,
                    r.id as rider_id, r.status as rider_status, r.approval_status, r.login_code_hash
             FROM users u
             JOIN riders r ON r.user_id = u.id
             WHERE REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(u.phone, ''), ' ', ''), '-', ''), '+', ''), '(', '') = ?1
             LIMIT 1",
        )
        .bind(&[phone_digits.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
    };

    let Some(r) = row else {
        return json_err(401, "INVALID_CREDENTIALS", "Invalid email/phone or password");
    };

    if let Some(name) = &body.full_name {
        let trimmed = name.trim();
        if !trimmed.is_empty() && val_str(r.get("full_name")).trim().to_lowercase() != trimmed.to_lowercase() {
            return json_err(401, "INVALID_CREDENTIALS", "Invalid email/phone or password");
        }
    }

    let stored_hash = val_str(r.get("login_code_hash"));
    let (valid, needs_upgrade) = verify_rider_secret(secret_raw, &stored_hash);
    if !valid {
        return json_err(401, "INVALID_CREDENTIALS", "Invalid email/phone or password");
    }

    let approval = val_str(r.get("approval_status"));
    if approval == "PENDING" {
        return json_err(403, "PENDING_APPROVAL", "Your rider application is pending admin approval.");
    }
    if approval != "APPROVED" || val_str(r.get("rider_status")) != "ACTIVE" {
        return json_err(403, "ACCOUNT_INACTIVE", "Rider account is not active or was rejected.");
    }

    let user_id = val_str(r.get("user_id"));
    let rider_id = val_str(r.get("rider_id"));
    let session_hash = if needs_upgrade {
        let upgraded = hash_rider_secret_salted(secret_raw);
        let now = now_utc();
        let _ = db
            .prepare("UPDATE riders SET login_code_hash = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[upgraded.clone().into(), now.into(), rider_id.clone().into()])?
            .run()
            .await;
        upgraded
    } else {
        stored_hash
    };
    let token = match crate::auth::issue_rider_session_token(&user_id, &session_hash, env) {
        Ok(t) => t,
        Err((s, c, m)) => return json_err(s, c, &m),
    };

    let mut resp = json_ok(
        serde_json::json!({
            "token": token,
            "user_id": user_id,
            "email": val_str(r.get("email")),
            "phone": val_str(r.get("phone")),
            "full_name": val_str(r.get("full_name")),
            "role": "RIDER",
            "rider_id": val_str(r.get("rider_id")),
            "status": val_str(r.get("user_status")),
        }),
        200,
    )?;
    let _ = resp.headers_mut().append(
        "Set-Cookie",
        &format!("decuise_rider_session={token}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=604800"),
    );
    Ok(resp)
}
