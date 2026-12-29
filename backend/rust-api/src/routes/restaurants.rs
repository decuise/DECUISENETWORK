use crate::auth::{authenticate_request, require_role};
use crate::domain::models::{OrderStatus, UserRole};
use crate::domain::state_machine::validate_order_transition;
use crate::realtime::{publish_event, RealtimeEvent};
use crate::utils::{d1_int, get_d1, json_err, json_ok, new_id, now_utc, val_bool, val_f64, val_i64, val_str};
use serde::Deserialize;
use std::collections::HashMap;
use worker::*;

fn map_restaurant(r: &HashMap<String, serde_json::Value>) -> serde_json::Value {
    let cuisines: Vec<String> = serde_json::from_str(&val_str(r.get("cuisine_types_json"))).unwrap_or_default();
    serde_json::json!({
        "id": val_str(r.get("id")),
        "name": val_str(r.get("name")),
        "slug": val_str(r.get("slug")),
        "description": r.get("description").cloned().unwrap_or(serde_json::Value::Null),
        "cuisine_types": cuisines,
        "logo_url": r.get("logo_url").cloned().unwrap_or(serde_json::Value::Null),
        "cover_url": r.get("cover_url").cloned().unwrap_or(serde_json::Value::Null),
        "phone": val_str(r.get("phone")),
        "email": val_str(r.get("email")),
        "address_line1": val_str(r.get("address_line1")),
        "city": val_str(r.get("city")),
        "state": val_str(r.get("state")),
        "postal_code": val_str(r.get("postal_code")),
        "is_open": val_bool(r.get("is_open")),
        "is_delivery_enabled": val_bool(r.get("is_delivery_enabled")),
        "temporary_closed_reason": r.get("temporary_closed_reason").cloned().unwrap_or(serde_json::Value::Null),
        "status": val_str(r.get("status")),
        "approval_status": val_str(r.get("approval_status")),
        "agreement_status": r.get("agreement_status").cloned().unwrap_or_else(|| serde_json::Value::String("APPROVED".to_string())),
        "commission_tier": r.get("commission_tier").cloned().unwrap_or_else(|| serde_json::Value::String("COMMISSION_TIER".to_string())),
        "rating_avg": val_f64(r.get("rating_avg")),
        "rating_count": val_i64(r.get("rating_count")),
        "min_order_minor": val_i64(r.get("min_order_minor")),
        "packaging_fee_minor": val_i64(r.get("packaging_fee_minor")),
        "estimated_prep_minutes": val_i64(r.get("estimated_prep_minutes")),
        "commission_bps": val_i64(r.get("commission_bps")),
        "created_at": val_str(r.get("created_at")),
        "updated_at": val_str(r.get("updated_at")),
    })
}

pub async fn list_public_restaurants(req: Request, env: &Env) -> Result<Response> {
    let url = req.url()?;
    let mut search = String::new();
    let mut cuisine = String::new();
    let mut open_only = false;
    for (k, v) in url.query_pairs() {
        match k.as_ref() {
            "q" => search = v.to_lowercase(),
            "cuisine" => cuisine = v.to_lowercase(),
            "open_only" => open_only = v == "true",
            _ => {}
        }
    }

    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM restaurants WHERE status = 'ACTIVE' AND approval_status = 'APPROVED' ORDER BY rating_avg DESC")
        .all()
        .await?;
    let rows = res.results::<HashMap<String, serde_json::Value>>()?;

    let mut list = Vec::new();
    for r in rows {
        let mapped = map_restaurant(&r);
        if open_only && !val_bool(r.get("is_open")) {
            continue;
        }
        if !search.is_empty() {
            let name = val_str(r.get("name")).to_lowercase();
            let desc = val_str(r.get("description")).to_lowercase();
            let cuisines_str = val_str(r.get("cuisine_types_json")).to_lowercase();
            if !name.contains(&search) && !desc.contains(&search) && !cuisines_str.contains(&search) {
                continue;
            }
        }
        if !cuisine.is_empty() {
            let cuisines_str = val_str(r.get("cuisine_types_json")).to_lowercase();
            if !cuisines_str.contains(&cuisine) {
                continue;
            }
        }
        list.push(mapped);
    }

    json_ok(list, 200)
}

