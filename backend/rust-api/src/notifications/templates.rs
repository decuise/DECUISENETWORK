use super::payload::{default_route, is_valid_identifier, validate_app_route, AppType, NotificationPayload};
use std::collections::BTreeMap;

/// All supported business notification events across Customer, Restaurant, and Rider apps.
#[derive(Debug, Clone)]
pub enum NotificationEvent {
    // Customer events
    CustomerOrderPlaced { order_id: String, order_number: String },
    CustomerOrderAccepted { order_id: String, order_number: String },
    CustomerOrderRejected { order_id: String, order_number: String },
    CustomerOrderPreparing { order_id: String, order_number: String },
    CustomerOrderReady { order_id: String, order_number: String },
    CustomerRiderAssigned { order_id: String, order_number: String },
    CustomerOrderPickedUp { order_id: String, order_number: String },
    CustomerRiderApproaching { order_id: String, order_number: String },
    CustomerOrderDelivered { order_id: String, order_number: String },
    CustomerOrderCancelled { order_id: String, order_number: String },
    CustomerRefundInitiated { order_id: String, order_number: String },
    CustomerRefundCompleted { order_id: String, order_number: String },
    CustomerPaymentSucceeded { order_id: String, order_number: String },
    CustomerPaymentFailed { order_id: String, order_number: String },

    // Restaurant / Partner events
    PartnerNewOrder { order_id: String, order_number: String },
    PartnerOrderCancelled { order_id: String, order_number: String },
    PartnerPrepReminder { order_id: String, order_number: String },
    PartnerRiderAssigned { order_id: String, order_number: String },
    PartnerRiderArrived { order_id: String, order_number: String },
    PartnerOrderPickedUp { order_id: String, order_number: String },
    PartnerSettlementUpdated { reference_id: String },
    PartnerRefundOrDispute { order_id: String, order_number: String },
    PartnerOperationalAlert { title: String, body: String },

    // Rider events
    RiderDeliveryAssigned { order_id: String, order_number: String },
    RiderAssignmentCancelled { order_id: String, order_number: String },
    RiderPickupReminder { order_id: String, order_number: String },
    RiderDeliveryLocationUpdated { order_id: String, order_number: String },
    RiderDeliveryStatusUpdated { order_id: String, order_number: String, status: String },
    RiderDeliveryCancelled { order_id: String, order_number: String },
    RiderEarningsCredited { reference_id: String },
    RiderPayoutInitiated { reference_id: String },
    RiderPayoutCompleted { reference_id: String },
    RiderAccountAlert { title: String, body: String },
}

impl NotificationEvent {
    pub fn app_type(&self) -> AppType {
        match self {
            NotificationEvent::CustomerOrderPlaced { .. }
            | NotificationEvent::CustomerOrderAccepted { .. }
            | NotificationEvent::CustomerOrderRejected { .. }
            | NotificationEvent::CustomerOrderPreparing { .. }
            | NotificationEvent::CustomerOrderReady { .. }
            | NotificationEvent::CustomerRiderAssigned { .. }
            | NotificationEvent::CustomerOrderPickedUp { .. }
            | NotificationEvent::CustomerRiderApproaching { .. }
            | NotificationEvent::CustomerOrderDelivered { .. }
            | NotificationEvent::CustomerOrderCancelled { .. }
            | NotificationEvent::CustomerRefundInitiated { .. }
            | NotificationEvent::CustomerRefundCompleted { .. }
            | NotificationEvent::CustomerPaymentSucceeded { .. }
            | NotificationEvent::CustomerPaymentFailed { .. } => AppType::Customer,

            NotificationEvent::PartnerNewOrder { .. }
            | NotificationEvent::PartnerOrderCancelled { .. }
            | NotificationEvent::PartnerPrepReminder { .. }
            | NotificationEvent::PartnerRiderAssigned { .. }
            | NotificationEvent::PartnerRiderArrived { .. }
            | NotificationEvent::PartnerOrderPickedUp { .. }
            | NotificationEvent::PartnerSettlementUpdated { .. }
            | NotificationEvent::PartnerRefundOrDispute { .. }
            | NotificationEvent::PartnerOperationalAlert { .. } => AppType::Restaurant,

            NotificationEvent::RiderDeliveryAssigned { .. }
            | NotificationEvent::RiderAssignmentCancelled { .. }
            | NotificationEvent::RiderPickupReminder { .. }
            | NotificationEvent::RiderDeliveryLocationUpdated { .. }
            | NotificationEvent::RiderDeliveryStatusUpdated { .. }
            | NotificationEvent::RiderDeliveryCancelled { .. }
            | NotificationEvent::RiderEarningsCredited { .. }
            | NotificationEvent::RiderPayoutInitiated { .. }
            | NotificationEvent::RiderPayoutCompleted { .. }
            | NotificationEvent::RiderAccountAlert { .. } => AppType::Rider,
        }
    }

