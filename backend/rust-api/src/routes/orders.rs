use crate::auth::authenticate_request;
use crate::domain::models::{OrderStatus, PlatformSettings, UserRole};
use crate::domain::pricing::{calculate_order_totals, CouponSpec, PricedAddon, PricedLineItem};
use crate::domain::state_machine::validate_order_transition;
use crate::realtime::{publish_event, RealtimeEvent};
use crate::utils::{d1_int, get_d1, json_err, json_ok, new_id, now_utc, val_bool, val_i64, val_str};
use serde::Deserialize;
use std::collections::HashMap;
use worker::*;

#[derive(Deserialize)]
pub struct CartItemReq {
    pub menu_item_id: String,
    pub variant_id: Option<String>,
    pub addon_ids: Vec<String>,
    pub quantity: i64,
    pub instructions: Option<String>,
}

#[derive(Deserialize)]
pub struct CartCalculateReq {
    pub restaurant_id: String,
    pub items: Vec<CartItemReq>,
    pub coupon_code: Option<String>,
    pub delivery_address_id: Option<String>,
    pub customer_latitude: Option<f64>,
    pub customer_longitude: Option<f64>,
}

fn haversine_road_km(lat1: f64, lon1: f64, lat2: f64, lon2: f64) -> f64 {
    let r = 6371.0_f64;
    let d_lat = (lat2 - lat1).to_radians();
    let d_lon = (lon2 - lon1).to_radians();
    let a = (d_lat / 2.0).sin().powi(2)
        + lat1.to_radians().cos() * lat2.to_radians().cos() * (d_lon / 2.0).sin().powi(2);
    let c = 2.0 * a.sqrt().atan2((1.0 - a).sqrt());
    (r * c) * 1.25
}

fn parse_coord(v: Option<&serde_json::Value>) -> Option<f64> {
    v.and_then(|val| val.as_f64().or_else(|| val.as_str().and_then(|s| s.parse::<f64>().ok())))
}

fn resolve_delivery_fee_minor(
    settings: &PlatformSettings,
    rest_row: &HashMap<String, serde_json::Value>,
    addr_row: Option<&HashMap<String, serde_json::Value>>,
    fallback_coords: Option<(f64, f64)>,
) -> (i64, Option<f64>) {
    if settings.delivery_fee_per_km_minor > 0 {
        let r_lat = parse_coord(rest_row.get("latitude"));
        let r_lng = parse_coord(rest_row.get("longitude"));
        let addr_lat = addr_row.and_then(|a| parse_coord(a.get("latitude")));
        let addr_lng = addr_row.and_then(|a| parse_coord(a.get("longitude")));
        let (a_lat, a_lng) = match (addr_lat, addr_lng) {
            (Some(la), Some(lo)) if la != 0.0 || lo != 0.0 => (Some(la), Some(lo)),
            _ => match fallback_coords {
                Some((la, lo)) if la != 0.0 || lo != 0.0 => (Some(la), Some(lo)),
                _ => (None, None),
            },
        };
        if let (Some(rlat), Some(rlng), Some(alat), Some(alng)) = (r_lat, r_lng, a_lat, a_lng) {
            if (rlat != 0.0 || rlng != 0.0) && (alat != 0.0 || alng != 0.0) {
                let km = haversine_road_km(rlat, rlng, alat, alng);
                let display_km = ((km * 10.0).round() / 10.0).max(0.1);
                let fee = (display_km * settings.delivery_fee_per_km_minor as f64).round() as i64;
                return (fee, Some(display_km));
            }
        }
        return (settings.delivery_fee_per_km_minor, None);
    }
    (settings.default_delivery_fee_minor, None)
}

fn resolve_platform_fee_minor(settings: &PlatformSettings, subtotal_minor: i64) -> i64 {
    if settings.platform_fee_bps > 0 {
        (subtotal_minor * settings.platform_fee_bps + 5000) / 10000
    } else {
        0
    }
}

#[derive(Deserialize)]
pub struct PlaceOrderReq {
    pub restaurant_id: String,
    pub items: Vec<CartItemReq>,
    pub delivery_address_id: String,
    pub payment_method: String,
    pub coupon_code: Option<String>,
    pub special_instructions: Option<String>,
    pub idempotency_key: Option<String>,
}

async fn load_platform_settings(db: &D1Database) -> PlatformSettings {
    if let Ok(Some(row)) = db
        .prepare("SELECT value_json FROM platform_settings WHERE key = 'config' LIMIT 1")
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
    {
        if let Ok(cfg) = serde_json::from_str::<PlatformSettings>(&val_str(row.get("value_json"))) {
            return cfg;
        }
    }
    PlatformSettings::default()
}

