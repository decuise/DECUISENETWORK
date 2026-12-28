# FCM Android Physical Device Test Plan — DECuise

**Apps Covered:**
1. Customer — `com.decuise.customer` (Channel: `decuise_customer_orders`)
2. Restaurant / Partner — `com.decuise.partner` (Channel: `decuise_partner_orders`)
3. Rider — `com.decuise.rider` (Channel: `decuise_rider_dispatch`)

**Execution Status:** **NOT TESTED** (Requires physical Android 13+ device, applied D1 migrations `0009`/`0010`, and deployed Worker).

## 17-Point Verification Checklist (Run for Each App)

| # | Scenario | Expected Result | Customer | Partner | Rider |
|---|---|---|---|---|---|
| 1 | Fresh APK install | App launches cleanly; no crash before login | NOT TESTED | NOT TESTED | NOT TESTED |
| 2 | First notification permission request | Android 13+ runtime prompt appears once after login | NOT TESTED | NOT TESTED | NOT TESTED |
| 3 | Permission granted | `PushNotifications.register()` succeeds and logs no errors | NOT TESTED | NOT TESTED | NOT TESTED |
| 4 | Permission denied | App remains usable; does not nag repeatedly on restart | NOT TESTED | NOT TESTED | NOT TESTED |
| 5 | FCM token generated | Device receives valid non-empty token from Firebase | NOT TESTED | NOT TESTED | NOT TESTED |
| 6 | Token registered with backend | `POST /api/v1/devices/register` returns `200` with `registered: true` | NOT TESTED | NOT TESTED | NOT TESTED |
| 7 | App in foreground | Dismissible in-app toast banner displays title/body; tap navigates | NOT TESTED | NOT TESTED | NOT TESTED |
| 8 | App in background | System tray notification appears on correct channel | NOT TESTED | NOT TESTED | NOT TESTED |
| 9 | App completely terminated | System tray notification wakes/opens app on tap | NOT TESTED | NOT TESTED | NOT TESTED |
| 10 | Notification tapped | Navigates to allowlisted route without losing auth session | NOT TESTED | NOT TESTED | NOT TESTED |
| 11 | Correct screen opened | Customer → `/orders/:id/track` or `/payment`; Partner → `/live-orders`; Rider → `/` or `/earnings` | NOT TESTED | NOT TESTED | NOT TESTED |
| 12 | Logout | `POST /api/v1/devices/unregister` deactivates token (`is_active = 0`) | NOT TESTED | NOT TESTED | NOT TESTED |
| 13 | Login with another account | Token re-registers cleanly under new `user_id` | NOT TESTED | NOT TESTED | NOT TESTED |
| 14 | Device token ownership updated | Old account no longer receives pushes on that device | NOT TESTED | NOT TESTED | NOT TESTED |
| 15 | Notification preferences changed | `PUT /api/v1/notifications/preferences` suppresses optional push, keeps in-app row | NOT TESTED | NOT TESTED | NOT TESTED |
| 16 | Network temporarily unavailable | App does not crash; retries token registration on next login/open | NOT TESTED | NOT TESTED | NOT TESTED |
| 17 | Invalid or expired FCM token | Backend receives `UNREGISTERED` / `INVALID_ARGUMENT` and sets `is_active = 0` | NOT TESTED | NOT TESTED | NOT TESTED |

## Isolated Live Delivery Procedure (Do Not Execute Without Approval)
1. Apply D1 migrations `0009` and `0010` to a staging/controlled D1 instance first.
2. Deploy `decuise-api` with `FIREBASE_SERVICE_ACCOUNT_JSON` already set.
3. Install debug APKs on dedicated test phones using test accounts only.
4. Trigger one test order end-to-end and verify receipt across Customer, Partner, and Rider.
5. Verify no PII appears in lock-screen notification text and no tokens appear in Worker logs.
