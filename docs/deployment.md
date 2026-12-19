# DECuise Deployment Guide

## 1. Cloudflare D1 Setup
```bash
npx wrangler d1 create decuise-db
# Update database_id in backend/rust-api/wrangler.toml
cd backend/rust-api
npx wrangler d1 migrations apply decuise-db --remote
```

## 2. Rust Backend (Cloudflare Workers)
Set production secrets:
```bash
cd backend/rust-api
npx wrangler secret put FIREBASE_PROJECT_ID
npx wrangler secret put PAYMENT_WEBHOOK_SECRET
npx wrangler deploy
```

## 3. Firebase Configuration
1. Enable Email/Password authentication in Firebase Console.
2. Deploy Storage security rules from `infrastructure/firebase/storage.rules`.
3. Provision the initial `SUPER_ADMIN` user in D1 `users` with their Firebase UID.

## 4. Independent Cloudflare Pages Deployments
Build all packages & apps:
```bash
npm run build:all
```
Deploy each app independently:
```bash
npx wrangler pages deploy apps/customer/dist --project-name=decuise-customer
npx wrangler pages deploy apps/restaurant/dist --project-name=decuise-restaurant
npx wrangler pages deploy apps/rider/dist --project-name=decuise-rider
npx wrangler pages deploy apps/admin/dist --project-name=decuise-admin
```
Configure `VITE_API_BASE_URL`, `VITE_WS_BASE_URL`, and `VITE_FIREBASE_*` environment variables in each Cloudflare Pages project.
