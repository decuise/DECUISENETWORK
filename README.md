# DECuise — Food Delivery Ecosystem

A production-oriented, multi-platform food delivery ecosystem built with:
- **4 Independent Frontends** (`apps/customer`, `apps/restaurant`, `apps/rider`, `apps/admin`): React + TypeScript + Vite + React Router
- **Centralized Backend** (`backend/rust-api`): Rust on Cloudflare Workers + Durable Objects WebSockets
- **Shared Database** (`database/migrations`): Cloudflare D1 (SQLite)
- **Auth & Storage**: Firebase Authentication + Firebase Storage

## Local Development
```bash
npm install
npm run build:packages
npm run dev:customer    # http://localhost:5173
npm run dev:restaurant  # http://localhost:5174
npm run dev:rider       # http://localhost:5175
npm run dev:admin       # http://localhost:5176
```
See `docs/` for architecture, database, API, and Cloudflare deployment instructions.