async fn price_cart_items(
    db: &D1Database,
    restaurant_id: &str,
    items: &[CartItemReq],
) -> std::result::Result<Vec<PricedLineItem>, (u16, &'static str, String)> {
    if items.is_empty() {
        return Err((400, "EMPTY_CART", "Cart cannot be empty".into()));
    }

    let mut priced = Vec::new();
    for item in items {
        if item.quantity <= 0 || item.quantity > 50 {
            return Err((400, "INVALID_QUANTITY", "Quantity must be between 1 and 50".into()));
        }

        let row = db
            .prepare("SELECT id, name, price_minor, is_available FROM menu_items WHERE id = ?1 AND restaurant_id = ?2 LIMIT 1")
            .bind(&[item.menu_item_id.clone().into(), restaurant_id.into()])
            .map_err(|e| (500, "DB_ERROR", e.to_string()))?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await
            .map_err(|e| (500, "DB_ERROR", e.to_string()))?
            .ok_or((404, "ITEM_NOT_FOUND", format!("Menu item {} not found", item.menu_item_id)))?;

        if !val_bool(row.get("is_available")) {
            return Err((400, "ITEM_UNAVAILABLE", format!("{} is currently unavailable", val_str(row.get("name")))));
        }

        let mut unit_price = val_i64(row.get("price_minor"));
        let mut variant_name = None;

        if let Some(vid) = &item.variant_id {
            if !vid.is_empty() {
                let vrow = db
                    .prepare("SELECT name, price_delta_minor FROM menu_item_variants WHERE id = ?1 AND menu_item_id = ?2 LIMIT 1")
                    .bind(&[vid.clone().into(), item.menu_item_id.clone().into()])
                    .map_err(|e| (500, "DB_ERROR", e.to_string()))?
                    .first::<HashMap<String, serde_json::Value>>(None)
                    .await
                    .map_err(|e| (500, "DB_ERROR", e.to_string()))?
                    .ok_or((400, "INVALID_VARIANT", "Invalid menu item variant".into()))?;
                unit_price += val_i64(vrow.get("price_delta_minor"));
                variant_name = Some(val_str(vrow.get("name")));
            }
        }

        let mut addons = Vec::new();
        for aid in &item.addon_ids {
            let arow = db
                .prepare("SELECT id, name, price_minor FROM menu_addons WHERE id = ?1 AND menu_item_id = ?2 AND is_available = 1 LIMIT 1")
                .bind(&[aid.clone().into(), item.menu_item_id.clone().into()])
                .map_err(|e| (500, "DB_ERROR", e.to_string()))?
                .first::<HashMap<String, serde_json::Value>>(None)
                .await
                .map_err(|e| (500, "DB_ERROR", e.to_string()))?;
            if let Some(ar) = arow {
                let ap = val_i64(ar.get("price_minor"));
                unit_price += ap;
                addons.push(PricedAddon {
                    id: val_str(ar.get("id")),
                    name: val_str(ar.get("name")),
                    price_minor: ap,
                });
            }
        }

        priced.push(PricedLineItem {
            menu_item_id: item.menu_item_id.clone(),
            name: val_str(row.get("name")),
            variant_id: item.variant_id.clone(),
            variant_name,
            addons,
            quantity: item.quantity,
            unit_price_minor: unit_price,
            line_total_minor: unit_price * item.quantity,
            instructions: item.instructions.clone(),
        });
    }

    Ok(priced)
}

async fn resolve_discount_for_restaurant(
    db: &D1Database,
    restaurant_id: &str,
    priced: &[PricedLineItem],
    subtotal_minor: i64,
    code: Option<&str>,
) -> Option<(String, i64)> {
    let raw = code?.trim().to_uppercase();
    if raw.is_empty() {
        return None;
    }

    // 1. Check restaurant-scoped Offer Zone offers first (never cross-applies to other restaurants)
    if let Ok(Some(row)) = db
        .prepare(
            "SELECT code, scope, menu_item_id, discount_type, discount_value, min_order_minor, max_discount_minor
             FROM restaurant_offers
             WHERE restaurant_id = ?1 AND UPPER(code) = ?2 AND is_active = 1
             LIMIT 1",
        )
        .bind(&[restaurant_id.into(), raw.clone().into()])
        .ok()?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
    {
        let min_order = val_i64(row.get("min_order_minor"));
        if subtotal_minor >= min_order {
            let scope = val_str(row.get("scope"));
            let base_amount = if scope == "ITEM" {
                let target_item_id = val_str(row.get("menu_item_id"));
                priced
                    .iter()
                    .filter(|i| i.menu_item_id == target_item_id)
                    .map(|i| i.line_total_minor)
                    .sum()
            } else {
                subtotal_minor
            };

            if base_amount > 0 {
                let dtype = val_str(row.get("discount_type"));
                let dval = val_i64(row.get("discount_value"));
                let mut discount = if dtype == "PERCENT" {
                    (base_amount * dval) / 100
                } else {
                    dval
                };
                if let Some(max_d) = row.get("max_discount_minor").and_then(|v| v.as_i64()) {
                    if max_d > 0 {
                        discount = discount.min(max_d);
                    }
                }
                discount = discount.clamp(0, base_amount);
                if discount > 0 {
                    return Some((val_str(row.get("code")), discount));
                }
            }
        }
        return None;
    }

    None
}

