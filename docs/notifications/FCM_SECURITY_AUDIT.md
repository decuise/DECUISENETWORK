# FCM Security Audit — DECuise Ecosystem

**Date:** 2026-12-28  
**Scope:** Cloudflare Workers Rust API (`decuise-api`), D1 Migrations (`0009`, `0010`), Customer / Partner / Rider Android Apps, Repository Secret Hygiene.

## Summary of Controls & Findings

| Control | Status | Evidence / Notes |
|---|---|---|
| Firebase Admin secret stored only in Worker secret | PASS | `FIREBASE_SERVICE_ACCOUNT_JSON` uploaded via `wrangler secret put` to `decuise-api` (`secret_text`); not in source, `.env`, or `dist`. |
| `.gitignore` blocks Firebase Admin JSON & `.dev.vars` | PASS | Hardened line 38 to `*firebase-adminsdk*.json`; verified via `git check-ignore -v` on `backend/rust-api/.dev.vars`, `backend/rust-api/service-account.json`, and `decuise-food-2026-firebase-adminsdk-fbsvc-50396e6cf6.json`. |
| No private keys in Git-tracked files | PASS | `git ls-files` and `git grep` found zero tracked private keys or Admin JSON files. |
| No private keys in frontend source, `.env`, or `dist` | PASS | Scanned `apps/*/src/*`, `apps/*/.env*`, `apps/*/dist/assets/*.js`, and root `.env` key names (`VITE_*` only). |
| No Admin JSON in Android APK assets | PASS | Scanned `apps/*/android/app/src/main/assets` — clean. |
| Role / `app_type` spoofing prevention | PASS | `role_matches_app_type` enforced in `POST /api/v1/devices/register` and `PUT /api/v1/notifications/preferences` (`403 ROLE_APP_MISMATCH`). |
| Device token ownership & account switching | PASS | `DELETE/POST /api/v1/devices/unregister` strictly filters `AND user_id = ?3`. Re-registration on conflict updates `user_id = excluded.user_id` safely on account switch. |
| Arbitrary URL / route injection prevention | PASS | `validate_app_route` (backend) and `isAllowed*Route` (all 3 clients) allowlist prefixes and reject `://`, `..`, and `\`. |
| Log token masking | PASS | `mask_token` masks middle characters; `firebase_auth.rs` and `fcm_client.rs` never log OAuth bearer tokens or full FCM tokens. |
| Privacy-safe push payloads | PASS | Templates in `templates.rs` omit phone numbers, street addresses, and payment credentials. |
| Firebase Console IAM / FCM API enablement | MANUAL VERIFICATION REQUIRED | Cannot inspect external Google Cloud IAM bindings programmatically without Admin API calls. |
| Existing `firebase-adminsdk` JSON in Downloads | WARNING | Key remains on local developer machine (`C:\Users\ukira\Downloads\...`); recommend moving to a password manager or deleting after backup. |

## Architecture Note
- Customer auth uses Firebase Auth JWT verification (`RS256` JWKS).
- Partner & Rider auth use HMAC session tokens (`partner:` / `rider:` prefixes).
- Cloudflare D1 is the authoritative database; Supabase is used only for food-image Storage.

## Local Security Fixes Applied During Audit
- Hardened `.gitignore` rule `firebase-adminsdk*.json` → `*firebase-adminsdk*.json` to match prefixed Firebase downloads.
- Fixed `notification_outbox` update in `backend/rust-api/src/notifications/service.rs` where OAuth error statements were prepared and discarded without `.run().await`.
