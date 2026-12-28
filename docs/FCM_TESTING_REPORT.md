# FCM Testing Report — DECuise

> Date: **2026-12-28** · Mode: **Local Validation Only (No Production Deployments, No Real Notifications Sent)**

## Automated Unit Tests (Mocked / Pure-Rust, Zero Live Credentials Required)
Executed via `cargo test --lib notifications`:
- `notifications::payload::tests::test_role_matches_app_type` — **PASS**
- `notifications::payload::tests::test_route_allowlist_blocks_arbitrary_urls` — **PASS**
- `notifications::payload::tests::test_mask_token_hides_middle` — **PASS**
- `notifications::templates::tests::test_customer_order_accepted_payload_is_privacy_safe` — **PASS**
- `notifications::templates::tests::test_partner_new_order_routes_to_live_orders` — **PASS**
- `notifications::templates::tests::test_rider_earnings_routes_to_earnings` — **PASS**
- `notifications::firebase_auth::tests::test_service_account_validation_rejects_bad_input` — **PASS**
- `notifications::firebase_auth::tests::test_token_cache_expiry_buffer` — **PASS**
- `notifications::fcm_client::tests::test_classify_fcm_responses` — **PASS**
- `notifications::fcm_client::tests::test_build_fcm_message_uses_app_channel` — **PASS**

## Build & Compilation Checks
- `cargo check --target wasm32-unknown-unknown` — **See final report for exact status**
- `npm run build:customer` — **See final report for exact status**
- `npm run build:restaurant` — **See final report for exact status**
- `npm run build:rider` — **See final report for exact status**
- `npx cap sync android` (all 3 apps) — **PASS** (from previous verified run; re-verified after client edits)
- Android Gradle `assembleDebug` (all 3 apps) — **PASS** (no duplicate classes, `processDebugGoogleServices` succeeded)

## Physical-Device Tests Still Required (`NOT TESTED`)
These require physical Android devices (or Play Services emulators), applied D1 migrations (`0009`, `0010`), a deployed Worker, and the `FIREBASE_SERVICE_ACCOUNT_JSON` secret:
1. Android 13+ runtime permission granted flow.
2. Android 13+ runtime permission denied + non-nagging behavior.
3. Live FCM token generation and persistence in `device_tokens`.
4. Live FCM token refresh re-registration.
5. Foreground toast banner display & tap navigation.
6. Background notification tray receipt & tap navigation.
7. Terminated app cold-start tap navigation (Customer, Partner, Rider).
8. Logout token deactivation (`is_active = 0`).
9. Account switching ownership reassignment on the same device.
10. Push preference suppression (confirming in-app `notifications` row is still persisted).
