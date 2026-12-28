# DECuise FCM — Stage 1: Single Android Device Preparation

**Date:** 2026-12-28  
**Firebase Project ID:** `decuise-food-2026`  
**Cloudflare Worker:** `decuise-api` (`api.decuise.in`)  
**Overall Stage 1 Status:** **BLOCKED FOR LIVE TESTING** (Device not connected + all 3 debug APKs point directly to production `https://api.decuise.in`).

---

## 1. Device Verification (ADB)
- **ADB Path:** `C:\Users\ukira\AppData\Local\Android\Sdk\platform-tools\adb.exe`
- **Connected Devices:** **None** (`List of devices attached` is empty — `NO_AUTHORIZED_DEVICE_CONNECTED`).
- **Android Version / API Level:** NOT TESTED (connect phone via USB or wireless debugging and tap **Allow USB debugging**).
- **Available Storage / Google Play Services:** NOT TESTED (pending device connection).

## 2. APK Inventory
All three debug APKs exist locally and are validly signed with the local Android Debug certificate:
- **Signer DN:** `C=US, O=Android, CN=Android Debug`
- **SHA-256 Fingerprint:** `594595303684d956ad814bf779058546217617dff368ecd154122156afa2e1e9`

| App | Package ID | Variant | Size | Modified | Exact Path |
|---|---|---|---|---|---|
| Customer | `com.decuise.customer` | `debug` | `14.87 MB` (`15591069` bytes) | `2026-12-28T19:42:48` | `c:\projects\decuise\apps\customer\android\app\build\outputs\apk\debug\app-debug.apk` |
| Restaurant Partner | `com.decuise.partner` | `debug` | `8.82 MB` (`9253194` bytes) | `2026-12-28T19:43:32` | `c:\projects\decuise\apps\restaurant\android\app\build\outputs\apk\debug\app-debug.apk` |
| Rider | `com.decuise.rider` | `debug` | `8.76 MB` (`9189143` bytes) | `2026-12-28T19:44:11` | `c:\projects\decuise\apps\rider\android\app\build\outputs\apk\debug\app-debug.apk` |

*(APKs were NOT installed.)*

## 3. Application Configuration
| App | `appId` | `appName` | Firebase Project ID | Channel ID |
|---|---|---|---|---|
| Customer | `com.decuise.customer` | `Decuise` | `decuise-food-2026` | `decuise_customer_orders` |
| Restaurant Partner | `com.decuise.partner` | `Decuise Partner` | `decuise-food-2026` | `decuise_partner_orders` |
| Rider | `com.decuise.rider` | `Decuise Rider` | `decuise-food-2026` | `decuise_rider_dispatch` |

## 4. API Environment Audit (Non-Secret)
Root `.env` and each app's `src/lib/env.ts` fall back to production when built with `vite build`:
- **Root `.env`:**
  - `VITE_API_BASE_URL=https://api.decuise.in`
  - `VITE_WS_BASE_URL=wss://api.decuise.in`
  - `VITE_FIREBASE_PROJECT_ID=decuise-food-2026`
  - `VITE_DEV_AUTH_BYPASS=false`
- **Built `dist/assets/*.js` URLs verified:**
  - Customer: `https://api.decuise.in`, `wss://api.decuise.in`
  - Restaurant Partner: `https://api.decuise.in`, `wss://api.decuise.in`
  - Rider: `https://api.decuise.in`

## 5. Production Safety Assessment
- **Status:** **BLOCKED for unapproved live testing.**
- All three debug APKs communicate directly with **production** (`https://api.decuise.in`).
- Logging in and granting notification permission triggers `POST https://api.decuise.in/api/v1/devices/register`, which **writes directly to production D1 (`decuise-db`)** once `decuise-api` is deployed and migrations `0009`/`0010` are applied.
- Because `backend/rust-api/wrangler.toml` defines only one environment (`production`), there is **no isolated staging Worker or staging D1** configured yet.

## 6. Test-Account Requirements
Use three distinct, non-production/dedicated test identities:
- **Customer test account** (role: `CUSTOMER`, Firebase Auth login)
- **Restaurant Partner test account** (role: `RESTAURANT_OWNER` or `RESTAURANT_STAFF`, linked to a test restaurant)
- **Rider test account** (role: `RIDER`, approved test rider)

## 7. Single-Device Testing Procedure
All three apps **can safely coexist** on one Android phone (distinct package IDs, app names, notification channels, and isolated WebView `localStorage`).
Once approved and connected:
1. Install all 3 APKs side-by-side (`adb install -r`).
2. Sign in with the dedicated test account in each app **one at a time**.
3. Verify Android 13+ notification permission prompt appears once and channel IDs are registered under App Info → Notifications.
4. Confirm each app generates its own distinct FCM token and registers only under its matching `app_type`.
5. Test foreground banner, background system-tray notification, and notification tap navigation for each app individually (Customer → `/orders/:id/track`, Partner → `/live-orders`, Rider → `/`).
6. Verify logout deactivates that app's token without affecting the other two apps.

## 8. Blocking Issues
1. **No Android device connected via ADB** (`NO_AUTHORIZED_DEVICE_CONNECTED`).
2. **All 3 debug APKs point to production (`https://api.decuise.in`)** — no staging Worker/D1 exists yet.
3. **D1 migrations `0009`/`0010` and `decuise-api` deployment** have not been approved/executed yet.

## 9. Recommended Next Action
1. Connect the Android phone via USB (with Developer Options → USB debugging enabled) and authorize this PC.
2. Decide between:
   - **Option A (Safest):** Create a temporary staging Worker + staging D1 + build debug APKs with `VITE_API_BASE_URL` pointing to staging.
   - **Option B (Explicitly Approved Production Controlled Test):** Approve applying additive migrations `0009`/`0010` to `decuise-db`, deploying `decuise-api`, and testing exclusively with your 3 dedicated test accounts on the connected phone.

---

## Safety Confirmation
- APKs NOT installed.
- Apps NOT launched.
- Production APIs NOT called.
- D1 NOT modified.
- Worker NOT deployed.
- Notifications NOT sent.
