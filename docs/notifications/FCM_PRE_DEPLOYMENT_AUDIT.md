# FCM Pre-Deployment Audit — DECuise Ecosystem

**Date:** 2026-12-28  
**Firebase Project ID:** `decuise-food-2026` (Project Number `156174497924`)  
**Cloudflare Worker:** `decuise-api` (`api.decuise.in`)  
**Secret Name:** `FIREBASE_SERVICE_ACCOUNT_JSON`

## Phase-by-Phase Audit Summary

| Phase | Area | Status | Notes |
|---|---|---|---|
| Phase 1 | Repository & configuration audit | PASS | `wrangler.toml`, `google-services.json`, package IDs (`com.decuise.customer`, `com.decuise.partner`, `com.decuise.rider`), `.gitignore`, and secret names verified. |
| Phase 2 | Firebase & Google Cloud readiness | MANUAL VERIFICATION REQUIRED | OAuth scope (`firebase.messaging`), RS256 PKCS#8 signing, token cache buffer (120s), and HTTP v1 endpoint verified locally. Confirm FCM API enabled & IAM permissions in Firebase/GCP Console before live test. |
| Phase 3 | Rust backend audit (`src/notifications/`) | PASS | Fixed OAuth error outbox update bug in `service.rs` (missing `.run().await`), added `SKIPPED` state when secret is missing, and added `DEAD_LETTER` transition + `last_error` recording. |
| Phase 4 | Database & outbox audit (`0009`, `0010`) | PASS | Local SQL review passed (`UNIQUE` constraints, indexes, foreign keys, `CHECK` constraints). Migrations **not executed**. |
| Phase 5 | Event trigger audit | PASS (with 2 unsupported templates noted) | Core order lifecycle + `RiderDeliveryAssigned` (`riders.rs`, `admin.rs`) + verified payment/refund transitions (`payments.rs`) are now wired with idempotency keys. `PartnerRiderArrived` and `CustomerRefundInitiated` have no backend state/endpoint yet and remain intentionally unwired. |
| Phase 6 | Customer Android app | PASS | `@capacitor/push-notifications@9.0.3`, channel `decuise_customer_orders`, one-time Android 13+ prompt, route allowlist, logout unregister, foreground toast + tap nav verified. |
| Phase 7 | Restaurant/Partner Android app | PASS | `@capacitor/push-notifications@9.0.3`, channel `decuise_partner_orders`, role-locked registration (`restaurant`), route allowlist, logout unregister verified. |
| Phase 8 | Rider Android app | PASS | `@capacitor/push-notifications@9.0.3`, channel `decuise_rider_dispatch`, role-locked registration (`rider`), route allowlist, logout unregister verified. |
| Phase 9 | Tests & builds | PASS | `cargo check --target wasm32-unknown-unknown`, `13/13` notification unit tests, all 3 Vite/TS builds, `npx cap sync android` (3 apps), and all 3 sequential Gradle debug APKs passed. `cargo fmt --check` exited `1` (pre-existing style diffs in unrelated Rust files — WARNING). |
| Phase 10 | Physical device testing | NOT TESTED | 17-point manual checklist created in `FCM_ANDROID_DEVICE_TEST_PLAN.md`. |

## Local Fixes Applied
1. **`backend/rust-api/src/notifications/service.rs`**:
   - Fixed OAuth failure path where `UPDATE notification_outbox` was prepared/bound and discarded without `.run().await`.
   - Added explicit `SKIPPED` update (`last_error = 'FCM credentials not configured'`) when `FIREBASE_SERVICE_ACCOUNT_JSON` is absent.
   - Recorded `last_error` on send failure and transitioned to `DEAD_LETTER` when `retry_count + 1 >= max_retries`.
2. **`.gitignore`**:
   - Hardened `firebase-adminsdk*.json` → `*firebase-adminsdk*.json` to ignore prefixed Firebase key downloads.
