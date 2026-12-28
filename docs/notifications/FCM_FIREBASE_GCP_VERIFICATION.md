# FCM Firebase & Google Cloud Configuration Verification — DECuise

**Date:** 2026-12-28  
**Project ID:** `decuise-food-2026` (Display Name: `DECuise`)  
**Cloudflare Worker:** `decuise-api` (`api.decuise.in`)  
**Service Account:** `firebase-adminsdk-fbsvc@decuise-food-2026.iam.gserviceaccount.com`  
**Worker Secret:** `FIREBASE_SERVICE_ACCOUNT_JSON`

---

## Verification Matrix

| Check | Status | Evidence / Notes |
|---|---|---|
| Firebase project identity (`decuise-food-2026`) | PASS | Matches `backend/rust-api/wrangler.toml`, all 3 `google-services.json` files, and the downloaded service-account metadata. |
| FCM HTTP v1 API (`fcm.googleapis.com`) enabled | MANUAL VERIFICATION REQUIRED | `gcloud` CLI is not installed on this machine (`GCLOUD_NOT_INSTALLED`). Verify manually in Google Cloud Console using the guide below. |
| Service account exists & is enabled | MANUAL VERIFICATION REQUIRED | Email (`firebase-adminsdk-fbsvc@decuise-food-2026.iam.gserviceaccount.com`) matches local JSON metadata, but live GCP account status (`disabled: false`) cannot be queried without `gcloud`. |
| IAM permission `cloudmessaging.messages.create` | MANUAL VERIFICATION REQUIRED | Cannot inspect live project IAM bindings without `gcloud`. Confirm the account holds a least-privilege role containing `cloudmessaging.messages.create` (e.g., **Firebase Cloud Messaging API Admin**). |
| OAuth 2.0 configuration (`firebase_auth.rs`) | PASS | Token URI `https://oauth2.googleapis.com/token`, scope `https://www.googleapis.com/auth/firebase.messaging`, `RS256` PKCS#8 JWT signing, `iss = client_email`, `aud = token_uri`, 120s refresh buffer via Workers `Cache::default()`, errors do not leak credentials. |
| Cloudflare Worker secret (`FIREBASE_SERVICE_ACCOUNT_JSON`) | PASS | Verified read-only via `npx wrangler secret list --name decuise-api` (`type: secret_text`). Backend `load_service_account` reads exact key `FIREBASE_SERVICE_ACCOUNT_JSON`. |
| Customer Android Firebase config (`com.decuise.customer`) | PASS | `google-services.json` (`decuise-food-2026`), Google Services plugin `4.6.0`, Firebase BoM `35.3.0`, `POST_NOTIFICATIONS`, default channel `decuise_customer_orders`. |
| Partner Android Firebase config (`com.decuise.partner`) | PASS | `google-services.json` (`decuise-food-2026`, includes `com.decuise.partner`), plugin `4.6.0`, BoM `35.3.0`, `POST_NOTIFICATIONS`, default channel `decuise_partner_orders`. |
| Rider Android Firebase config (`com.decuise.rider`) | PASS | `google-services.json` (`decuise-food-2026`, includes `com.decuise.rider`), plugin `4.6.0`, BoM `35.3.0`, `POST_NOTIFICATIONS`, default channel `decuise_rider_dispatch`. |
| End-to-end live FCM message delivery | NOT TESTED — REQUIRES EXPLICIT TEST AUTHORIZATION | No real messages sent during verification. |

---

## Manual Verification Guide (Google Cloud & Firebase Console)

Complete these read-only checks before authorizing a live FCM test:

1. **Open the correct Google Cloud project**
   - Go to [Google Cloud Console](https://console.cloud.google.com/) and select project **`decuise-food-2026`** (**DECuise**).
2. **Verify Firebase Cloud Messaging API (HTTP v1) is enabled**
   - Navigate to **APIs & Services → Enabled APIs & Services**.
   - Search for **`Firebase Cloud Messaging API`** (`fcm.googleapis.com`).
   - Confirm status shows **Enabled**. If disabled, click **Enable**. (The Rust backend uses FCM HTTP v1 exclusively.)
3. **Locate the Firebase service account**
   - Navigate to **IAM & Admin → Service Accounts**.
   - Confirm **`firebase-adminsdk-fbsvc@decuise-food-2026.iam.gserviceaccount.com`** exists and is **Enabled**.
4. **Verify IAM sending permissions (least privilege)**
   - Navigate to **IAM & Admin → IAM**.
   - Filter for **`firebase-adminsdk-fbsvc@decuise-food-2026.iam.gserviceaccount.com`**.
   - Confirm it has a role that grants **`cloudmessaging.messages.create`** (for example, **Firebase Cloud Messaging API Admin** or the default Firebase Admin SDK role). Avoid adding broad **Owner** or **Editor** roles if a narrower role is sufficient.
   - If missing, click the pencil icon → **Add another role** → select **Firebase Cloud Messaging API Admin** → **Save**.
5. **Confirm Firebase Console identity**
   - Open [Firebase Console](https://console.firebase.google.com/) → project **DECuise** (`decuise-food-2026`) → **Project Settings → Cloud Messaging**.
   - Confirm **Firebase Cloud Messaging API (V1)** shows **Enabled**.
   - Do **not** share private keys, service-account JSON files, or OAuth tokens in chat or email.

---

## Remaining Blockers Before Authorized Controlled Test
1. Confirm `fcm.googleapis.com` is **Enabled** and the service account is **Enabled** with `cloudmessaging.messages.create`.
2. Apply D1 migrations `0009_device_tokens.sql` and `0010_notification_preferences_and_outbox.sql` (requires explicit approval).
3. Deploy `decuise-api` Worker (requires explicit approval).
4. Execute the physical-device test plan (`FCM_ANDROID_DEVICE_TEST_PLAN.md`) on dedicated test phones.

---

## Safety Confirmation
- No deployment executed.
- No D1 migrations executed.
- No real notifications sent.
- No service-account keys created, rotated, or exposed.
- No IAM permissions or Firebase configuration modified.