    pub fn is_mandatory_security_alert(&self) -> bool {
        matches!(
            self,
            NotificationEvent::PartnerOperationalAlert { .. }
                | NotificationEvent::RiderAccountAlert { .. }
        )
    }

    /// Builds a privacy-safe notification payload (no addresses, phone numbers, or payment secrets).
    pub fn build_payload(&self, notification_id: &str) -> NotificationPayload {
        let app = self.app_type();
        let (event_type, category, title, body, order_id, order_number, route) = match self {
            // Customer
            NotificationEvent::CustomerOrderPlaced { order_id, order_number } => (
                "ORDER_PLACED", "ORDER", "Order Placed",
                format!("Your order {order_number} has been sent to the restaurant."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerOrderAccepted { order_id, order_number } => (
                "ORDER_ACCEPTED", "ORDER", "Order Confirmed",
                format!("Your order {order_number} has been accepted by the restaurant."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerOrderRejected { order_id, order_number } => (
                "ORDER_REJECTED", "ORDER", "Order Declined",
                format!("Your order {order_number} could not be accepted by the restaurant."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerOrderPreparing { order_id, order_number } => (
                "ORDER_PREPARING", "ORDER", "Preparing Your Order",
                format!("The kitchen has started preparing order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerOrderReady { order_id, order_number } => (
                "ORDER_READY", "ORDER", "Order Ready for Pickup",
                format!("Order {order_number} is packed and waiting for a delivery partner."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerRiderAssigned { order_id, order_number } => (
                "RIDER_ASSIGNED", "DELIVERY", "Rider Assigned",
                format!("A delivery partner has been assigned to order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerOrderPickedUp { order_id, order_number } => (
                "ORDER_PICKED_UP", "DELIVERY", "Order Picked Up",
                format!("Your order {order_number} is on the way to you."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerRiderApproaching { order_id, order_number } => (
                "RIDER_APPROACHING", "DELIVERY", "Rider Is Almost There",
                format!("Your delivery partner for order {order_number} is arriving soon."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerOrderDelivered { order_id, order_number } => (
                "ORDER_DELIVERED", "DELIVERY", "Order Delivered",
                format!("Your order {order_number} has been delivered successfully."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerOrderCancelled { order_id, order_number } => (
                "ORDER_CANCELLED", "ORDER", "Order Cancelled",
                format!("Your order {order_number} has been cancelled."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/track"),
            ),
            NotificationEvent::CustomerRefundInitiated { order_id, order_number } => (
                "REFUND_INITIATED", "PAYMENT", "Refund Initiated",
                format!("A refund for order {order_number} has been initiated."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/payment"),
            ),
            NotificationEvent::CustomerRefundCompleted { order_id, order_number } => (
                "REFUND_COMPLETED", "PAYMENT", "Refund Completed",
                format!("Your refund for order {order_number} has been completed."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/payment"),
            ),
            NotificationEvent::CustomerPaymentSucceeded { order_id, order_number } => (
                "PAYMENT_SUCCEEDED", "PAYMENT", "Payment Successful",
                format!("Payment confirmed for order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/payment"),
            ),
            NotificationEvent::CustomerPaymentFailed { order_id, order_number } => (
                "PAYMENT_FAILED", "PAYMENT", "Payment Failed",
                format!("Payment could not be completed for order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                format!("/orders/{order_id}/payment"),
            ),

            // Restaurant / Partner
            NotificationEvent::PartnerNewOrder { order_id, order_number } => (
                "NEW_ORDER", "NEW_ORDERS", "New Order Received",
                format!("Order {order_number} is waiting. Open Live Orders to review it."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/live-orders".to_string(),
            ),
            NotificationEvent::PartnerOrderCancelled { order_id, order_number } => (
                "ORDER_CANCELLED", "ORDER_UPDATES", "Order Cancelled",
                format!("Order {order_number} was cancelled by the customer."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/live-orders".to_string(),
            ),
            NotificationEvent::PartnerPrepReminder { order_id, order_number } => (
                "PREP_REMINDER", "ORDER_UPDATES", "Preparation Reminder",
                format!("Please update preparation status for order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/live-orders".to_string(),
            ),
            NotificationEvent::PartnerRiderAssigned { order_id, order_number } => (
                "RIDER_ASSIGNED", "ORDER_UPDATES", "Rider Assigned",
                format!("A delivery partner accepted order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/live-orders".to_string(),
            ),
            NotificationEvent::PartnerRiderArrived { order_id, order_number } => (
                "RIDER_ARRIVED", "ORDER_UPDATES", "Rider Arrived for Pickup",
                format!("A delivery partner has arrived to pick up order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/live-orders".to_string(),
            ),
            NotificationEvent::PartnerOrderPickedUp { order_id, order_number } => (
                "ORDER_PICKED_UP", "ORDER_UPDATES", "Order Picked Up",
                format!("Order {order_number} has been picked up by the rider."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/live-orders".to_string(),
            ),
            NotificationEvent::PartnerSettlementUpdated { reference_id } => (
                "SETTLEMENT_UPDATED", "FINANCE", "Settlement Updated",
                "Your restaurant settlement status has been updated.".to_string(),
                Some(reference_id.as_str()), None,
                "/finance".to_string(),
            ),
            NotificationEvent::PartnerRefundOrDispute { order_id, order_number } => (
                "REFUND_UPDATE", "FINANCE", "Refund Update",
                format!("There is a refund or dispute update for order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/finance".to_string(),
            ),
            NotificationEvent::PartnerOperationalAlert { title, body } => (
                "OPERATIONAL_ALERT", "OPERATIONAL", title.as_str(),
                body.clone(), None, None,
                "/notifications".to_string(),
            ),

            // Rider
            NotificationEvent::RiderDeliveryAssigned { order_id, order_number } => (
                "DELIVERY_ASSIGNED", "ASSIGNMENTS", "New Delivery Available",
                format!("Delivery {order_number} has been assigned to you. Open the app to review it."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/".to_string(),
            ),
            NotificationEvent::RiderAssignmentCancelled { order_id, order_number } => (
                "ASSIGNMENT_CANCELLED", "ASSIGNMENTS", "Delivery Cancelled",
                format!("Assignment for order {order_number} has been cancelled."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/".to_string(),
            ),
            NotificationEvent::RiderPickupReminder { order_id, order_number } => (
                "PICKUP_REMINDER", "DELIVERY_UPDATES", "Pickup Reminder",
                format!("Order {order_number} is ready for pickup."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/".to_string(),
            ),
            NotificationEvent::RiderDeliveryLocationUpdated { order_id, order_number } => (
                "LOCATION_UPDATED", "DELIVERY_UPDATES", "Delivery Location Updated",
                format!("Dropoff details were updated for order {order_number}."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/".to_string(),
            ),
            NotificationEvent::RiderDeliveryStatusUpdated { order_id, order_number, status } => (
                "DELIVERY_STATUS", "DELIVERY_UPDATES", "Delivery Updated",
                format!("Order {order_number} status is now {}.", status.replace('_', " ")),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/".to_string(),
            ),
            NotificationEvent::RiderDeliveryCancelled { order_id, order_number } => (
                "DELIVERY_CANCELLED", "DELIVERY_UPDATES", "Delivery Cancelled",
                format!("Order {order_number} has been cancelled."),
                Some(order_id.as_str()), Some(order_number.as_str()),
                "/history".to_string(),
            ),
            NotificationEvent::RiderEarningsCredited { reference_id } => (
                "EARNINGS_CREDITED", "EARNINGS", "Earnings Credited",
                "Delivery earnings have been added to your available balance.".to_string(),
                Some(reference_id.as_str()), None,
                "/earnings".to_string(),
            ),
            NotificationEvent::RiderPayoutInitiated { reference_id } => (
                "PAYOUT_INITIATED", "EARNINGS", "Payout Initiated",
                "Your payout request has been initiated.".to_string(),
                Some(reference_id.as_str()), None,
                "/earnings".to_string(),
            ),
            NotificationEvent::RiderPayoutCompleted { reference_id } => (
                "PAYOUT_COMPLETED", "EARNINGS", "Payout Completed",
                "Your payout has been processed successfully.".to_string(),
                Some(reference_id.as_str()), None,
                "/earnings".to_string(),
            ),
            NotificationEvent::RiderAccountAlert { title, body } => (
                "ACCOUNT_ALERT", "OPERATIONAL", title.as_str(),
                body.clone(), None, None,
                "/profile".to_string(),
            ),
        };

        let safe_route = if validate_app_route(app, &route) {
            route
        } else {
            default_route(app).to_string()
        };

        let mut data = BTreeMap::new();
        data.insert("notification_id".to_string(), notification_id.to_string());
        data.insert("type".to_string(), event_type.to_string());
        data.insert("category".to_string(), category.to_string());
        data.insert("route".to_string(), safe_route);
        if let Some(oid) = order_id.filter(|v| is_valid_identifier(v)) {
            data.insert("order_id".to_string(), oid.to_string());
            data.insert("reference_id".to_string(), oid.to_string());
        }
        if let Some(num) = order_number.filter(|v| !v.trim().is_empty()) {
            data.insert("order_number".to_string(), num.to_string());
        }

        NotificationPayload {
            notification_id: notification_id.to_string(),
            event_type: event_type.to_string(),
            category: category.to_string(),
            title: title.to_string(),
            body,
            data,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_customer_order_accepted_payload_is_privacy_safe() {
        let ev = NotificationEvent::CustomerOrderAccepted {
            order_id: "ord_abc123".into(),
            order_number: "DEC-12345678".into(),
        };
        let p = ev.build_payload("ntf_1");
        assert_eq!(p.title, "Order Confirmed");
        assert_eq!(p.data.get("route").map(String::as_str), Some("/orders/ord_abc123/track"));
        assert!(!p.data.contains_key("address"));
        assert!(!p.data.contains_key("phone"));
    }

    #[test]
    fn test_partner_new_order_routes_to_live_orders() {
        let ev = NotificationEvent::PartnerNewOrder {
            order_id: "ord_xyz".into(),
            order_number: "DEC-87654321".into(),
        };
        let p = ev.build_payload("ntf_2");
        assert_eq!(ev.app_type(), AppType::Restaurant);
        assert_eq!(p.data.get("route").map(String::as_str), Some("/live-orders"));
    }

    #[test]
    fn test_rider_earnings_routes_to_earnings() {
        let ev = NotificationEvent::RiderEarningsCredited {
            reference_id: "earn_1".into(),
        };
        let p = ev.build_payload("ntf_3");
        assert_eq!(ev.app_type(), AppType::Rider);
        assert_eq!(p.data.get("route").map(String::as_str), Some("/earnings"));
    }

    #[test]
    fn test_rider_delivery_assigned_payload() {
        let ev = NotificationEvent::RiderDeliveryAssigned {
            order_id: "ord_assign_1".into(),
            order_number: "DEC-ASSIGN1".into(),
        };
        let p = ev.build_payload("ntf_assign_1");
        assert_eq!(ev.app_type(), AppType::Rider);
        assert_eq!(p.category, "ASSIGNMENTS");
        assert_eq!(p.data.get("route").map(String::as_str), Some("/"));
        assert_eq!(p.data.get("order_id").map(String::as_str), Some("ord_assign_1"));
        assert!(!p.data.contains_key("address"));
        assert!(!p.data.contains_key("phone"));
    }

    #[test]
    fn test_payment_and_refund_payloads_are_privacy_safe() {
        let paid = NotificationEvent::CustomerPaymentSucceeded {
            order_id: "ord_pay_1".into(),
            order_number: "DEC-PAY1".into(),
        }
        .build_payload("ntf_pay_ok");
        assert_eq!(paid.category, "PAYMENT");
        assert_eq!(paid.data.get("route").map(String::as_str), Some("/orders/ord_pay_1/payment"));
        assert!(!paid.data.contains_key("card_number"));
        assert!(!paid.data.contains_key("upi_id"));

        let failed = NotificationEvent::CustomerPaymentFailed {
            order_id: "ord_pay_1".into(),
            order_number: "DEC-PAY1".into(),
        }
        .build_payload("ntf_pay_fail");
        assert_eq!(failed.event_type, "PAYMENT_FAILED");
        assert_eq!(failed.data.get("route").map(String::as_str), Some("/orders/ord_pay_1/payment"));

        let refund_cust = NotificationEvent::CustomerRefundCompleted {
            order_id: "ord_ref_1".into(),
            order_number: "DEC-REF1".into(),
        }
        .build_payload("ntf_ref_c");
        assert_eq!(refund_cust.event_type, "REFUND_COMPLETED");
        assert_eq!(refund_cust.data.get("route").map(String::as_str), Some("/orders/ord_ref_1/payment"));

        let refund_partner = NotificationEvent::PartnerRefundOrDispute {
            order_id: "ord_ref_1".into(),
            order_number: "DEC-REF1".into(),
        }
        .build_payload("ntf_ref_p");
        assert_eq!(refund_partner.category, "FINANCE");
        assert_eq!(refund_partner.data.get("route").map(String::as_str), Some("/finance"));
    }

    #[test]
    fn test_invalid_order_id_is_omitted_from_data() {
        let ev = NotificationEvent::CustomerPaymentSucceeded {
            order_id: "../evil?x=1".into(),
            order_number: "DEC-BAD".into(),
        };
        let p = ev.build_payload("ntf_bad");
        assert!(!p.data.contains_key("order_id"));
        assert_eq!(p.data.get("route").map(String::as_str), Some("/notifications"));
    }
}
