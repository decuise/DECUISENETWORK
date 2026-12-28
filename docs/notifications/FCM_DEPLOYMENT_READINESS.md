# FCM Deployment Readiness Report — DECuise

**Date:** 2026-12-28  
**Overall Assessment:** **READY FOR CONTROLLED TESTING** (Not deployed; migrations not executed; physical-device testing pending).

## Readiness Matrix

| Component | Status | Evidence |
|---|---|---|
| Firebase Admin secret (`FIREBASE_SERVICE_ACCOUNT_JSON`) | PASS | Uploaded to `decuise-api` via `wrangler secret put` (`secret_text`); confirmed in `wrangler secret list`. |
| Firebase project ID (`decuise-food-2026`) | PASS | Matches `wrangler.toml`, service account, and all three `google-services.json` files. |
| Firebase Console / IAM permissions | MANUAL VERIFICATION REQUIRED | Verify FCM HTTP v1 API is enabled and service account holds Firebase Cloud Messaging sending role. |
| Rust backend WASM compile (`cargo check --target wasm32-unknown-unknown`) | PASS | Exit code `0` in 4.41s (1 pre-existing unused build dependency `syn` warning). |
| Rust notification unit tests (`cargo test --lib notifications`) | PASS | `13 passed; 0 failed; 0 ignored` in 0.01s. |
| Rust formatting (`cargo fmt --check`) | WARNING | Exit code `1` due to pre-existing formatting diffs in unrelated Rust files (`auth/mod.rs`, `riders.rs`, `utils/mod.rs`). |
| Customer web build (`npm run build:customer`) | PASS | Exit code `0` (12.46s). |
| Restaurant web build (`npm run build:restaurant`) | PASS | Exit code `0` (9.66s). |
| Rider web build (`npm run build:rider`) | PASS | Exit code `0` (8.83s). |
| Capacitor Android sync (all 3 apps) | PASS | `@capacitor/push-notifications@9.0.3` detected in all 3. |
| Customer debug APK (`assembleDebug`) | PASS | `BUILD SUCCESSFUL in 48s` (Android Studio JBR). |
| Restaurant debug APK (`assembleDebug`) | PASS | `BUILD SUCCESSFUL in 43s` (Android Studio JBR). |
| Rider debug APK (`assembleDebug`) | PASS | `BUILD SUCCESSFUL in 37s` (Android Studio JBR). |
| D1 migrations (`0009`, `0010`) | NOT TESTED (SQL reviewed: PASS) | Files reviewed locally; **not executed** on production D1. |
| Secret hygiene & frontend exposure | PASS | Zero private keys in Git, `.env`, `dist`, or APK assets. `.gitignore` hardened. |
| Physical Android device E2E test | NOT TESTED | Pending controlled test execution (`FCM_ANDROID_DEVICE_TEST_PLAN.md`). |
| Deployment status | NOT DEPLOYED | Zero `wrangler deploy` / `wrangler pages deploy` commands run. |

## Remaining Blockers Before Production Rollout
1. Apply `0009_device_tokens.sql` and `0010_notification_preferences_and_outbox.sql` to D1 (with explicit approval).
2. Confirm Firebase Console FCM HTTP v1 API and service-account IAM permissions.
3. Deploy `decuise-api` Worker when approved.
4. Complete the 17-point physical-device test checklist across Customer, Partner, and Rider APKs.
5. Optional follow-up: add a rider-arrived-at-restaurant status/endpoint if `PartnerRiderArrived` is desired, and add a scheduled retry worker for `notification_outbox` `FAILED` rows.

## Recommended Next Steps
1. Approve applying migrations `0009` and `0010` to D1.
2. Approve deploying `decuise-api`.
3. Install the three debug APKs on dedicated test Android devices and run `FCM_ANDROID_DEVICE_TEST_PLAN.md`.
4. Move or remove the downloaded service-account JSON from `C:\Users\ukira\Downloads\` once safely backed up.
