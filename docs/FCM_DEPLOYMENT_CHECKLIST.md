# FCM Production Deployment Checklist — DECuise

> **Current status: NOT DEPLOYED.** All code and migrations are local only.

## 1. Pre-Deployment Checklist
- [ ] Review `database/migrations/0009_device_tokens.sql`
- [ ] Review `database/migrations/0010_notification_preferences_and_outbox.sql`
- [ ] Confirm Firebase Cloud Messaging API (HTTP v1) is enabled in Firebase Console (`decuise-food-2026`)
- [ ] Generate a Firebase Admin service-account JSON key (**do not commit to git**)
- [ ] Confirm `FIREBASE_PROJECT_ID = "decuise-food-2026"` is set in Worker vars

## 2. Database Migrations (Run Only When Approved)
```powershell
npx wrangler d1 execute decuise-db --remote --file "database/migrations/0009_device_tokens.sql"
npx wrangler d1 execute decuise-db --remote --file "database/migrations/0010_notification_preferences_and_outbox.sql"
```

## 3. Cloudflare Worker Secret (Never Commit)
```powershell
Set-Location 'c:\projects\decuise\backend\rust-api'
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
# Paste the single-line JSON contents of the Firebase service-account key
```

## 4. Deploy Backend & Frontends (When Approved)
```powershell
# Backend Worker
Set-Location 'c:\projects\decuise\backend\rust-api'
npx wrangler deploy

# Web frontends (Cloudflare Pages)
npx wrangler pages deploy apps/customer/dist --project-name=decuise-customer --branch=main
npx wrangler pages deploy apps/restaurant/dist --project-name=decuise-restaurant --branch=main
npx wrangler pages deploy apps/rider/dist --project-name=decuise-rider --branch=main
```

## 5. Android Builds & Release Signing
- Register release keystore SHA-1 / SHA-256 fingerprints in Firebase Console.
- Run `npx cap sync android` in each app and build signed release `.aab` bundles via Android Studio.

## 6. Rollback Plan
1. **Disable push delivery instantly without redeploying code:** remove or blank the `FIREBASE_SERVICE_ACCOUNT_JSON` Worker secret (`npx wrangler secret delete FIREBASE_SERVICE_ACCOUNT_JSON`). In-app `notifications` persistence and all order/rider APIs continue working normally.
2. **Revert Worker code:** redeploy previous Cloudflare Worker Version ID via `npx wrangler rollback`.
3. **Database rollback:** `device_tokens`, `notification_preferences`, and `notification_outbox` are purely additive tables and do not alter existing tables. They can be safely left in place or dropped if strictly needed.
