# FCM Event-to-Notification Mapping — DECuise

> All push payloads are privacy-safe (no addresses, phone numbers, OTPs, or payment credentials). Every notification is persisted in the existing `notifications` table **and** dispatched via FCM HTTP v1 when `FIREBASE_SERVICE_ACCOUNT_JSON` is configured.

## Customer App (`com.decuise.customer` · Channel: `decuise_customer_orders`)

| Event Enum | Type | Category | Title | Target Route | Wired Trigger |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `CustomerOrderPlaced` | `ORDER_PLACED` | `ORDER` | Order Placed | `/orders/:id/track` | `orders.rs:place_order` |
| `CustomerOrderAccepted` | `ORDER_ACCEPTED` | `ORDER` | Order Confirmed | `/orders/:id/track` | `restaurants.rs:partner_update_order_status` |
| `CustomerOrderRejected` | `ORDER_REJECTED` | `ORDER` | Order Declined | `/orders/:id/track` | `restaurants.rs:partner_update_order_status` |
| `CustomerOrderPreparing` | `ORDER_PREPARING` | `ORDER` | Preparing Your Order | `/orders/:id/track` | `restaurants.rs:partner_update_order_status` |
| `CustomerOrderReady` | `ORDER_READY` | `ORDER` | Order Ready for Pickup | `/orders/:id/track` | `restaurants.rs:partner_update_order_status` |
| `CustomerRiderAssigned` | `RIDER_ASSIGNED` | `DELIVERY` | Rider Assigned | `/orders/:id/track` | `riders.rs:accept_delivery` |
| `CustomerOrderPickedUp` | `ORDER_PICKED_UP` | `DELIVERY` | Order Picked Up | `/orders/:id/track` | `riders.rs:update_delivery_status` |
| `CustomerRiderApproaching` | `RIDER_APPROACHING` | `DELIVERY` | Rider Is Almost There | `/orders/:id/track` | `riders.rs:update_delivery_status` (`OUT_FOR_DELIVERY`) |
| `CustomerOrderDelivered` | `ORDER_DELIVERED` | `DELIVERY` | Order Delivered | `/orders/:id/track` | `riders.rs:update_delivery_status` |
| `CustomerOrderCancelled` | `ORDER_CANCELLED` | `ORDER` | Order Cancelled | `/orders/:id/track` | `orders.rs:cancel_order` |
| `CustomerRefundInitiated` | `REFUND_INITIATED` | `PAYMENT` | Refund Initiated | `/orders/:id/payment` | Template ready (call after refund DB write) |
| `CustomerRefundCompleted` | `REFUND_COMPLETED` | `PAYMENT` | Refund Completed | `/orders/:id/payment` | Template ready (call after refund webhook) |
| `CustomerPaymentSucceeded` | `PAYMENT_SUCCEEDED` | `PAYMENT` | Payment Successful | `/orders/:id/payment` | Template ready (call after payment confirmation) |
| `CustomerPaymentFailed` | `PAYMENT_FAILED` | `PAYMENT` | Payment Failed | `/orders/:id/payment` | Template ready (call after payment failure) |

## Restaurant / Partner App (`com.decuise.partner` · Channel: `decuise_partner_orders`)

| Event Enum | Type | Category | Title | Target Route | Wired Trigger |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `PartnerNewOrder` | `NEW_ORDER` | `NEW_ORDERS` | New Order Received | `/live-orders` | `orders.rs:place_order` |
| `PartnerOrderCancelled` | `ORDER_CANCELLED` | `ORDER_UPDATES` | Order Cancelled | `/live-orders` | `orders.rs:cancel_order` |
| `PartnerPrepReminder` | `PREP_REMINDER` | `ORDER_UPDATES` | Preparation Reminder | `/live-orders` | Template ready |
| `PartnerRiderAssigned` | `RIDER_ASSIGNED` | `ORDER_UPDATES` | Rider Assigned | `/live-orders` | `riders.rs:accept_delivery` |
| `PartnerRiderArrived` | `RIDER_ARRIVED` | `ORDER_UPDATES` | Rider Arrived for Pickup | `/live-orders` | Template ready |
| `PartnerOrderPickedUp` | `ORDER_PICKED_UP` | `ORDER_UPDATES` | Order Picked Up | `/live-orders` | `riders.rs:update_delivery_status` |
| `PartnerSettlementUpdated` | `SETTLEMENT_UPDATED` | `FINANCE` | Settlement Updated | `/finance` | Template ready |
| `PartnerRefundOrDispute` | `REFUND_UPDATE` | `FINANCE` | Refund Update | `/finance` | Template ready |
| `PartnerOperationalAlert` | `OPERATIONAL_ALERT` | `OPERATIONAL` | *(dynamic)* | `/notifications` | Template ready (mandatory) |

## Rider App (`com.decuise.rider` · Channel: `decuise_rider_dispatch`)

| Event Enum | Type | Category | Title | Target Route | Wired Trigger |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `RiderDeliveryAssigned` | `DELIVERY_ASSIGNED` | `ASSIGNMENTS` | New Delivery Available | `/` | Template ready |
| `RiderAssignmentCancelled` | `ASSIGNMENT_CANCELLED` | `ASSIGNMENTS` | Delivery Cancelled | `/` | Template ready |
| `RiderPickupReminder` | `PICKUP_REMINDER` | `DELIVERY_UPDATES` | Pickup Reminder | `/` | Template ready |
| `RiderDeliveryLocationUpdated` | `LOCATION_UPDATED` | `DELIVERY_UPDATES` | Delivery Location Updated | `/` | Template ready |
| `RiderDeliveryStatusUpdated` | `DELIVERY_STATUS` | `DELIVERY_UPDATES` | Delivery Updated | `/` | Template ready |
| `RiderDeliveryCancelled` | `DELIVERY_CANCELLED` | `DELIVERY_UPDATES` | Delivery Cancelled | `/history` | Template ready |
| `RiderEarningsCredited` | `EARNINGS_CREDITED` | `EARNINGS` | Earnings Credited | `/earnings` | `riders.rs:update_delivery_status` (`DELIVERED`) |
| `RiderPayoutInitiated` | `PAYOUT_INITIATED` | `EARNINGS` | Payout Initiated | `/earnings` | Template ready |
| `RiderPayoutCompleted` | `PAYOUT_COMPLETED` | `EARNINGS` | Payout Completed | `/earnings` | Template ready |
| `RiderAccountAlert` | `ACCOUNT_ALERT` | `OPERATIONAL` | *(dynamic)* | `/profile` | Template ready (mandatory) |
