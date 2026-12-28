# FCM Security & Architecture Audit — DECuise

> Audit Date: **2026-12-28** · Scope: `backend/rust-api`, `database/migrations`, `apps/{customer,restaurant,rider}`, `.gitignore`

## Architectural Note (Repository Reality vs. Prompt Assumption)
- Customer authentication uses **Firebase Auth JWT verification** (`RS256` against Google JWKS).
- Restaurant/Partner and Rider authentication use **HMAC-signed session tokens** (`decuise_partner_session`, `decuise_rider_session`).
- **Cloudflare D1** is the authoritative relational database (Supabase is used only for food-image Storage in `apps/restaurant/src/lib/supabaseImage.ts`).

## Findings & Remediations

| # | Severity | Finding | Remediation | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **HIGH** | `.gitignore` did not exclude Firebase Admin private credential files (`service-account*.json`, `firebase-adminsdk*.json`, `*.p12`, `*.key`, `*-private-key*.pem`). | Added explicit ignore rules to `.gitignore` while keeping Android client `google-services.json` tracked for Gradle builds. | **FIXED** |
| 2 | **MEDIUM** | `POST /api/v1/devices/register` accepted any `app_type` regardless of authenticated user role (e.g. a `CUSTOMER` could register under `restaurant` or `rider`). | Added strict `role_matches_app_type(&user.role, app_type)` enforcement returning `403 ROLE_APP_MISMATCH`. | **FIXED** |
| 3 | **MEDIUM** | No server-side FCM HTTP v1 credential validation, OAuth token caching, or automatic invalid-token cleanup. | Implemented pure-Rust PKCS#8 RS256 JWT assertion signing (`firebase_auth.rs`), 120s-buffered OAuth caching, HTTP v1 retry/error classification (`fcm_client.rs`), and automatic deactivation of `UNREGISTERED`/invalid tokens. | **FIXED** |
| 4 | **MEDIUM** | Deep-link routes from push payloads lacked strict allowlist validation. | Implemented `validate_app_route()` in backend and per-app allowlist checks in all 3 `pushNotifications.ts` files rejecting `://`, `javascript:`, and `..` traversal. | **FIXED** |
| 5 | **MEDIUM** | No idempotency guard or preference enforcement for push delivery. | Added `database/migrations/0010_notification_preferences_and_outbox.sql` (unapplied), `notification_outbox` unique `idempotency_key`, and `/api/v1/notifications/preferences` endpoints (keeping in-app persistence separate from push preferences). | **FIXED** |
| 6 | **LOW** | Potential raw FCM token leakage in logs. | Added `mask_token()` helper and removed all logging of OAuth tokens, credentials, and raw FCM tokens. | **FIXED** |

## Verified Security Guarantees
1. **Register own devices only:** Enforced by `authenticate_request()` + `role_matches_app_type()`.
2. **No cross-user device listing:** `GET /api/v1/devices` queries strictly `WHERE user_id = ?1`.
3. **No cross-user unregistration:** `POST/DELETE /api/v1/devices/unregister` updates strictly `WHERE fcm_token = ?2 AND user_id = ?3`.
4. **Idempotent registration & account switching:** `ON CONFLICT(fcm_token) DO UPDATE` reassigns ownership on the same device without creating duplicate active rows.
5. **No private keys in source code or APKs:** `FIREBASE_SERVICE_ACCOUNT_JSON` is read strictly from Cloudflare Worker secrets.
6. **Privacy-safe push payloads:** Templates exclude addresses, phone numbers, OTPs, and payment secrets.