pub async fn get_public_restaurant_details(_req: Request, env: &Env, restaurant_id: &str) -> Result<Response> {
    let db = get_d1(env)?;
    let row = db
        .prepare("SELECT * FROM restaurants WHERE id = ?1 AND status = 'ACTIVE' LIMIT 1")
        .bind(&[restaurant_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let Some(r) = row else {
        return json_err(404, "NOT_FOUND", "Restaurant not found");
    };

    let hours_res = db
        .prepare("SELECT * FROM restaurant_operating_hours WHERE restaurant_id = ?1 ORDER BY day_of_week ASC")
        .bind(&[restaurant_id.into()])?
        .all()
        .await?;

    json_ok(
        serde_json::json!({
            "restaurant": map_restaurant(&r),
            "operating_hours": hours_res.results::<HashMap<String, serde_json::Value>>()?
        }),
        200,
    )
}

pub async fn get_restaurant_menu(_req: Request, env: &Env, restaurant_id: &str) -> Result<Response> {
    let db = get_d1(env)?;

    let cats_res = db
        .prepare("SELECT * FROM food_categories WHERE (restaurant_id = ?1 OR restaurant_id IS NULL) AND is_active = 1 ORDER BY sort_order ASC")
        .bind(&[restaurant_id.into()])?
        .all()
        .await?;
    let categories = cats_res.results::<HashMap<String, serde_json::Value>>()?;

    let items_res = db
        .prepare("SELECT * FROM menu_items WHERE restaurant_id = ?1 ORDER BY name ASC")
        .bind(&[restaurant_id.into()])?
        .all()
        .await?;
    let item_rows = items_res.results::<HashMap<String, serde_json::Value>>()?;

    let mut items = Vec::new();
    for item in item_rows {
        let item_id = val_str(item.get("id"));
        let vars = db
            .prepare("SELECT * FROM menu_item_variants WHERE menu_item_id = ?1")
            .bind(&[item_id.clone().into()])?
            .all()
            .await?
            .results::<HashMap<String, serde_json::Value>>()?;
        let addons = db
            .prepare("SELECT * FROM menu_addons WHERE menu_item_id = ?1")
            .bind(&[item_id.clone().into()])?
            .all()
            .await?
            .results::<HashMap<String, serde_json::Value>>()?;

        items.push(serde_json::json!({
            "id": item_id,
            "restaurant_id": val_str(item.get("restaurant_id")),
            "category_id": val_str(item.get("category_id")),
            "name": val_str(item.get("name")),
            "description": item.get("description").cloned().unwrap_or(serde_json::Value::Null),
            "price_minor": val_i64(item.get("price_minor")),
            "image_url": item.get("image_url").cloned().unwrap_or(serde_json::Value::Null),
            "is_veg": val_bool(item.get("is_veg")),
            "is_available": val_bool(item.get("is_available")),
            "prep_time_minutes": val_i64(item.get("prep_time_minutes")),
            "calories": item.get("calories").cloned().unwrap_or(serde_json::Value::Null),
            "variants": vars.into_iter().map(|v| serde_json::json!({
                "id": val_str(v.get("id")),
                "menu_item_id": val_str(v.get("menu_item_id")),
                "name": val_str(v.get("name")),
                "price_delta_minor": val_i64(v.get("price_delta_minor")),
                "is_default": val_bool(v.get("is_default")),
                "is_available": val_bool(v.get("is_available")),
            })).collect::<Vec<_>>(),
            "addons": addons.into_iter().map(|a| serde_json::json!({
                "id": val_str(a.get("id")),
                "menu_item_id": val_str(a.get("menu_item_id")),
                "name": val_str(a.get("name")),
                "price_minor": val_i64(a.get("price_minor")),
                "is_available": val_bool(a.get("is_available")),
            })).collect::<Vec<_>>(),
            "created_at": val_str(item.get("created_at")),
            "updated_at": val_str(item.get("updated_at")),
        }));
    }

    json_ok(
        serde_json::json!({
            "categories": categories,
            "items": items
        }),
        200,
    )
}

pub async fn search_food_items(req: Request, env: &Env) -> Result<Response> {
    let url = req.url()?;
    let q = url
        .query_pairs()
        .find(|(k, _)| k == "q")
        .map(|(_, v)| v.to_lowercase())
        .unwrap_or_default();

    let db = get_d1(env)?;
    let pattern = format!("%{q}%");
    let res = db
        .prepare(
            "SELECT m.*, r.name as restaurant_name FROM menu_items m
             JOIN restaurants r ON m.restaurant_id = r.id
             WHERE r.status = 'ACTIVE' AND m.is_available = 1
             AND (LOWER(m.name) LIKE ?1 OR LOWER(COALESCE(m.description, '')) LIKE ?1)
             LIMIT 50"
        )
        .bind(&[pattern.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

// -----------------------------------------------------------------------------
// PARTNER RESTAURANT MANAGEMENT (STRICT OWNERSHIP ENFORCEMENT)
// -----------------------------------------------------------------------------

pub async fn partner_dashboard(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "User is not linked to an active restaurant");
    };

    let db = get_d1(env)?;
    let restaurant = db
        .prepare("SELECT * FROM restaurants WHERE id = ?1 LIMIT 1")
        .bind(&[rest_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .ok_or_else(|| Error::RustError("Restaurant not found".into()))?;

    let stats = db
        .prepare(
            "SELECT
               COUNT(*) as total_orders,
               SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as new_orders,
               SUM(CASE WHEN status IN ('CONFIRMED','PREPARING','READY_FOR_PICKUP','RIDER_ASSIGNED','PICKED_UP','OUT_FOR_DELIVERY') THEN 1 ELSE 0 END) as active_orders,
               SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END) as completed_orders,
               SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled_orders,
               COALESCE(SUM(CASE WHEN status = 'DELIVERED' THEN subtotal_minor ELSE 0 END), 0) as gross_sales_minor
             FROM orders WHERE restaurant_id = ?1"
        )
        .bind(&[rest_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();

    let orders_by_status = db
        .prepare("SELECT status, COUNT(*) as count FROM orders WHERE restaurant_id = ?1 GROUP BY status ORDER BY count DESC")
        .bind(&[rest_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let orders_by_payment = db
        .prepare("SELECT payment_method as method, COUNT(*) as count, COALESCE(SUM(subtotal_minor), 0) as total_minor FROM orders WHERE restaurant_id = ?1 GROUP BY payment_method")
        .bind(&[rest_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let category_sales = db
        .prepare(
            "SELECT COALESCE(fc.name, 'Uncategorized') as category,
                    COALESCE(SUM(oi.quantity), 0) as items_sold,
                    COALESCE(SUM(oi.total_price_minor), 0) as revenue_minor
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id
             JOIN menu_items mi ON mi.id = oi.menu_item_id
             LEFT JOIN food_categories fc ON fc.id = mi.category_id
             WHERE o.restaurant_id = ?1 AND o.status != 'CANCELLED'
             GROUP BY COALESCE(fc.name, 'Uncategorized')
             ORDER BY revenue_minor DESC
             LIMIT 8",
        )
        .bind(&[rest_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let top_recipes = db
        .prepare(
            "SELECT oi.item_name as recipe_name,
                    COALESCE(SUM(oi.quantity), 0) as qty_sold,
                    COALESCE(SUM(oi.total_price_minor), 0) as revenue_minor
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id
             WHERE o.restaurant_id = ?1 AND o.status != 'CANCELLED'
             GROUP BY oi.item_name
             ORDER BY qty_sold DESC
             LIMIT 8",
        )
        .bind(&[rest_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let daily_orders = db
        .prepare(
            "SELECT SUBSTR(created_at, 1, 10) as day, COUNT(*) as orders, COALESCE(SUM(subtotal_minor), 0) as sales_minor
             FROM orders
             WHERE restaurant_id = ?1 AND created_at >= datetime('now', '-14 days')
             GROUP BY SUBSTR(created_at, 1, 10)
             ORDER BY day ASC",
        )
        .bind(&[rest_id.into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    json_ok(
        serde_json::json!({
            "restaurant": map_restaurant(&restaurant),
            "stats": {
                "total_orders": val_i64(stats.get("total_orders")),
                "new_orders": val_i64(stats.get("new_orders")),
                "active_orders": val_i64(stats.get("active_orders")),
                "completed_orders": val_i64(stats.get("completed_orders")),
                "cancelled_orders": val_i64(stats.get("cancelled_orders")),
                "gross_sales_minor": val_i64(stats.get("gross_sales_minor")),
            },
            "charts": {
                "orders_by_status": orders_by_status,
                "orders_by_payment": orders_by_payment,
                "category_sales": category_sales,
                "top_recipes": top_recipes,
                "daily_orders": daily_orders,
            }
        }),
        200,
    )
}

#[derive(Deserialize)]
pub struct UpdateOrderStatusReq {
    pub status: String,
    pub note: Option<String>,
}

pub async fn partner_update_order_status(mut req: Request, env: &Env, order_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id.clone() else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };

    let body: UpdateOrderStatusReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid status payload"),
    };
    let Some(target_status) = OrderStatus::from_db(&body.status) else {
        return json_err(400, "INVALID_STATUS", "Unknown order status");
    };

    let db = get_d1(env)?;
    let order = db
        .prepare("SELECT id, customer_id, restaurant_id, status FROM orders WHERE id = ?1 AND restaurant_id = ?2 LIMIT 1")
        .bind(&[order_id.into(), rest_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let Some(order_row) = order else {
        return json_err(404, "ORDER_NOT_FOUND", "Order not found for your restaurant");
    };

    let current_str = val_str(order_row.get("status"));
    let Some(current_status) = OrderStatus::from_db(&current_str) else {
        return json_err(500, "CORRUPT_STATE", "Invalid current order status");
    };

    if let Err(err) = validate_order_transition(&current_status, &target_status, &user.role) {
        return json_err(400, "INVALID_TRANSITION", &err.to_string());
    }

    let now = now_utc();
    db.prepare("UPDATE orders SET status = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[target_status.as_str().into(), now.clone().into(), order_id.into()])?
        .run()
        .await?;

    let hist_id = new_id("osh");
    db.prepare(
        "INSERT INTO order_status_history (id, order_id, from_status, to_status, changed_by_user_id, changed_by_role, note, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)"
    )
    .bind(&[
        hist_id.into(),
        order_id.into(),
        current_status.as_str().into(),
        target_status.as_str().into(),
        user.id.into(),
        user.role.as_str().into(),
        body.note.unwrap_or_default().into(),
        now.clone().into(),
    ])?
    .run()
    .await?;

    if target_status == OrderStatus::Cancelled {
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
    }

    let customer_id = val_str(order_row.get("customer_id"));
    let event = RealtimeEvent {
        event_type: "ORDER_STATUS_UPDATED".to_string(),
        order_id: Some(order_id.to_string()),
        restaurant_id: Some(rest_id),
        rider_id: None,
        customer_id: Some(customer_id.clone()),
        payload: serde_json::json!({ "status": target_status.as_str() }),
        timestamp: now,
    };
    publish_event(env, &format!("order:{order_id}"), event.clone()).await;
    publish_event(env, "admin:live", event).await;

    let ord_num = val_str(order_row.get("order_number"));
    let display_num = if ord_num.is_empty() { order_id.to_string() } else { ord_num };
    let cust_event = match target_status {
        OrderStatus::Confirmed => Some(crate::notifications::NotificationEvent::CustomerOrderAccepted {
            order_id: order_id.to_string(),
            order_number: display_num,
        }),
        OrderStatus::Preparing => Some(crate::notifications::NotificationEvent::CustomerOrderPreparing {
            order_id: order_id.to_string(),
            order_number: display_num,
        }),
        OrderStatus::ReadyForPickup => Some(crate::notifications::NotificationEvent::CustomerOrderReady {
            order_id: order_id.to_string(),
            order_number: display_num,
        }),
        OrderStatus::Cancelled => Some(crate::notifications::NotificationEvent::CustomerOrderRejected {
            order_id: order_id.to_string(),
            order_number: display_num,
        }),
        _ => None,
    };
    if let Some(ev) = cust_event {
        crate::notifications::dispatch_event(
            env,
            &customer_id,
            &ev,
            &format!("order:{order_id}:status:{}:customer", target_status.as_str()),
        )
        .await;
    }

    json_ok(serde_json::json!({ "order_id": order_id, "status": target_status.as_str() }), 200)
}

#[derive(Deserialize)]
pub struct CategoryInput {
    pub name: String,
    pub description: Option<String>,
    pub sort_order: Option<i64>,
}

pub async fn partner_create_category(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let body: CategoryInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid category payload"),
    };
    let id = new_id("cat");
    let db = get_d1(env)?;
    db.prepare("INSERT INTO food_categories (id, restaurant_id, name, description, sort_order, is_active) VALUES (?1, ?2, ?3, ?4, ?5, 1)")
        .bind(&[
            id.clone().into(),
            rest_id.into(),
            body.name.trim().into(),
            body.description.unwrap_or_default().into(),
            d1_int(body.sort_order.unwrap_or(1)).into(),
        ])?
        .run()
        .await?;
    json_ok(serde_json::json!({ "id": id }), 201)
}

pub async fn partner_update_category(mut req: Request, env: &Env, cat_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let body: CategoryInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid category payload"),
    };
    if body.name.trim().is_empty() {
        return json_err(400, "VALIDATION_ERROR", "Category name is required");
    }

    let db = get_d1(env)?;
    db.prepare("UPDATE food_categories SET name = ?1, description = COALESCE(?2, description) WHERE id = ?3 AND restaurant_id = ?4")
        .bind(&[
            body.name.trim().into(),
            body.description.unwrap_or_default().into(),
            cat_id.into(),
            rest_id.into(),
        ])?
        .run()
        .await?;

    json_ok(serde_json::json!({ "updated": true }), 200)
}

pub async fn partner_delete_category(req: Request, env: &Env, cat_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };

    let db = get_d1(env)?;
    let cnt_row = db
        .prepare("SELECT COUNT(*) AS cnt FROM menu_items WHERE category_id = ?1 AND restaurant_id = ?2")
        .bind(&[cat_id.into(), rest_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let cnt = cnt_row.as_ref().and_then(|r| r.get("cnt")).and_then(|v| v.as_i64()).unwrap_or(0);
    if cnt > 0 {
        return json_err(409, "CATEGORY_IN_USE", "Category has menu items. Delete or move its items first.");
    }

    db.prepare("DELETE FROM food_categories WHERE id = ?1 AND restaurant_id = ?2")
        .bind(&[cat_id.into(), rest_id.into()])?
        .run()
        .await?;

    json_ok(serde_json::json!({ "deleted": true }), 200)
}

#[derive(Deserialize)]
pub struct MenuItemInput {
    pub category_id: String,
    pub name: String,
    pub description: Option<String>,
    pub price_minor: i64,
    pub image_url: Option<String>,
    pub is_veg: Option<bool>,
    pub is_available: Option<bool>,
    pub prep_time_minutes: Option<i64>,
    pub calories: Option<i64>,
}

pub async fn partner_create_menu_item(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let body: MenuItemInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid menu item payload"),
    };
    if let Some(url) = body.image_url.as_deref() {
        let trimmed = url.trim().to_lowercase();
        if trimmed.starts_with("data:") {
            return json_err(400, "INVALID_IMAGE_URL", "Inline base64 images are not allowed in D1. Upload images to Supabase Storage instead.");
        }
    }
    if body.name.trim().is_empty() || body.price_minor < 0 {
        return json_err(400, "VALIDATION_ERROR", "Valid name and non-negative price are required");
    }
    if let Some(url) = body.image_url.as_deref() {
        let trimmed = url.trim().to_lowercase();
        if trimmed.starts_with("data:") {
            return json_err(400, "INVALID_IMAGE_URL", "Inline base64 images are not allowed in D1. Upload images to Supabase Storage instead.");
        }
    }

    let id = new_id("item");
    let now = now_utc();
    let db = get_d1(env)?;
    db.prepare(
        "INSERT INTO menu_items (id, restaurant_id, category_id, name, description, price_minor, image_url, is_veg, is_available, prep_time_minutes, calories, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?12)"
    )
    .bind(&[
        id.clone().into(),
        rest_id.into(),
        body.category_id.into(),
        body.name.trim().into(),
        body.description.unwrap_or_default().into(),
        d1_int(body.price_minor).into(),
        body.image_url.unwrap_or_default().into(),
        d1_int(if body.is_veg.unwrap_or(false) { 1 } else { 0 }).into(),
        d1_int(if body.is_available.unwrap_or(true) { 1 } else { 0 }).into(),
        d1_int(body.prep_time_minutes.unwrap_or(15)).into(),
        d1_int(body.calories.unwrap_or(0)).into(),
        now.into(),
    ])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "id": id }), 201)
}

pub async fn partner_update_menu_item(mut req: Request, env: &Env, item_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let body: MenuItemInput = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid menu item payload"),
    };
    if let Some(url) = body.image_url.as_deref() {
        let trimmed = url.trim().to_lowercase();
        if trimmed.starts_with("data:") {
            return json_err(400, "INVALID_IMAGE_URL", "Inline base64 images are not allowed in D1. Upload images to Supabase Storage instead.");
        }
    }

    let db = get_d1(env)?;
    let now = now_utc();
    db.prepare(
        "UPDATE menu_items SET category_id = ?1, name = ?2, description = ?3, price_minor = ?4, image_url = ?5, is_veg = ?6, is_available = ?7, prep_time_minutes = ?8, updated_at = ?9
         WHERE id = ?10 AND restaurant_id = ?11"
    )
    .bind(&[
        body.category_id.into(),
        body.name.trim().into(),
        body.description.unwrap_or_default().into(),
        d1_int(body.price_minor).into(),
        body.image_url.unwrap_or_default().into(),
        d1_int(if body.is_veg.unwrap_or(false) { 1 } else { 0 }).into(),
        d1_int(if body.is_available.unwrap_or(true) { 1 } else { 0 }).into(),
        d1_int(body.prep_time_minutes.unwrap_or(15)).into(),
        now.into(),
        item_id.into(),
        rest_id.into(),
    ])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "updated": true }), 200)
}

pub async fn partner_delete_menu_item(req: Request, env: &Env, item_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };

    let db = get_d1(env)?;
    let cnt_row = db
        .prepare("SELECT COUNT(*) AS cnt FROM order_items WHERE menu_item_id = ?1")
        .bind(&[item_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let cnt = cnt_row.as_ref().and_then(|r| r.get("cnt")).and_then(|v| v.as_i64()).unwrap_or(0);
    if cnt > 0 {
        return json_err(409, "ITEM_HAS_ORDERS", "Item has past orders and cannot be deleted; pause it instead.");
    }

    db.prepare("DELETE FROM menu_items WHERE id = ?1 AND restaurant_id = ?2")
        .bind(&[item_id.into(), rest_id.into()])?
        .run()
        .await?;

    json_ok(serde_json::json!({ "deleted": true }), 200)
}

#[derive(Deserialize)]
pub struct UpdateRestaurantSettingsReq {
    pub is_open: Option<bool>,
    pub is_delivery_enabled: Option<bool>,
    pub temporary_closed_reason: Option<String>,
    pub description: Option<String>,
    pub phone: Option<String>,
    pub estimated_prep_minutes: Option<i64>,
    pub logo_url: Option<String>,
    pub cover_url: Option<String>,
    pub address_line1: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
}

pub async fn partner_update_profile(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let body: UpdateRestaurantSettingsReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid settings payload"),
    };

    let db = get_d1(env)?;
    let now = now_utc();
    let existing = db
        .prepare("SELECT is_open, is_delivery_enabled, temporary_closed_reason, description, phone, estimated_prep_minutes, logo_url, cover_url, address_line1, latitude, longitude FROM restaurants WHERE id = ?1")
        .bind(&[rest_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?
        .unwrap_or_default();

    let is_open = body.is_open.map(|b| if b { 1 } else { 0 }).unwrap_or_else(|| if val_bool(existing.get("is_open")) { 1 } else { 0 });
    let is_delivery = body.is_delivery_enabled.map(|b| if b { 1 } else { 0 }).unwrap_or_else(|| if val_bool(existing.get("is_delivery_enabled")) { 1 } else { 0 });
    let closed_reason = body.temporary_closed_reason.unwrap_or_else(|| val_str(existing.get("temporary_closed_reason")));
    let desc = body.description.unwrap_or_else(|| val_str(existing.get("description")));
    let phone = body.phone.unwrap_or_else(|| val_str(existing.get("phone")));
    let prep = body.estimated_prep_minutes.unwrap_or_else(|| val_i64(existing.get("estimated_prep_minutes")).max(10));
    let logo = body.logo_url.unwrap_or_else(|| val_str(existing.get("logo_url")));
    let cover = body.cover_url.unwrap_or_else(|| val_str(existing.get("cover_url")));
    let address_line1 = body.address_line1.unwrap_or_else(|| val_str(existing.get("address_line1")));
    let lat_val: wasm_bindgen::JsValue = match body.latitude.or_else(|| existing.get("latitude").and_then(|v| v.as_f64())) {
        Some(v) if v.is_finite() => v.into(),
        _ => wasm_bindgen::JsValue::NULL,
    };
    let lng_val: wasm_bindgen::JsValue = match body.longitude.or_else(|| existing.get("longitude").and_then(|v| v.as_f64())) {
        Some(v) if v.is_finite() => v.into(),
        _ => wasm_bindgen::JsValue::NULL,
    };

    db.prepare(
        "UPDATE restaurants SET
           is_open = ?1,
           is_delivery_enabled = ?2,
           temporary_closed_reason = ?3,
           description = ?4,
           phone = ?5,
           estimated_prep_minutes = ?6,
           logo_url = ?7,
           cover_url = ?8,
           address_line1 = ?9,
           latitude = ?10,
           longitude = ?11,
           updated_at = ?12
         WHERE id = ?13"
    )
    .bind(&[
        d1_int(is_open).into(),
        d1_int(is_delivery).into(),
        closed_reason.into(),
        desc.into(),
        phone.into(),
        d1_int(prep).into(),
        logo.into(),
        cover.into(),
        address_line1.into(),
        lat_val,
        lng_val,
        now.into(),
        rest_id.into(),
    ])?
    .run()
    .await?;

    json_ok(serde_json::json!({ "updated": true }), 200)
}

#[derive(Deserialize)]
pub struct PartnerLoginCodeReq {
    pub email: String,
    pub login_code: String,
}

const PARTNER_HASH_ROUNDS: usize = 10_000;

fn hash_partner_secret_salted(secret: &str) -> String {
    use sha2::{Digest, Sha256};
    let salt = uuid::Uuid::new_v4().simple().to_string();
    let trimmed = secret.trim();
    let mut digest = Sha256::digest(format!("{salt}:{trimmed}").as_bytes());
    for _ in 1..PARTNER_HASH_ROUNDS {
        let mut h = Sha256::new();
        h.update(&digest);
        h.update(salt.as_bytes());
        digest = h.finalize();
    }
    format!("v2:{salt}:{}", hex::encode(digest))
}

fn verify_partner_secret(secret: &str, stored_hash: &str) -> (bool, bool) {
    use sha2::{Digest, Sha256};
    let ct_eq = |a: &str, b: &str| {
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
    };
    let trimmed = secret.trim();
    if let Some(rest) = stored_hash.strip_prefix("v2:") {
        let Some((salt, expected_hex)) = rest.split_once(':') else {
            return (false, false);
        };
        let mut digest = Sha256::digest(format!("{salt}:{trimmed}").as_bytes());
        for _ in 1..PARTNER_HASH_ROUNDS {
            let mut h = Sha256::new();
            h.update(&digest);
            h.update(salt.as_bytes());
            digest = h.finalize();
        }
        return (ct_eq(&hex::encode(digest), expected_hex), false);
    }
    let legacy = hex::encode(Sha256::digest(trimmed.as_bytes()));
    (ct_eq(&legacy, stored_hash), true)
}

pub async fn partner_login_with_code(mut req: Request, env: &Env) -> Result<Response> {
    let body: PartnerLoginCodeReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Email and login code are required"),
    };
    let email = body.email.trim().to_lowercase();
    let code_raw = body.login_code.trim();
    if code_raw.is_empty() {
        return json_err(400, "VALIDATION_ERROR", "Login code is required");
    }

    let db = get_d1(env)?;
    let row = db
        .prepare(
            "SELECT u.id as user_id, u.email, u.full_name, u.role, u.status as user_status,
                    r.id as restaurant_id, r.name as restaurant_name, r.status as rest_status, r.agreement_status,
                    ru.id as ru_id, ru.is_active, ru.login_code_hash
             FROM users u
             JOIN restaurant_users ru ON ru.user_id = u.id
             JOIN restaurants r ON r.id = ru.restaurant_id
             WHERE LOWER(u.email) = ?1 LIMIT 1"
        )
        .bind(&[email.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let Some(r) = row else {
        return json_err(401, "INVALID_CREDENTIALS", "Invalid restaurant email or login code");
    };

    let stored_hash = val_str(r.get("login_code_hash"));
    let (valid, needs_upgrade) = verify_partner_secret(code_raw, &stored_hash);
    if !valid {
        return json_err(401, "INVALID_CREDENTIALS", "Invalid restaurant email or login code");
    }
    if val_str(r.get("agreement_status")) != "APPROVED" || val_str(r.get("rest_status")) != "ACTIVE" || !val_bool(r.get("is_active")) {
        return json_err(403, "AGREEMENT_NOT_APPROVED", "Restaurant agreement is not approved; account is not activated");
    }

    let user_id = val_str(r.get("user_id"));
    let session_hash = if needs_upgrade {
        let upgraded = hash_partner_secret_salted(code_raw);
        let ru_id = val_str(r.get("ru_id"));
        if !ru_id.is_empty() {
            let _ = db
                .prepare("UPDATE restaurant_users SET login_code_hash = ?1 WHERE id = ?2")
                .bind(&[upgraded.clone().into(), ru_id.into()])?
                .run()
                .await;
        }
        upgraded
    } else {
        stored_hash
    };
    let token = match crate::auth::issue_partner_session_token(&user_id, &session_hash, env) {
        Ok(t) => t,
        Err((s, c, m)) => return json_err(s, c, &m),
    };

    let mut resp = json_ok(
        serde_json::json!({
            "token": token,
            "user_id": user_id,
            "email": val_str(r.get("email")),
            "full_name": val_str(r.get("full_name")),
            "role": val_str(r.get("role")),
            "restaurant_id": val_str(r.get("restaurant_id")),
            "restaurant_name": val_str(r.get("restaurant_name")),
            "status": val_str(r.get("user_status")),
        }),
        200,
    )?;
    let _ = resp.headers_mut().append(
        "Set-Cookie",
        &format!("decuise_partner_session={token}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=604800"),
    );
    Ok(resp)
}

pub async fn partner_settlements(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM restaurant_settlements WHERE restaurant_id = ?1 ORDER BY created_at DESC")
        .bind(&[rest_id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

pub async fn partner_get_hours(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let db = get_d1(env)?;
    let res = db
        .prepare("SELECT * FROM restaurant_operating_hours WHERE restaurant_id = ?1 ORDER BY day_of_week ASC")
        .bind(&[rest_id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

#[derive(Deserialize)]
pub struct OperatingHourInput {
    pub day_of_week: i64,
    pub open_time: String,
    pub close_time: String,
    pub is_closed: bool,
}

pub async fn partner_update_hours(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let hours: Vec<OperatingHourInput> = match req.json().await {
        Ok(h) => h,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid operating hours array"),
    };
    let db = get_d1(env)?;
    for h in &hours {
        let id = format!("hr_{}_{}", rest_id, h.day_of_week);
        db.prepare(
            "INSERT INTO restaurant_operating_hours (id, restaurant_id, day_of_week, open_time, close_time, is_closed)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(restaurant_id, day_of_week) DO UPDATE SET open_time = ?4, close_time = ?5, is_closed = ?6",
        )
        .bind(&[
            id.into(),
            rest_id.clone().into(),
            d1_int(h.day_of_week).into(),
            h.open_time.clone().into(),
            h.close_time.clone().into(),
            d1_int(if h.is_closed { 1 } else { 0 }).into(),
        ])?
        .run()
        .await?;
    }
    json_ok(serde_json::json!({ "updated": true }), 200)
}

pub async fn partner_commission_summary(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let db = get_d1(env)?;

    let rest_row = db
        .prepare("SELECT id, name, COALESCE(dynamic_commission_enabled, 0) AS dynamic_commission_enabled FROM restaurants WHERE id = ?1 LIMIT 1")
        .bind(&[rest_id.clone().into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;
    let Some(rr) = rest_row else {
        return json_err(404, "RESTAURANT_NOT_FOUND", "Restaurant not found");
    };
    let enabled = val_i64(rr.get("dynamic_commission_enabled")) == 1;
    if !enabled {
        return json_ok(serde_json::json!({ "enabled": false, "restaurant_name": val_str(rr.get("name")) }), 200);
    }

    let recipe_rows = db
        .prepare(
            "SELECT mi.id, mi.name AS recipe_name, mi.price_minor,
                    COALESCE((
                      SELECT SUM(oi.quantity)
                      FROM order_items oi
                      JOIN orders o ON o.id = oi.order_id
                      WHERE oi.menu_item_id = mi.id
                        AND o.status != 'CANCELLED'
                        AND o.created_at >= datetime('now', '-30 days')
                    ), 0) AS live_orders
             FROM menu_items mi
             WHERE mi.restaurant_id = ?1
             ORDER BY live_orders DESC, mi.name ASC",
        )
        .bind(&[rest_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let recipes: Vec<serde_json::Value> = recipe_rows
        .iter()
        .map(|row| {
            let live_orders = val_i64(row.get("live_orders"));
            let (tier, bps) = crate::domain::pricing::recipe_commission_tier(live_orders);
            serde_json::json!({
                "id": val_str(row.get("id")),
                "recipe_name": val_str(row.get("recipe_name")),
                "price_minor": val_i64(row.get("price_minor")),
                "live_orders": live_orders,
                "tier": tier.as_str(),
                "rate_percent": (bps as f64) / 100.0,
            })
        })
        .collect();

    let order_rows = db
        .prepare(
            "SELECT o.id, o.order_number, o.subtotal_minor, o.total_minor, o.payment_method, o.payment_status,
                    COALESCE(o.rider_payment_confirmed, 0) AS rider_payment_confirmed,
                    o.status AS order_status, o.created_at
             FROM orders o
             WHERE o.restaurant_id = ?1 AND o.status != 'CANCELLED'
             ORDER BY o.created_at DESC
             LIMIT 100",
        )
        .bind(&[rest_id.clone().into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let item_rows = db
        .prepare(
            "SELECT oi.order_id, oi.item_name, oi.quantity, oi.total_price_minor,
                    COALESCE((
                      SELECT SUM(oi2.quantity)
                      FROM order_items oi2
                      JOIN orders o2 ON o2.id = oi2.order_id
                      WHERE oi2.menu_item_id = oi.menu_item_id
                        AND o2.status != 'CANCELLED'
                        AND o2.created_at >= datetime('now', '-30 days')
                    ), 0) AS live_orders
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id
             WHERE o.restaurant_id = ?1",
        )
        .bind(&[rest_id.into()])?
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    let mut items_by_order: HashMap<String, Vec<(String, i64, i64, i64)>> = HashMap::new();
    for ir in item_rows {
        items_by_order.entry(val_str(ir.get("order_id"))).or_default().push((
            val_str(ir.get("item_name")),
            val_i64(ir.get("quantity")),
            val_i64(ir.get("total_price_minor")),
            val_i64(ir.get("live_orders")),
        ));
    }

    let mut online_orders = 0i64;
    let mut online_confirmed = 0i64;
    let mut online_gross = 0i64;
    let mut online_comm = 0i64;
    let mut online_net = 0i64;

    let mut cod_orders = 0i64;
    let mut cod_confirmed = 0i64;
    let mut cod_gross = 0i64;
    let mut cod_comm = 0i64;
    let mut cod_net = 0i64;

    let mut transactions: Vec<serde_json::Value> = Vec::new();
    for o in order_rows {
        let oid = val_str(o.get("id"));
        let subtotal = val_i64(o.get("subtotal_minor"));
        let pay_method = val_str(o.get("payment_method"));
        let rider_confirmed = val_i64(o.get("rider_payment_confirmed")) == 1;
        let raw_items = items_by_order.get(&oid).cloned().unwrap_or_default();

        let mut detail_items: Vec<serde_json::Value> = Vec::new();
        for (item_name, qty, line_total, live_orders) in &raw_items {
            let (tier, bps) = crate::domain::pricing::recipe_commission_tier(*live_orders);
            let item_comm = (*line_total * bps + 5000) / 10000;
            let item_net = (*line_total - item_comm).max(0);
            detail_items.push(serde_json::json!({
                "recipe_name": item_name,
                "quantity": qty,
                "line_total_minor": line_total,
                "live_orders": live_orders,
                "tier": tier.as_str(),
                "rate_percent": (bps as f64) / 100.0,
                "commission_minor": item_comm,
                "restaurant_share_minor": item_net,
            }));
        }

        let pairs: Vec<(i64, i64)> = raw_items.iter().map(|&(_, _, lt, mo)| (lt, mo)).collect();
        let (commission_minor, restaurant_share_minor) = if pairs.is_empty() {
            crate::domain::pricing::calculate_restaurant_settlement(subtotal, 800)
        } else {
            crate::domain::pricing::calculate_dynamic_order_commission(&pairs)
        };

        if pay_method == "CASH_ON_DELIVERY" {
            cod_orders += 1;
            if rider_confirmed { cod_confirmed += 1; }
            cod_gross += subtotal;
            cod_comm += commission_minor;
            cod_net += restaurant_share_minor;
        } else {
            online_orders += 1;
            if rider_confirmed { online_confirmed += 1; }
            online_gross += subtotal;
            online_comm += commission_minor;
            online_net += restaurant_share_minor;
        }

        transactions.push(serde_json::json!({
            "id": oid,
            "order_number": val_str(o.get("order_number")),
            "payment_method": pay_method,
            "payment_status": val_str(o.get("payment_status")),
            "rider_payment_confirmed": rider_confirmed,
            "order_status": val_str(o.get("order_status")),
            "gross_sales_minor": subtotal,
            "commission_minor": commission_minor,
            "restaurant_share_minor": restaurant_share_minor,
            "items": detail_items,
            "created_at": val_str(o.get("created_at")),
        }));
    }

    json_ok(
        serde_json::json!({
            "enabled": true,
            "restaurant_name": val_str(rr.get("name")),
            "tiers": [
                { "tier": "LOW", "label": "Low Volume", "range": "1 – 100 live recipe orders", "rate_percent": 8 },
                { "tier": "AVERAGE", "label": "Average Volume", "range": "100 – 500 live recipe orders", "rate_percent": 10 },
                { "tier": "HIGHEST", "label": "Highest Volume", "range": "600+ live recipe orders", "rate_percent": 12 },
            ],
            "recipes": recipes,
            "transactions": transactions,
            "summary": {
                "overall": {
                    "orders": online_orders + cod_orders,
                    "gross_sales_minor": online_gross + cod_gross,
                    "commission_to_decuise_minor": online_comm + cod_comm,
                    "net_to_restaurant_minor": online_net + cod_net,
                },
                "online": {
                    "orders": online_orders,
                    "confirmed_by_rider": online_confirmed,
                    "gross_sales_minor": online_gross,
                    "commission_to_decuise_minor": online_comm,
                    "net_to_restaurant_minor": online_net,
                },
                "cod": {
                    "orders": cod_orders,
                    "confirmed_by_rider": cod_confirmed,
                    "gross_sales_minor": cod_gross,
                    "commission_to_decuise_minor": cod_comm,
                    "net_to_restaurant_minor": cod_net,
                }
            }
        }),
        200,
    )
}

/// Returns all currently active (ONLINE or ON_DELIVERY) approved riders with their
/// latest recorded GPS coordinates for the Partner portal's live "Active Riders" map.
pub async fn partner_active_riders(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };

    let db = get_d1(env)?;
    let restaurant = db
        .prepare("SELECT id, name, address_line1, latitude, longitude FROM restaurants WHERE id = ?1 LIMIT 1")
        .bind(&[rest_id.into()])?
        .first::<HashMap<String, serde_json::Value>>(None)
        .await?;

    let riders = db
        .prepare(
            "SELECT r.id, u.full_name, u.phone, r.availability, r.rating_avg, r.total_deliveries,
                    (SELECT dt.latitude FROM delivery_tracking dt WHERE dt.rider_id = r.id ORDER BY dt.recorded_at DESC LIMIT 1) as latitude,
                    (SELECT dt.longitude FROM delivery_tracking dt WHERE dt.rider_id = r.id ORDER BY dt.recorded_at DESC LIMIT 1) as longitude,
                    (SELECT dt.recorded_at FROM delivery_tracking dt WHERE dt.rider_id = r.id ORDER BY dt.recorded_at DESC LIMIT 1) as last_seen_at,
                    (SELECT o.order_number FROM orders o WHERE o.rider_id = r.id AND o.status IN ('RIDER_ASSIGNED','PICKED_UP','OUT_FOR_DELIVERY') ORDER BY o.updated_at DESC LIMIT 1) as active_order_number
             FROM riders r
             JOIN users u ON r.user_id = u.id
             WHERE r.status = 'ACTIVE'
               AND r.approval_status = 'APPROVED'
               AND r.availability IN ('ONLINE', 'ON_DELIVERY')
             ORDER BY CASE WHEN r.availability = 'ONLINE' THEN 0 ELSE 1 END, u.full_name ASC"
        )
        .all()
        .await?
        .results::<HashMap<String, serde_json::Value>>()?;

    json_ok(
        serde_json::json!({
            "restaurant": restaurant,
            "riders": riders,
        }),
        200,
    )
}

#[derive(Deserialize)]
pub struct CreateOfferReq {
    pub code: String,
    pub title: String,
    pub scope: String, // "ORDER" | "ITEM"
    pub menu_item_id: Option<String>,
    pub discount_type: String, // "PERCENT" | "FIXED"
    pub discount_value: i64,   // 1..100 for PERCENT, paise for FIXED
    pub min_order_minor: Option<i64>,
    pub max_discount_minor: Option<i64>,
}

#[derive(Deserialize)]
pub struct ToggleOfferReq {
    pub is_active: bool,
}

/// Public endpoint: returns ONLY active offers belonging to the specified restaurant.
pub async fn list_public_restaurant_offers(_req: Request, env: &Env, restaurant_id: &str) -> Result<Response> {
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT id, restaurant_id, code, title, scope, menu_item_id, menu_item_name,
                    discount_type, discount_value, min_order_minor, max_discount_minor, is_active, created_at
             FROM restaurant_offers
             WHERE restaurant_id = ?1 AND is_active = 1
             ORDER BY created_at DESC"
        )
        .bind(&[restaurant_id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

pub async fn partner_list_offers(req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let db = get_d1(env)?;
    let res = db
        .prepare(
            "SELECT id, restaurant_id, code, title, scope, menu_item_id, menu_item_name,
                    discount_type, discount_value, min_order_minor, max_discount_minor, is_active, created_at
             FROM restaurant_offers
             WHERE restaurant_id = ?1
             ORDER BY created_at DESC"
        )
        .bind(&[rest_id.into()])?
        .all()
        .await?;
    json_ok(res.results::<HashMap<String, serde_json::Value>>()?, 200)
}

pub async fn partner_create_offer(mut req: Request, env: &Env) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let body: CreateOfferReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid offer payload"),
    };

    let code = body.code.trim().to_uppercase().replace(' ', "");
    let title = body.title.trim().to_string();
    let scope = body.scope.trim().to_uppercase();
    let discount_type = body.discount_type.trim().to_uppercase();

    if code.len() < 3 || code.len() > 24 {
        return json_err(400, "VALIDATION_ERROR", "Offer code must be 3–24 characters");
    }
    if title.is_empty() {
        return json_err(400, "VALIDATION_ERROR", "Offer title is required");
    }
    if scope != "ORDER" && scope != "ITEM" {
        return json_err(400, "VALIDATION_ERROR", "Offer scope must be ORDER or ITEM");
    }
    if discount_type != "PERCENT" && discount_type != "FIXED" {
        return json_err(400, "VALIDATION_ERROR", "Discount type must be PERCENT or FIXED");
    }
    if discount_type == "PERCENT" && (body.discount_value <= 0 || body.discount_value > 100) {
        return json_err(400, "VALIDATION_ERROR", "Percentage discount must be between 1 and 100");
    }
    if discount_type == "FIXED" && body.discount_value <= 0 {
        return json_err(400, "VALIDATION_ERROR", "Rupee discount must be greater than 0");
    }

    let db = get_d1(env)?;
    let mut item_id_opt: Option<String> = None;
    let mut item_name_opt: Option<String> = None;
    if scope == "ITEM" {
        let Some(mid) = body.menu_item_id.as_deref().map(|s| s.trim()).filter(|s| !s.is_empty()) else {
            return json_err(400, "VALIDATION_ERROR", "Please select a menu item for an item offer");
        };
        let item_row = db
            .prepare("SELECT id, name FROM menu_items WHERE id = ?1 AND restaurant_id = ?2 LIMIT 1")
            .bind(&[mid.into(), rest_id.clone().into()])?
            .first::<HashMap<String, serde_json::Value>>(None)
            .await?;
        let Some(ir) = item_row else {
            return json_err(404, "ITEM_NOT_FOUND", "Selected menu item does not belong to your restaurant");
        };
        item_id_opt = Some(val_str(ir.get("id")));
        item_name_opt = Some(val_str(ir.get("name")));
    }

    let id = new_id("off");
    let now = now_utc();
    let min_order = body.min_order_minor.unwrap_or(0).max(0);
    let max_disc = body.max_discount_minor.filter(|v| *v > 0);

    let insert_res = db
        .prepare(
            "INSERT INTO restaurant_offers (id, restaurant_id, code, title, scope, menu_item_id, menu_item_name, discount_type, discount_value, min_order_minor, max_discount_minor, is_active, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 1, ?12, ?12)"
        )
        .bind(&[
            id.clone().into(),
            rest_id.into(),
            code.clone().into(),
            title.clone().into(),
            scope.clone().into(),
            crate::utils::d1_opt_str(item_id_opt.as_deref()),
            crate::utils::d1_opt_str(item_name_opt.as_deref()),
            discount_type.clone().into(),
            d1_int(body.discount_value).into(),
            d1_int(min_order).into(),
            match max_disc {
                Some(v) => d1_int(v).into(),
                None => wasm_bindgen::JsValue::NULL,
            },
            now.into(),
        ])?
        .run()
        .await;

    if let Err(e) = insert_res {
        let msg = e.to_string();
        if msg.contains("UNIQUE") {
            return json_err(409, "DUPLICATE_CODE", "An offer with this code already exists for your restaurant");
        }
        return json_err(500, "DB_ERROR", &msg);
    }

    json_ok(
        serde_json::json!({
            "id": id,
            "code": code,
            "title": title,
            "scope": scope,
            "menu_item_id": item_id_opt,
            "menu_item_name": item_name_opt,
            "discount_type": discount_type,
            "discount_value": body.discount_value,
            "min_order_minor": min_order,
            "max_discount_minor": max_disc,
            "is_active": 1,
        }),
        201,
    )
}

pub async fn partner_toggle_offer(mut req: Request, env: &Env, offer_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let body: ToggleOfferReq = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_err(400, "INVALID_JSON", "Invalid toggle payload"),
    };
    let db = get_d1(env)?;
    db.prepare("UPDATE restaurant_offers SET is_active = ?1, updated_at = ?2 WHERE id = ?3 AND restaurant_id = ?4")
        .bind(&[
            d1_int(if body.is_active { 1 } else { 0 }).into(),
            now_utc().into(),
            offer_id.into(),
            rest_id.into(),
        ])?
        .run()
        .await?;
    json_ok(serde_json::json!({ "id": offer_id, "is_active": body.is_active }), 200)
}

pub async fn partner_delete_offer(req: Request, env: &Env, offer_id: &str) -> Result<Response> {
    let user = match authenticate_request(&req, env).await {
        Ok(u) => u,
        Err((s, c, m)) => return json_err(s, c, &m),
    };
    if let Err((s, c, m)) = require_role(&user, &[UserRole::RestaurantOwner, UserRole::RestaurantStaff]) {
        return json_err(s, c, &m);
    }
    let Some(rest_id) = user.restaurant_id else {
        return json_err(403, "NO_RESTAURANT", "No restaurant assigned");
    };
    let db = get_d1(env)?;
    db.prepare("DELETE FROM restaurant_offers WHERE id = ?1 AND restaurant_id = ?2")
        .bind(&[offer_id.into(), rest_id.into()])?
        .run()
        .await?;
    json_ok(serde_json::json!({ "deleted": true, "id": offer_id }), 200)
}
