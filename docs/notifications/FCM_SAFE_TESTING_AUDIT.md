# DECuise — FCM Safe Testing & Pre-Deployment Audit

**Date:** 2026-12-28  
**Firebase Project ID:** `decuise-food-2026` (Project Number `156174497924`)  
**Cloudflare Worker:** `decuise-api` (`api.decuise.in`)  
**Service Account:** `firebase-adminsdk-fbsvc@decuise-food-2026.iam.gserviceaccount.com`  
**Worker Secret:** `FIREBASE_SERVICE_ACCOUNT_JSON`

---

## 1. Executive Summary
DECuise's Firebase Cloud Messaging (FCM) HTTP v1 implementation, role-scoped device registry, privacy-safe notification templates, outbox idempotency, and all three Capacitor Android integrations are **ready for authorized controlled testing**. Nothing has been deployed, no D1 migrations have been executed, and no real notifications have been sent.

---

## 2. Firebase Configuration Verification
- **Status:** **PASS**
- Project ID `decuise-food-2026` matches `backend/rust-api/wrangler.toml`, all three `google-services.json` files, and the service-account metadata.

## 3. Google Cloud IAM Verification
- **Status:** **PASS (User-Confirmed in Console)** / **WARNING (Allow IAM Propagation)**
- User confirmed:
  - Firebase Cloud Messaging HTTP v1 API (`fcm.googleapis.com`): **ENABLED**
  - Service account `firebase-adminsdk-fbsvc@decuise-food-2026.iam.gserviceaccount.com`: **ENABLED**
  - Roles assigned: **Firebase Cloud Messaging API Admin**, **Service Account Token Creator**, **Firebase Admin SDK Administrator Service Agent**
- Note: `gcloud` CLI is not installed locally; rely on user-confirmed Console state and allow a few minutes for IAM propagation before the first live test.

## 4. Android Application Verification
| App | Package ID | Channel ID | `google-services.json` | Plugin / BoM / Messaging | Permission & Bridge | Status |
|---|---|---|---|---|---|---|
| Customer | `com.decuise.customer` | `decuise_customer_orders` | Verified (`decuise-food-2026`) | Plugin `4.6.0`, BoM `35.3.0`, `firebase-messaging:25.0.1` | `POST_NOTIFICATIONS`, one-time prompt, toast banner, route allowlist, logout unregister | PASS |
| Restaurant / Partner | `com.decuise.partner` | `decuise_partner_orders` | Verified (`decuise-food-2026`, includes `com.decuise.partner`) | Plugin `4.6.0`, BoM `35.3.0`, `firebase-messaging:25.0.1` | `POST_NOTIFICATIONS`, one-time prompt, toast banner, route allowlist, logout unregister | PASS |
| Rider | `com.decuise.rider` | `decuise_rider_dispatch` | Verified (`decuise-food-2026`, includes `com.decuise.rider`) | Plugin `4.6.0`, BoM `35.3.0`, `firebase-messaging:25.0.1` | `POST_NOTIFICATIONS`, one-time prompt, toast banner, route allowlist, logout unregister | PASS |

## 5. Backend Implementation Review (`backend/rust-api/src/notifications/`)
- **Status:** **PASS**
- `firebase_auth.rs`: Validates `project_id`, `client_email`, PKCS#8 `private_key`, signs `RS256` JWT assertions purely in Rust/WASM, caches OAuth access tokens (scope `https://www.googleapis.com/auth/firebase.messaging`) with a 120s expiry buffer, never logs secrets.
- `fcm_client.rs`: Sends HTTP v1 messages with `HIGH` Android priority and app-specific `channel_id`; classifies `Sent`, `InvalidToken`, `RetryableError`, `PermanentError`; max 3 bounded retry attempts.
- `payload.rs`: Enforces `role_matches_app_type`, `validate_app_route`, `is_valid_identifier`, and `mask_token`.
- `templates.rs`: Privacy-safe templates across Customer (14), Partner (9), Rider (10).
- `service.rs`: Outbox idempotency, always persists in-app `notifications`, respects push preferences (never suppresses mandatory security alerts), marks `SKIPPED` when secret is missing, executes `.run().await` on OAuth error path, records `last_error`, and transitions to `DEAD_LETTER` at `max_retries`. Auto-deactivates invalid tokens.
- Event triggers wired in `orders.rs`, `restaurants.rs`, `riders.rs`, `admin.rs`, and `payments.rs` (HMAC-verified webhooks only; regression protection enabled in both `payment_webhook` and `ownpay_webhook`).