async fn load_coupon(db: &D1Database, code: Option<&str>) -> Option<CouponSpec> {
    let raw = code?.trim().to_uppercase();
    if raw.is_empty() {
        return None;
    }
    let row = db
        .prepare("SELECT code, discount_type, discount_value, min_order_minor, max_discount_minor FROM coupons WHERE UPPER(code) = ?1 AND is_active = 1 LIMIT 1")
        .bind(&[raw.into()])
        .ok()?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await
        .ok()??;

    Some(CouponSpec {
        code: val_str(row.get("code")),
        discount_type: val_str(row.get("discount_type")),
        discount_value: val_i64(row.get("discount_value")),
        min_order_minor: val_i64(row.get("min_order_minor")),
        max_discount_minor: row.get("max_discount_minor").and_then(|v| v.as_i64()),
    })
}

pub async fn calculate_cart(mut req: Request, env: &Env) -> Result<Response> {
    let body: CartCalculateReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid cart payload"),
    };
    let db = get_d1(env)?;

    let rest = db
        .prepare("SELECT id, packaging_fee_minor, is_open, status, latitude, longitude FROM restaurants WHERE id = ?1 LIMIT 1")
        .bind(&[body.restaurant_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(rest_row) = rest else {
        return json_err(404, "RESTAURANT_NOT_FOUND", "Restaurant not found");
    };

    let addr_row = if let Some(addr_id) = body.delivery_address_id.as_deref().filter(|s| !s.trim().is_empty()) {
        db.prepare("SELECT latitude, longitude FROM user_addresses WHERE id = ?1 LIMIT 1")
            .bind(&[addr_id.into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await
            .ok()
            .flatten()
    } else {
        None
    };

    let priced = match price_cart_items(&db, &body.restaurant_id, &body.items).await {
        Ok(p) => p,
        Err((s, c, m)) => return json_err(s, c, &m),
    };

    let settings = load_platform_settings(&db).await;
    let pkg_fee = val_i64(rest_row.get("packaging_fee_minor"));
    let subtotal_preview: i64 = priced.iter().map(|i| i.line_total_minor).sum();
    let fallback_coords = match (body.customer_latitude, body.customer_longitude) {
        (Some(la), Some(lo)) if la.is_finite() && lo.is_finite() => Some((la, lo)),
        _ => None,
    };
    let (delivery_fee_minor, distance_km) = resolve_delivery_fee_minor(&settings, &rest_row, addr_row.as_ref(), fallback_coords);
    let platform_fee_minor = resolve_platform_fee_minor(&settings, subtotal_preview);

    let rest_offer = resolve_discount_for_restaurant(
        &db,
        &body.restaurant_id,
        &priced,
        subtotal_preview,
        body.coupon_code.as_deref(),
    )
    .await;
    let coupon = if rest_offer.is_none() {
        load_coupon(&db, body.coupon_code.as_deref()).await
    } else {
        None
    };

    let packing_charges_minor = settings.packing_charges_minor.max(0);
    let mut totals = calculate_order_totals(
        &priced,
        pkg_fee,
        delivery_fee_minor,
        platform_fee_minor,
        settings.tax_bps,
        coupon.as_ref(),
    );
    totals.total_minor = (totals.total_minor + packing_charges_minor).max(0);
    let applied_coupon = if let Some((offer_code, offer_disc)) = rest_offer {
        totals.discount_minor = offer_disc;
        totals.total_minor = (totals.subtotal_minor
            + totals.restaurant_charges_minor
            + packing_charges_minor
            + totals.delivery_fee_minor
            + totals.platform_fee_minor
            + totals.tax_minor
            - totals.discount_minor)
            .max(0);
        Some(offer_code)
    } else {
        coupon.filter(|_| totals.discount_minor > 0).map(|c| c.code)
    };

    json_ok(
        serde_json::json!({
            "restaurant_id": body.restaurant_id,
            "items": priced,
            "subtotal_minor": totals.subtotal_minor,
            "restaurant_charges_minor": totals.restaurant_charges_minor,
            "packing_charges_minor": packing_charges_minor,
            "delivery_fee_minor": totals.delivery_fee_minor,
            "platform_fee_minor": totals.platform_fee_minor,
            "tax_minor": totals.tax_minor,
            "discount_minor": totals.discount_minor,
            "total_minor": totals.total_minor,
            "distance_km": distance_km,
            "applied_coupon": applied_coupon,
            "currency": settings.currency
        }),
        200,
    )
}

pub async fn place_order(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if user.role != UserRole::Customer {
        return json_err(403, "FORBIDDEN", "Only customers can place orders");
    }

    let header_idem = req.headers().get("Idempotency-Key").ok().flatten();
    let body: PlaceOrderReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid order payload"),
    };

    let idempotency_key = body
        .idempotency_key
        .clone()
        .or(header_idem)
        .unwrap_or_else(|| new_id("idem"));

    let db = get_d1(env)?;

    // Idempotency check
    if let Some(existing) = db
        .prepare("SELECT id, order_number, status, total_minor FROM orders WHERE idempotency_key = ?1 LIMIT 1")
        .bind(&[idempotency_key.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
    {
        return json_ok(existing, 200);
    }

    let rest = db
        .prepare("SELECT id, name, packaging_fee_minor, min_order_minor, is_open, is_delivery_enabled, status, latitude, longitude FROM restaurants WHERE id = ?1 LIMIT 1")
        .bind(&[body.restaurant_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(rest_row) = rest else {
        return json_err(404, "RESTAURANT_NOT_FOUND", "Restaurant not found");
    };
    if val_str(rest_row.get("status")) != "ACTIVE" || !val_bool(rest_row.get("is_open")) {
        return json_err(400, "RESTAURANT_CLOSED", "Restaurant is currently closed or inactive");
    }

    let addr = db
        .prepare("SELECT line1, line2, city, state, postal_code, delivery_instructions, latitude, longitude FROM user_addresses WHERE id = ?1 AND user_id = ?2 LIMIT 1")
        .bind(&[body.delivery_address_id.clone().into(), user.id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(addr_row) = addr else {
        return json_err(400, "INVALID_ADDRESS", "Selected delivery address not found");
    };
    let address_snapshot = format!(
        "{}, {}, {} {}",
        val_str(addr_row.get("line1")),
        val_str(addr_row.get("city")),
        val_str(addr_row.get("state")),
        val_str(addr_row.get("postal_code"))
    );

    let priced = match price_cart_items(&db, &body.restaurant_id, &body.items).await {
        Ok(p) => p,
        Err((s, c, m)) => return json_err(s, c, &m),
    };

    let settings = load_platform_settings(&db).await;
    let pkg_fee = val_i64(rest_row.get("packaging_fee_minor"));
    let subtotal_preview: i64 = priced.iter().map(|i| i.line_total_minor).sum();
    let (delivery_fee_minor, _) = resolve_delivery_fee_minor(&settings, &rest_row, Some(&addr_row), None);
    let platform_fee_minor = resolve_platform_fee_minor(&settings, subtotal_preview);

    let rest_offer = resolve_discount_for_restaurant(
        &db,
        &body.restaurant_id,
        &priced,
        subtotal_preview,
        body.coupon_code.as_deref(),
    )
    .await;
    let coupon = if rest_offer.is_none() {
        load_coupon(&db, body.coupon_code.as_deref()).await
    } else {
        None
    };

    let packing_charges_minor = settings.packing_charges_minor.max(0);
    let mut totals = calculate_order_totals(
        &priced,
        pkg_fee + packing_charges_minor,
        delivery_fee_minor,
        platform_fee_minor,
        settings.tax_bps,
        coupon.as_ref(),
    );
    let applied_coupon_code = if let Some((offer_code, offer_disc)) = rest_offer {
        totals.discount_minor = offer_disc;
        totals.total_minor = (totals.subtotal_minor
            + totals.restaurant_charges_minor
            + totals.delivery_fee_minor
            + totals.platform_fee_minor
            + totals.tax_minor
            - totals.discount_minor)
            .max(0);
        offer_code
    } else {
        coupon.filter(|_| totals.discount_minor > 0).map(|c| c.code).unwrap_or_default()
    };

    let min_order = val_i64(rest_row.get("min_order_minor")).max(settings.min_order_minor);
    if totals.subtotal_minor < min_order {
        return json_err(400, "MIN_ORDER_NOT_MET", "Subtotal is below the minimum order amount");
    }

    if body.payment_method == "CASH_ON_DELIVERY" {
        if !settings.cod_enabled {
            return json_err(400, "COD_DISABLED", "Cash on Delivery is currently disabled by Admin");
        }
        if totals.total_minor > settings.cod_max_order_minor {
            return json_err(400, "COD_LIMIT_EXCEEDED", "Order total exceeds maximum Cash on Delivery limit");
        }
    }

    let order_id = new_id("ord");
    let order_number = format!("DEC-{}", &uuid::Uuid::new_v4().simple().to_string()[..8].to_uppercase());
    let now = now_utc();
    let payment_status = "PENDING";
    let pickup_otp = crate::utils::generate_unique_6_digit_pin(None);
    let delivery_otp = crate::utils::generate_unique_6_digit_pin(Some(&pickup_otp));

    db.prepare(
        "INSERT INTO orders (id, order_number, idempotency_key, customer_id, restaurant_id, status, payment_status, payment_method, delivery_address_snapshot, subtotal_minor, restaurant_charges_minor, delivery_fee_minor, platform_fee_minor, tax_minor, discount_minor, total_minor, currency, coupon_code, special_instructions, pickup_otp, delivery_otp, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 'PENDING', ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?21)"
    )
    .bind(&[
        order_id.clone().into(),
        order_number.clone().into(),
        idempotency_key.into(),
        user.id.clone().into(),
        body.restaurant_id.clone().into(),
        payment_status.into(),
        body.payment_method.clone().into(),
        address_snapshot.into(),
        d1_int(totals.subtotal_minor).into(),
        d1_int(totals.restaurant_charges_minor).into(),
        d1_int(totals.delivery_fee_minor).into(),
        d1_int(totals.platform_fee_minor).into(),
        d1_int(totals.tax_minor).into(),
        d1_int(totals.discount_minor).into(),
        d1_int(totals.total_minor).into(),
        settings.currency.clone().into(),
        applied_coupon_code.into(),
        body.special_instructions.unwrap_or_default().into(),
        pickup_otp.into(),
        delivery_otp.into(),
        now.clone().into(),
    ])?
    .run()
    .await?;

    for item in &priced {
        let oi_id = new_id("oi");
        db.prepare(
            "INSERT INTO order_items (id, order_id, menu_item_id, item_name, variant_id, variant_name, quantity, unit_price_minor, total_price_minor, instructions)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)"
        )
        .bind(&[
            oi_id.clone().into(),
            order_id.clone().into(),
            item.menu_item_id.clone().into(),
            item.name.clone().into(),
            crate::utils::d1_opt_str(item.variant_id.as_deref()),
            item.variant_name.clone().unwrap_or_default().into(),
            d1_int(item.quantity).into(),
            d1_int(item.unit_price_minor).into(),
            d1_int(item.line_total_minor).into(),
            item.instructions.clone().unwrap_or_default().into(),
        ])?
        .run()
        .await?;

        for addon in &item.addons {
            let oia_id = new_id("oia");
            db.prepare("INSERT INTO order_item_addons (id, order_item_id, addon_id, addon_name, price_minor) VALUES (?1, ?2, ?3, ?4, ?5)")
                .bind(&[oia_id.into(), oi_id.clone().into(), addon.id.clone().into(), addon.name.clone().into(), d1_int(addon.price_minor).into()])?
                .run()
                .await?;
        }
    }

    let hist_id = new_id("osh");
    db.prepare(
        "INSERT INTO order_status_history (id, order_id, from_status, to_status, changed_by_user_id, changed_by_role, note, created_at)
         VALUES (?1, ?2, NULL, 'PENDING', ?3, 'CUSTOMER', 'Order placed', ?4)"
    )
    .bind(&[hist_id.into(), order_id.clone().into(), user.id.clone().into(), now.clone().into()])?
    .run()
    .await?;

    if body.payment_method == "CASH_ON_DELIVERY" {
        let cod_pay_id = new_id("pay");
        let cod_idem = format!("cod_{order_id}");
        db.prepare(
            "INSERT INTO payments (id, order_id, customer_id, amount_minor, currency, method, status, provider, idempotency_key, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 'CASH_ON_DELIVERY', 'PENDING', 'cod', ?6, ?7, ?7)"
        )
        .bind(&[
            cod_pay_id.into(),
            order_id.clone().into(),
            user.id.clone().into(),
            d1_int(totals.total_minor).into(),
            settings.currency.clone().into(),
            cod_idem.into(),
            now.clone().into(),
        ])?
        .run()
        .await?;
    }

    let customer_uid = user.id.clone();
    let event = RealtimeEvent {
        event_type: "ORDER_CREATED".to_string(),
        order_id: Some(order_id.clone()),
        restaurant_id: Some(body.restaurant_id.clone()),
        rider_id: None,
        customer_id: Some(user.id),
        payload: serde_json::json!({ "order_number": order_number, "total_minor": totals.total_minor }),
        timestamp: now,
    };
    publish_event(env, &format!("restaurant:{}", body.restaurant_id), event.clone()).await;
    publish_event(env, "admin:live", event).await;

    // Event-driven notifications (persisted in-app + FCM push if configured)
    crate::notifications::dispatch_event(
        env,
        &customer_uid,
        &crate::notifications::NotificationEvent::CustomerOrderPlaced {
            order_id: order_id.clone(),
            order_number: order_number.clone(),
        },
        &format!("order:{order_id}:placed:customer"),
    )
    .await;
    crate::notifications::dispatch_to_restaurant(
        env,
        &body.restaurant_id,
        &crate::notifications::NotificationEvent::PartnerNewOrder {
            order_id: order_id.clone(),
            order_number: order_number.clone(),
        },
        &format!("order:{order_id}:placed:partner"),
    )
    .await;

    json_ok(
        serde_json::json!({
            "id": order_id,
            "order_number": order_number,
            "status": "PENDING",
            "payment_status": payment_status,
            "total_minor": totals.total_minor,
            "currency": settings.currency
        }),
        201,
    )
}

pub async fn list_orders(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;

    let res = match user.role {
        UserRole::Customer => {
            db.prepare(
                "SELECT o.*, r.name as restaurant_name FROM orders o JOIN restaurants r ON o.restaurant_id = r.id WHERE o.customer_id = ?1 ORDER BY o.created_at DESC LIMIT 50"
            )
            .bind(&[user.id.into()])?
            .all()
            .await?
        }
        UserRole::RestaurantOwner | UserRole::RestaurantStaff => {
            let Some(rest_id) = user.restaurant_id else {
                return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
            };
            db.prepare(
                "SELECT o.*, u.full_name as customer_name, u.phone as customer_phone FROM orders o JOIN users u ON o.customer_id = u.id WHERE o.restaurant_id = ?1 ORDER BY o.created_at DESC LIMIT 100"
            )
            .bind(&[rest_id.into()])?
            .all()
            .await?
        }
        UserRole::Rider => {
            let Some(rider_id) = user.rider_id else {
                return json_err(403, "NO_RIDER", "No rider profile");
            };
            db.prepare(
                "SELECT o.*, r.name as restaurant_name FROM orders o JOIN restaurants r ON o.restaurant_id = r.id WHERE o.rider_id = ?1 ORDER BY o.created_at DESC LIMIT 50"
            )
            .bind(&[rider_id.into()])?
            .all()
            .await?
        }
        ref r if r.is_admin() => {
            db.prepare(
                "SELECT o.*, r.name as restaurant_name, u.full_name as customer_name FROM orders o JOIN restaurants r ON o.restaurant_id = r.id JOIN users u ON o.customer_id = u.id ORDER BY o.created_at DESC LIMIT 100"
            )
            .all()
            .await?
        }
        _ => return json_err(403, "FORBIDDEN", "Access denied"),
    };

    let mut rows = res.results::<HashMap<String, serde_json::Value>>()?;
    for row in rows.iter_mut() {
        let mut p_otp = val_str(row.get("pickup_otp"));
        let mut d_otp = val_str(row.get("delivery_otp"));
        let mut backfilled = false;
        if !crate::utils::is_valid_unique_6_digit_pin(&p_otp) {
            p_otp = crate::utils::generate_unique_6_digit_pin(if crate::utils::is_valid_unique_6_digit_pin(&d_otp) { Some(&d_otp) } else { None });
            backfilled = true;
        }
        if !crate::utils::is_valid_unique_6_digit_pin(&d_otp) || d_otp == p_otp {
            d_otp = crate::utils::generate_unique_6_digit_pin(Some(&p_otp));
            backfilled = true;
        }
        if backfilled {
            let oid = val_str(row.get("id"));
            if !oid.is_empty() {
                let _ = db
                    .prepare("UPDATE orders SET pickup_otp = ?1, delivery_otp = ?2 WHERE id = ?3")
                    .bind(&[p_otp.clone().into(), d_otp.clone().into(), oid.into()])?
                    .run()
                    .await;
            }
        }
        row.insert("pickup_otp".to_string(), serde_json::Value::String(p_otp));
        row.insert("delivery_otp".to_string(), serde_json::Value::String(d_otp));
        match user.role {
            UserRole::Customer => {
                row.remove("pickup_otp");
            }
            UserRole::RestaurantOwner | UserRole::RestaurantStaff => {
                row.remove("delivery_otp");
            }
            UserRole::Rider => {
                row.remove("pickup_otp");
                row.remove("delivery_otp");
            }
            _ => {}
        }
    }
    json_ok(rows, 200)
}

pub async fn get_order_details(req: Request, env: &Env, order_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let db = get_d1(env)?;

    let order = db
        .prepare(
            "SELECT o.*, r.name as restaurant_name, r.address_line1 as restaurant_address, r.phone as restaurant_phone,
                    r.latitude as restaurant_latitude, r.longitude as restaurant_longitude,
                    cu.full_name as customer_name, cu.phone as customer_phone, cu.email as customer_email,
                    ru.full_name as rider_name, ru.phone as rider_phone, ru.email as rider_email
             FROM orders o
             JOIN restaurants r ON o.restaurant_id = r.id
             JOIN users cu ON o.customer_id = cu.id
             LEFT JOIN riders rd ON o.rider_id = rd.id
             LEFT JOIN users ru ON rd.user_id = ru.id
             WHERE o.id = ?1 LIMIT 1"
        )
        .bind(&[order_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let Some(order_row) = order else {
        return json_err(404, "ORDER_NOT_FOUND", "Order not found");
    };

    // Strict ownership check
    let allowed = match user.role {
        UserRole::Customer => val_str(order_row.get("customer_id")) == user.id,
        UserRole::RestaurantOwner | UserRole::RestaurantStaff => {
            user.restaurant_id.as_deref() == Some(val_str(order_row.get("restaurant_id")).as_str())
        }
        UserRole::Rider => {
            if user.rider_id.as_deref() == order_row.get("rider_id").and_then(|v| v.as_str()) {
                true
            } else if let Some(rid) = user.rider_id.as_deref() {
                let offered = db
                    .prepare(
                        "SELECT id FROM rider_assignments
                         WHERE order_id = ?1 AND rider_id = ?2 AND status = 'OFFERED' AND expires_at > ?3
                         LIMIT 1",
                    )
                    .bind(&[order_id.into(), rid.into(), now_utc().into()])?
                    .first::<HashMap<String, serde_json::Value>>(None)
                    .await?;
                offered.is_some()
            } else {
                false
            }
        }
        ref r if r.is_admin() => true,
        _ => false,
    };

    if !allowed {
        return json_err(403, "FORBIDDEN", "You do not have access to this order");
    }

    let items_res = db
        .prepare("SELECT * FROM order_items WHERE order_id = ?1")
        .bind(&[order_id.into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let mut items_with_addons = Vec::new();
    for item in items_res {
        let oi_id = val_str(item.get("id"));
        let addons = db
            .prepare("SELECT * FROM order_item_addons WHERE order_item_id = ?1")
            .bind(&[oi_id.into()])?
            .all()
            .await?
            .results::<HashMap<String, serde_json::Value>>()?;
        let mut obj = item;
        obj.insert("addons".to_string(), serde_json::Value::Array(addons.into_iter().map(|a| serde_json::to_value(a).unwrap_or_default()).collect()));
        items_with_addons.push(obj);
    }

    let history = db
        .prepare("SELECT * FROM order_status_history WHERE order_id = ?1 ORDER BY created_at ASC")
        .bind(&[order_id.into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let mut latest_tracking = db
        .prepare(
            "SELECT latitude, longitude, recorded_at
             FROM delivery_tracking
             WHERE order_id = ?1
             ORDER BY recorded_at DESC
             LIMIT 1",
        )
        .bind(&[order_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    // Fallback: if this order has no GPS ping yet, show the assigned rider's most recent location
    if latest_tracking.is_none() {
        let assigned_rider_id = val_str(order_row.get("rider_id"));
        if !assigned_rider_id.is_empty() {
            latest_tracking = db
                .prepare(
                    "SELECT latitude, longitude, recorded_at
                     FROM delivery_tracking
                     WHERE rider_id = ?1
                     ORDER BY recorded_at DESC
                     LIMIT 1",
                )
                .bind(&[assigned_rider_id.into()])?
                .first::<HashMap<String, serde_json::Value>>(None)
                .await?;
        }
    }

    let mut result = order_row;
    let mut p_otp = val_str(result.get("pickup_otp"));
    let mut d_otp = val_str(result.get("delivery_otp"));
    let mut otp_backfilled = false;
    if !crate::utils::is_valid_unique_6_digit_pin(&p_otp) {
        p_otp = crate::utils::generate_unique_6_digit_pin(if crate::utils::is_valid_unique_6_digit_pin(&d_otp) { Some(&d_otp) } else { None });
        otp_backfilled = true;
    }
    if !crate::utils::is_valid_unique_6_digit_pin(&d_otp) || d_otp == p_otp {
        d_otp = crate::utils::generate_unique_6_digit_pin(Some(&p_otp));
        otp_backfilled = true;
    }
    if otp_backfilled {
        let _ = db
            .prepare("UPDATE orders SET pickup_otp = ?1, delivery_otp = ?2 WHERE id = ?3")
            .bind(&[p_otp.clone().into(), d_otp.clone().into(), order_id.into()])?
            .run()
            .await;
    }
    result.insert("pickup_otp".to_string(), serde_json::Value::String(p_otp));
    result.insert("delivery_otp".to_string(), serde_json::Value::String(d_otp));
    match user.role {
        UserRole::Customer => {
            result.remove("pickup_otp");
        }
        UserRole::RestaurantOwner | UserRole::RestaurantStaff => {
            result.remove("delivery_otp");
        }
        UserRole::Rider => {
            result.remove("pickup_otp");
            result.remove("delivery_otp");
        }
        _ => {}
    }
    if let Some(trk) = latest_tracking {
        if let Some(lat) = trk.get("latitude").cloned() {
            result.insert("rider_latitude".to_string(), lat);
        }
        if let Some(lng) = trk.get("longitude").cloned() {
            result.insert("rider_longitude".to_string(), lng);
        }
        if let Some(at) = trk.get("recorded_at").cloned() {
            result.insert("rider_location_updated_at".to_string(), at);
        }
    }
    result.insert("items".to_string(), serde_json::to_value(items_with_addons).unwrap_or_default());
    result.insert("status_history".to_string(), serde_json::to_value(history).unwrap_or_default());
    json_ok(result, 200)
}

#[derive(Deserialize)]
pub struct CancelOrderReq {
    pub reason: Option<String>,
}

pub async fn cancel_order(mut req: Request, env: &Env, order_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    let body: CancelOrderReq = req.json().await.unwrap_or(CancelOrderReq { reason: None });
    let db = get_d1(env)?;

    let order = db
        .prepare("SELECT id, order_number, customer_id, restaurant_id, status FROM orders WHERE id = ?1 LIMIT 1")
        .bind(&[order_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(order_row) = order else {
        return json_err(404, "ORDER_NOT_FOUND", "Order not found");
    };

    if user.role == UserRole::Customer && val_str(order_row.get("customer_id")) != user.id {
        return json_err(403, "FORBIDDEN", "Cannot cancel another customer's order");
    }
    if user.role.is_restaurant() && user.restaurant_id.as_deref() != Some(val_str(order_row.get("restaurant_id")).as_str()) {
        return json_err(403, "FORBIDDEN", "Cannot cancel another restaurant's order");
    }

    let current = OrderStatus::from_db(&val_str(order_row.get("status")))
        .ok_or_else(|| Error::RustError("Corrupt order status".into()))?;

    if let Err(err) = validate_order_transition(&current, &OrderStatus::Cancelled, &user.role) {
        return json_err(400, "CANNOT_CANCEL", &err.to_string());
    }

    let now = now_utc();
    let reason = body.reason.unwrap_or_else(|| "Cancelled by user".into());
    let upd = db
        .prepare("UPDATE orders SET status = 'CANCELLED', cancellation_reason = ?1, updated_at = ?2 WHERE id = ?3 AND status = ?4")
        .bind(&[reason.clone().into(), now.clone().into(), order_id.into(), current.as_str().into()])?
        .run()
        .await?;
    if upd.meta()?.and_then(|m| m.changes).unwrap_or(0) != 1 {
        return json_err(409, "CONFLICT", "Order status changed concurrently; please refresh");
    }

    let hist_id = new_id("osh");
    db.prepare(
        "INSERT INTO order_status_history (id, order_id, from_status, to_status, changed_by_user_id, changed_by_role, note, created_at)
         VALUES (?1, ?2, ?3, 'CANCELLED', ?4, ?5, ?6, ?7)"
    )
    .bind(&[hist_id.into(), order_id.into(), current.as_str().into(), user.id.into(), user.role.as_str().into(), reason.into(), now.clone().into()])?
    .run()
    .await?;

    // Cancel any PENDING payment tied to this cancelled order
    let _ = db
        .prepare("UPDATE orders SET payment_status = 'CANCELLED', updated_at = ?1 WHERE id = ?2 AND payment_status = 'PENDING'")
        .bind(&[now.clone().into(), order_id.into()])?
        .run()
        .await;
    let _ = db
        .prepare("UPDATE payments SET status = 'CANCELLED', updated_at = ?1 WHERE order_id = ?2 AND status = 'PENDING'")
        .bind(&[now.clone().into(), order_id.into()])?
        .run()
        .await;
    // Immediately cancel any active rider offers tied to this cancelled order
    let _ = db
        .prepare("UPDATE rider_assignments SET status = 'CANCELLED', responded_at = ?1 WHERE order_id = ?2 AND status = 'OFFERED'")
        .bind(&[now.clone().into(), order_id.into()])?
        .run()
        .await;

    let cancel_rest_id = val_str(order_row.get("restaurant_id"));
    let cancel_cust_id = val_str(order_row.get("customer_id"));
    let cancel_order_num = val_str(order_row.get("order_number"));
    let event = RealtimeEvent {
        event_type: "ORDER_STATUS_UPDATED".to_string(),
        order_id: Some(order_id.to_string()),
        restaurant_id: Some(cancel_rest_id.clone()),
        rider_id: None,
        customer_id: Some(cancel_cust_id.clone()),
        payload: serde_json::json!({ "status": "CANCELLED" }),
        timestamp: now,
    };
    publish_event(env, &format!("order:{order_id}"), event).await;

    crate::notifications::dispatch_event(
        env,
        &cancel_cust_id,
        &crate::notifications::NotificationEvent::CustomerOrderCancelled {
            order_id: order_id.to_string(),
            order_number: cancel_order_num.clone(),
        },
        &format!("order:{order_id}:cancelled:customer"),
    )
    .await;
    crate::notifications::dispatch_to_restaurant(
        env,
        &cancel_rest_id,
        &crate::notifications::NotificationEvent::PartnerOrderCancelled {
            order_id: order_id.to_string(),
            order_number: cancel_order_num,
        },
        &format!("order:{order_id}:cancelled:partner"),
    )
    .await;

    json_ok(serde_json::json!({ "order_id": order_id, "status": "CANCELLED" }), 200)
}
