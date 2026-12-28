# FCM Event-to-Recipient Matrix — DECuise

**Source of Truth:** `backend/rust-api/src/notifications/templates.rs` and route triggers in `orders.rs`, `restaurants.rs`, `riders.rs`.

## Actively Wired Business Triggers

| Business Event | Trigger File & Line | Recipient | Target App | Channel ID | Event Template | Route | Preference Category | Idempotency Key Pattern |
|---|---|---|---|---|---|---|---|---|
| Order placed | `orders.rs:582` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderPlaced` | `/orders/{id}/track` | `ORDER` | Event-scoped |
| New order received | `orders.rs:592` | Restaurant owner/staff | Partner | `decuise_partner_orders` | `PartnerNewOrder` | `/live-orders` | `NEW_ORDERS` | Event-scoped per user |
| Customer cancels order | `orders.rs:858` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderCancelled` | `/orders/{id}/track` | `ORDER` | Event-scoped |
| Customer cancels order | `orders.rs:868` | Restaurant owner/staff | Partner | `decuise_partner_orders` | `PartnerOrderCancelled` | `/live-orders` | `ORDER_UPDATES` | Event-scoped per user |
| Restaurant accepts order | `restaurants.rs:428` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderAccepted` | `/orders/{id}/track` | `ORDER` | Event-scoped |
| Food preparation begins | `restaurants.rs:432` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderPreparing` | `/orders/{id}/track` | `ORDER` | Event-scoped |
| Order ready for pickup | `restaurants.rs:436` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderReady` | `/orders/{id}/track` | `ORDER` | Event-scoped |
| Restaurant rejects order | `restaurants.rs:440` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderRejected` | `/orders/{id}/track` | `ORDER` | Event-scoped |
| Rider accepts assignment | `riders.rs:491` | Customer | Customer | `decuise_customer_orders` | `CustomerRiderAssigned` | `/orders/{id}/track` | `DELIVERY` | Event-scoped |
| Rider accepts assignment | `riders.rs:502` | Restaurant owner/staff | Partner | `decuise_partner_orders` | `PartnerRiderAssigned` | `/live-orders` | `ORDER_UPDATES` | Event-scoped per user |
| Order picked up | `riders.rs:718` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderPickedUp` | `/orders/{id}/track` | `DELIVERY` | Event-scoped |
| Order picked up | `riders.rs:729` | Restaurant owner/staff | Partner | `decuise_partner_orders` | `PartnerOrderPickedUp` | `/live-orders` | `ORDER_UPDATES` | Event-scoped per user |
| Out for delivery / approaching | `riders.rs:742` | Customer | Customer | `decuise_customer_orders` | `CustomerRiderApproaching` | `/orders/{id}/track` | `DELIVERY` | Event-scoped |
| Order delivered | `riders.rs` | Customer | Customer | `decuise_customer_orders` | `CustomerOrderDelivered` | `/orders/{id}/track` | `DELIVERY` | Event-scoped |
| Rider earnings credited | `riders.rs` | Rider | Rider | `decuise_rider_dispatch` | `RiderEarningsCredited` | `/earnings` | `EARNINGS` | Event-scoped |
| Exclusive delivery offer created | `riders.rs` (`dispatch_pending_orders`) | Offered Rider | Rider | `decuise_rider_dispatch` | `RiderDeliveryAssigned` | `/` | `ASSIGNMENTS` | `rider_offer:{assign_id}` |
| Admin assigns rider to order | `admin.rs` (`assign_rider_admin`) | Assigned Rider | Rider | `decuise_rider_dispatch` | `RiderDeliveryAssigned` | `/` | `ASSIGNMENTS` | `rider_admin_assign:{assign_id}` |
| Payment succeeded (verified) | `payments.rs` (`verify_payment`, `payment_webhook`, `ownpay_webhook`, `admin_verify_payment`) | Customer | Customer | `decuise_customer_orders` | `CustomerPaymentSucceeded` | `/orders/{id}/payment` | `PAYMENT` | `{source}:{payment_id}:PAID:customer` |
| Payment failed (verified) | `payments.rs` (`verify_payment`, `payment_webhook`, `ownpay_webhook`, `admin_verify_payment`) | Customer | Customer | `decuise_customer_orders` | `CustomerPaymentFailed` | `/orders/{id}/payment` | `PAYMENT` | `{source}:{payment_id}:FAILED:customer` |
| Refund completed | `payments.rs` (`admin_refund_payment`, `ownpay_webhook`) | Customer | Customer | `decuise_customer_orders` | `CustomerRefundCompleted` | `/orders/{id}/payment` | `PAYMENT` | `{source}:{id}:customer` |
| Refund / partial refund update | `payments.rs` (`admin_refund_payment`, `ownpay_webhook`) | Restaurant owner/staff | Partner | `decuise_partner_orders` | `PartnerRefundOrDispute` | `/finance` | `FINANCE` | `{source}:{id}:partner:{uid}` |

## Templates Defined (Unsupported / Not Yet Wired)

No backend state transition or webhook exists yet for these templates, so they were intentionally left unwired:

- **Customer:** `CustomerRefundInitiated` (admin refunds transition directly to `COMPLETED` in `admin_refund_payment`)
- **Partner:** `PartnerPrepReminder`, `PartnerRiderArrived` (no rider-arrived-at-restaurant endpoint/status in codebase), `PartnerSettlementUpdated`, `PartnerOperationalAlert` (mandatory alert)
- **Rider:** `RiderAssignmentCancelled`, `RiderPickupReminder`, `RiderDeliveryLocationUpdated`, `RiderDeliveryStatusUpdated`, `RiderDeliveryCancelled`, `RiderPayoutInitiated`, `RiderPayoutCompleted`, `RiderAccountAlert` (mandatory alert)