## 6. D1 Migration Safety Assessment (Read-Only)
| Migration | Objects Created | Breaking Changes | Risks | Rollback Strategy | Safe to Apply? |
|---|---|---|---|---|---|
| `0009_device_tokens.sql` | Table `device_tokens` + 2 indexes | None (`CREATE TABLE IF NOT EXISTS`) | Low — requires existing `users` table | Delete Worker secret to halt sends; table is additive and unused by old code | PASS (Safe) |
| `0010_notification_preferences_and_outbox.sql` | Tables `notification_preferences`, `notification_outbox` + 2 indexes | None (`CREATE TABLE IF NOT EXISTS`) | Low — requires existing `users` table | Additive only; never alters existing order/payment tables | PASS (Safe) |

- Migration order confirmed sequential: `0001`–`0008` → `0009_device_tokens.sql` → `0010_notification_preferences_and_outbox.sql`.
- D1 uses application-level authorization (`authenticate_request` + `user_id` scoping), not Postgres RLS.

## 7. Cloudflare Deployment Readiness (Read-Only)
- **Status:** **PASS**
- `backend/rust-api/wrangler.toml`: Worker `decuise-api` (`api.decuise.in`), D1 binding `DB` (`decuise-db`), Durable Object `REALTIME_HUB`, `ENVIRONMENT = "production"`, `FIREBASE_PROJECT_ID = "decuise-food-2026"`.
- Verified secret list (names only): `FIREBASE_SERVICE_ACCOUNT_JSON` (`secret_text`) present alongside existing session/webhook secrets.
- No staging `[env.*]` environment exists in `wrangler.toml`.

## 8. Security Review
- **Status:** **PASS**
- Zero private keys in Git-tracked files, root `.env` (only `VITE_*` keys), `apps/*/src`, `apps/*/dist/assets/*.js`, or APK assets.
- `.gitignore` blocks `.dev.vars`, `service-account*.json`, and `*firebase-adminsdk*.json`.
- Push payloads exclude PII and payment secrets.

## 9. Build and Test Results
| Check | Status | Output |
|---|---|---|
| `cargo fmt --check` | WARNING | Exit `1` — pre-existing style diffs in unrelated Rust files (`auth/mod.rs`, `riders.rs`, `utils/mod.rs`); left untouched |
| `cargo check --target wasm32-unknown-unknown` | PASS | Exit `0` (`4.41s`; 1 pre-existing unused build dependency `syn` warning) |
| `cargo test --lib notifications` | PASS | `13 passed; 0 failed; 0 ignored` (`0.01s`) |
| `npm run build:customer/restaurant/rider` | PASS | All 3 Vite/TS builds succeeded |
| `npx cap sync android` (all 3 apps) | PASS | `@capacitor/push-notifications@9.0.3` synced |
| Customer debug APK (`assembleDebug`) | PASS | `BUILD SUCCESSFUL in 48s` |
| Restaurant debug APK (`assembleDebug`) | PASS | `BUILD SUCCESSFUL in 43s` |
| Rider debug APK (`assembleDebug`) | PASS | `BUILD SUCCESSFUL in 37s` |
| Live FCM delivery test | NOT TESTED | Awaits explicit authorization |

## 10. Controlled Notification Test Plan (Authorized Test Devices Only)
Execute ONLY after D1 migrations `0009`/`0010` and `decuise-api` deployment are approved, using dedicated test accounts:
1. Customer order status notification (`ORDER_ACCEPTED` → `/orders/{id}/track`).
2. Restaurant partner new-order notification (`NEW_ORDER` → `/live-orders`).
3. Rider order assignment notification (`DELIVERY_ASSIGNED` → `/`).
4. Foreground receipt (dismissible in-app toast banner).
5. Background / terminated receipt (system tray on app-specific channel).
6. Notification tap navigation (allowlisted route, auth session preserved).
7. FCM token registration (`POST /api/v1/devices/register` + `GET /api/v1/devices`).
8. Invalid token handling (backend sets `is_active = 0` on `UNREGISTERED`).
9. OAuth token refresh (cached token refreshes cleanly within 120s expiry window).
10. FCM API error handling (outbox marks `FAILED`/`DEAD_LETTER` and records `last_error`).

**Safety gate before any live send:** Verify test `fcm_token` belongs strictly to a test account, confirm payload has zero PII, and get explicit user approval.

## 11. Known Issues
- `PartnerRiderArrived` and `CustomerRefundInitiated` have templates in `templates.rs` but no corresponding backend state/endpoint yet (intentionally unwired).
- No scheduled cron worker exists yet to retry `notification_outbox` rows in `FAILED` status.
- `cargo fmt --check` reports pre-existing formatting differences in unrelated files.

## 12. Required Manual Actions
1. Move or delete `C:\Users\ukira\Downloads\decuise-food-2026-firebase-adminsdk-fbsvc-50396e6cf6.json` after safe backup.
2. Explicitly authorize D1 migrations `0009` and `0010`.
3. Explicitly authorize `decuise-api` deployment.
4. Install the three debug APKs on dedicated test Android devices and confirm test account emails/tokens before running live tests.

## 13. Final Readiness Assessment
- **READY FOR CONTROLLED TESTING** (Not deployed; migrations not executed; no real notifications sent).
