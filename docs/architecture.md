# DECuise System Architecture

## Overview
DECuise is a centralized, multi-platform food delivery ecosystem consisting of:
1. **Customer Platform** (`apps/customer` — `customer.decuise`)
2. **Restaurant Partner Platform** (`apps/restaurant` — `restaurant.decuise`)
3. **Rider Platform** (`apps/rider` — `rider.decuise`)
4. **Admin Platform** (`apps/admin` — `admin.decuise`)
5. **Centralized Rust API** (`backend/rust-api` — Cloudflare Workers + Durable Objects)
6. **Shared Relational SQL Database** (`database/migrations` — Cloudflare D1 SQLite)

## Core Security & Architectural Rules
- All four frontends communicate exclusively with the centralized Rust REST & WebSocket API.
- Frontends never access Cloudflare D1 directly.
- Firebase Authentication issues ID tokens; the Rust backend verifies the token and resolves the user's authoritative `role`, `status`, `restaurant_id`, and `rider_id` from the D1 `users` table.
- Financial totals (subtotals, delivery fees, platform fees, taxes, discounts, commissions, settlements, and rider earnings) are calculated exclusively in Rust using integer minor currency units (`i64`).
- Real-time order and delivery updates use Cloudflare Durable Objects (`RealtimeHub`) over WebSockets, with automatic polling fallback in `@decuise/api-client`.
