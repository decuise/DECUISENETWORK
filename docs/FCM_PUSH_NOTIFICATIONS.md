# Firebase Cloud Messaging (FCM) Integration — Decuise Android Apps

> Project: **DECuise** · Firebase Project ID: `decuise-food-2026` · Project Number: `156174497924`

## 1. Apps Configured

| App | Package / App ID | `google-services.json` | Notification Channel ID |
| :--- | :--- | :--- | :--- |
| **Customer** | `com.decuise.customer` | `apps/customer/android/app/google-services.json` | `decuise_customer_orders` |
| **Restaurant / Partner** | `com.decuise.partner` | `apps/restaurant/android/app/google-services.json` | `decuise_partner_orders` |
| **Rider** | `com.decuise.rider` | `apps/rider/android/app/google-services.json` | `decuise_rider_dispatch` |

All three Android apps share:
- Root `build.gradle`: `classpath 'com.google.gms:google-services:4.6.0'`
- App `build.gradle`: `implementation platform('com.google.firebase:firebase-bom:35.3.0')` and conditional `apply plugin: 'com.google.gms.google-services'`
- Capacitor plugin: `@capacitor/push-notifications@9.0.3` (no custom `FirebaseMessagingService` required; the plugin handles native FCM reception and token callbacks)
- Manifest permission: `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />` (Android 13+)
- Default channel metadata: `com.google.firebase.messaging.default_notification_channel_id`

## 2. Device-Token Registration API (`backend/rust-api`)

> **Migration file created (NOT executed on production):** `database/migrations/0009_device_tokens.sql`

Table: `device_tokens`
- `id` (TEXT PRIMARY KEY)
- `user_id` (TEXT, FK → `users.id`)
- `app_type` (`customer` | `restaurant` | `rider`)
- `fcm_token` (TEXT UNIQUE — prevents duplicate active rows)
- `platform` (`android` | `ios` | `web`)
- `device_id` (TEXT, persistent per-install UUID)
- `app_version` (TEXT)
- `permission_status` (`granted` | `denied` | `prompt` | `prompt-with-rationale`)
- `is_active` (0 | 1)
- `last_seen_at`, `created_at`, `updated_at`

Endpoints (all require authenticated session via `authenticate_request`):
- `POST /api/v1/devices/register` — retry-safe upsert by `fcm_token`; reassigns ownership if a different user signs in on the same device.
- `POST /api/v1/devices/unregister` / `DELETE /api/v1/devices/unregister` — deactivates token **only** when owned by the requesting `user_id`.
- `GET /api/v1/devices` — lists active devices belonging to the requesting user.

## 3. Client Implementation

Each app contains:
- `src/lib/pushNotifications.ts` — initializes channel, checks/requests Android 13+ permission once (never nags repeatedly after denial), registers token, syncs with backend on login & refresh, unregisters on logout, and resolves app-specific navigation routes.
- `src/components/PushNotificationBridge.tsx` — mounted inside `<BrowserRouter>` + `<AuthProvider>`; displays a dismissible foreground toast banner with tap-to-open and navigates cleanly when tapping background/terminated notifications.

App-specific tap routing:
- **Customer:** order updates → `/orders/:order_id/track`, payment updates → `/orders/:order_id/payment`, offers/promos → `/`, support → `/support`, default → `/notifications`.
- **Restaurant / Partner:** new order / cancellations / order updates → `/live-orders`, rider updates → `/active-riders`, payouts/settlements → `/finance`, support → `/support`.
- **Rider:** delivery assignments / pickup / cancellations → `/`, earnings/payouts → `/earnings`, history → `/history`, account → `/profile`.

## 4. Security Notes

- No Firebase Admin SDK credentials or service-account private keys are stored in any frontend or Android project.
- Unregister requests are strictly scoped by authenticated `user_id`.
- Keep sensitive information (OTPs, full addresses, payment secrets) out of FCM notification payloads.

## 5. Local Testing Instructions

1. Build & sync Android apps:
   ```powershell
   npm run build:customer; npm run build:restaurant; npm run build:rider
   cd apps/customer; npx cap sync android
   cd ../restaurant; npx cap sync android
   cd ../rider; npx cap sync android
   ```
2. Install debug APKs on a physical Android device or emulator with Google Play Services.
3. Log in — confirm Android 13+ notification permission prompt appears once.
4. Send a test message from **Firebase Console → Cloud Messaging → Send your first message** targeting the FCM token printed/registered in `device_tokens`.
5. Verify: foreground banner, background notification tray alert, tap-to-navigate deep link, permission-denied graceful handling, logout deactivation, and account switching.

## 6. Remaining Manual Steps (Not Performed Here)

1. Review and apply `database/migrations/0009_device_tokens.sql` to D1 when ready to deploy backend changes.
2. Deploy `backend/rust-api` Worker to expose `/api/v1/devices/*` in production.
3. Add server-side FCM HTTP v1 dispatch using a Cloudflare Workers secret (`FIREBASE_SERVICE_ACCOUNT_JSON`) — never commit the private key to git.
4. Upload SHA-1 / SHA-256 signing fingerprints in Firebase Console for release builds if using Phone/Google Sign-In alongside FCM.
5. Verify APNs/iOS configuration separately if iOS apps are added later.
