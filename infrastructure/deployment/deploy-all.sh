#!/usr/bin/env bash
set -euo pipefail

echo "=== 1. Apply D1 Migrations ==="
cd backend/rust-api
npx wrangler d1 migrations apply decuise-db --remote

echo "=== 2. Deploy Centralized Rust API (Cloudflare Workers) ==="
npx wrangler deploy
cd ../..

echo "=== 3. Build Shared Packages & All 4 Frontends ==="
npm run build:all

echo "=== 4. Deploy Independent Cloudflare Pages Apps ==="
npx wrangler pages deploy apps/customer/dist --project-name=decuise-customer
npx wrangler pages deploy apps/restaurant/dist --project-name=decuise-restaurant
npx wrangler pages deploy apps/rider/dist --project-name=decuise-rider
npx wrangler pages deploy apps/admin/dist --project-name=decuise-admin

echo "=== Deployment Complete ==="
