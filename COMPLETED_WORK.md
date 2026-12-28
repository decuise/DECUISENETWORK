# decuIse Platform — Completed Work Summary

> Auto-generated from full codebase analysis and Git history (`main` @ `4eeaccf`) on **2026-12-27**.

---

## 1. Architecture Overview

`c:\projects\decuise` is a full-stack food delivery monorepo with **5 applications**, a **Rust Cloudflare Workers API**, **Cloudflare D1 (SQLite)**, **Supabase Storage**, and **4 shared packages**.

| Layer | Directory | Tech Stack | Role |
| :--- | :--- | :--- | :--- |
| **Customer App** | `apps/customer` | React, Vite, TypeScript, Tailwind, Leaflet, Capacitor Android | Ordering, discovery, live map tracking, UPI/COD checkout |
| **Partner (Restaurant) App** | `apps/restaurant` | React, Vite, TypeScript, Tailwind, Leaflet, Capacitor Android | Live orders, Offer Zone, Active Riders map, menu & payouts |
| **Rider App** | `apps/rider` | React, Vite, TypeScript, Tailwind, Leaflet, Capacitor Android | Exclusive 15s dispatch queue, live GPS, pickup/drop routing |
| **Admin Portal** | `apps/admin` | React, Vite, TypeScript, Tailwind | Operations, billing config, Decuise Pay Hub, approvals |
| **SMS Observer Android** | `apps/sms-observer-android` | Native Java Android | Automated bank SMS / payment notification observer & QR pairing |
| **Backend API** | `backend/rust-api` | Rust (`worker` v0.9), Durable Objects (`RealtimeHub`), D1 | REST API, WebSockets, pricing, dispatch, auth (`api.decuise.in`) |
| **Shared Packages** | `packages/*` | TypeScript | `api-client`, `design-system`, `shared-types`, `validation` |
| **Database Migrations** | `database/migrations` | Cloudflare D1 (SQLite) | 8 versioned migrations (`0001` – `0008`) |

---

## 2. Customer App (`apps/customer`)

**Android Package:** `com.decuise.customer` · **Web Domains:** `decuise.in`, `www.decuise.in`

### Completed Features
- **Discovery & Search** (`DiscoveryPages.tsx`, `SearchPage.tsx`):
  - Restaurant listing with live online/offline status and auto-sliding food image carousels.
  - Standardized food categories with 3D icons and category filtering synced to actual menu items.
  - Dedicated `/search` page with sticky search bar, recent searches, categories, dishes, and restaurants.
- **Mobile & Web Shell** (`CustomerShell.tsx`, `ComingSoonPage.tsx`):
  - Mobile-first 2-line location header linking directly to `/addresses` with high-res round logo.
  - Web `Coming Soon` gate (`Ctrl + Alt + Shift + B` developer bypass), auto-bypassed on native Android (`Capacitor.isNativePlatform()`).
- **Authentication & Onboarding** (`AuthPages.tsx`, `OnboardingPages.tsx`):
  - Redesigned Login / OTP / Onboarding flow using Resend email OTP.
- **Cart, Checkout & Offer Zone** (`CartCheckoutPages.tsx`, `PaymentStatusPage.tsx`):
  - Address-aware live bill calculation (`POST /api/v1/cart/calculate`) with server-side per-km delivery fee, platform fee `%`, and taxes `%`.
  - **My Offer Zone** widget placed between `UPI Pay` and `Delivery Instructions`, strictly scoped to offers from the restaurant currently in the cart, with one-tap `Apply` / `Applied ✓`.
  - Clear `Discount (on items)` bill line so customers see restaurant-funded discounts apply only to the food subtotal.
  - Payment radio cards: Cash on Delivery, Direct UPI / QR, and **UPI Pay** with payment waiting/success flow.
- **Live Order Tracking Map** (`OrderPages.tsx`, `OsmMap.tsx`):
  - Clean Leaflet + OpenStreetMap map with **no API key required** and OSRM road routing.
  - Lifecycle-aware route stages:
    - **Order Placed / Preparing:** dark Restaurant pin + dark `HOME` pin + curved dotted arc.
    - **Rider Assigned / Picked Up / Out for Delivery:** live top-down `rider-icon.png` + solid orange road route (`Rider → Restaurant` or `Rider → Customer` fallback).
    - **Delivered / Cancelled:** route cleared automatically.
  - Seeds `rider_latitude` / `rider_longitude` / `rider_location_updated_at` and `restaurant_latitude` / `restaurant_longitude` directly from `GET /api/v1/orders/:id`, paired with WebSocket + 6-second HTTP safety polling.
  - Compact 4-step order progress tracker (`Placed`, `Preparing`, `On the Way`, `Delivered`) with confirmed prep time badge and busy-kitchen notice.
  - **Delivery Partner** card showing live GPS status badge and direct call button.
- **Android Hardware Back Button** (`MainActivity.java`):
  - Uses `OnBackPressedCallback` to navigate back in WebView history before exiting.
  - Unique Gradle root project name: `decuise-customer-android`.

---

## 3. Partner / Restaurant App (`apps/restaurant`)

**Android Package:** `com.decuise.partner`

### Completed Features
- **Live Orders** (`LiveOrdersPage.tsx`):
  - Kitchen **Online / Offline** status banner toggle (mobile-ordered: Status → Live Orders → 4 KPIs → Kitchen Status).
  - Real-time order enrichment: fetches `GET /api/v1/orders/:id` with in-memory caching so every order card displays **items, quantity badges, prices, delivery address, customer phone, and special instructions**.
  - Clean stacked card layout working identically on **mobile and laptop** with zero text overlap.
  - Displays **offer-applied order price** (`subtotal_minor - discount_minor`), excluding delivery and platform fees, with an `Offer Applied (CODE) −₹X` line inside the card and modal.
  - **Accept Order** modal (minute-by-minute prep time stepper with busy-kitchen notice) and **Reject Order** modal (preset/custom reason).
  - Looping **`order-alert.mp3`** audio alert while `PENDING` orders exist.
  - Fixed React hooks ordering bug that previously caused a blank screen.
- **Active Riders Live Map** (`ActiveRidersPage.tsx`):
  - New **Active Riders** tab (`/active-riders`) in sidebar right below `Orders`.
  - Auto-refreshes every 5 seconds with KPI cards (`Available (Online)`, `On Delivery`, `Sharing Live GPS`).
  - Clean Leaflet + OpenStreetMap map showing `rider-icon.png` markers with green/amber availability dots, popups, `Fit All` / `Refresh`, filter chips (`All` / `Available` / `Busy`), tap-to-focus list, and direct call button.
- **Offer Zone** (`OfferZonePage.tsx`):
  - New **Offer Zone** tab (`/offer-zone`) in sidebar.
  - Create restaurant-scoped offers on **Whole Order** or a **Specific Menu Item** (fixed to read flat `items` array from `/api/v1/restaurants/:id/menu`).
  - Supports both **`% Percentage Off`** and **`₹ Rupee Off`**, optional min order (`₹`), optional max discount (`₹`), plus **Pause / Activate** and **Delete**.
- **Menu, Media & Profile** (`PartnerPages.tsx`, `PartnerMapPicker.tsx`, `supabaseImage.ts`):
  - Standardized platform food categories synced with Customer app.
  - Dish photo compression and upload directly to **Supabase Storage** (`food-images` bucket, metadata in `public.menu_item_images`), replacing old Firestore/inline D1 base64 images.
  - Compliance document cards (FSSAI, PAN, Bank proof, Menu photos, GST, Address/shop proof).
  - **My Location** card with GPS detection and interactive **`Set Pin on Map`** modal — now persists directly to D1 via `PUT /api/v1/partner/profile`.
- **Android Build & Back Button** (`MainActivity.java`, `apps/restaurant/android/app/build.gradle`, `settings.gradle`):
  - Added `OnBackPressedCallback` back-button navigation.
  - Added `targetSdkVersion rootProject.ext.targetSdkVersion` and aligned `versionName "1.0.0"`.
  - Unique Gradle root project name: `decuise-partner-android`.

---

## 4. Rider App (`apps/rider`)

**Android Package:** `com.decuise.rider`

### Completed Features
- **Persistent Login & Auth** (`AuthContext.tsx`, `env.ts`):
  - Saves rider session token and profile in `localStorage` so riders are not repeatedly logged out.
  - Supports rider self-signup and login-code authentication with admin approval workflow.
- **Exclusive 15-Second Sequential Dispatch** (`AvailableOrderCard.tsx`, `RiderPages.tsx`):
  - Backend assigns each unassigned `PREPARING` / `READY_FOR_PICKUP` order to **exactly one** online rider at a time.
  - **No two riders ever see the same order simultaneously.**
  - Card displays a draining **15-second progress bar** (turns red at `≤ 5s`) and a **circular countdown ring** around the reject button (`15s` → `0s`).
  - Clicking Reject or hitting `0s` immediately hides the card, calls `POST /api/v1/riders/deliveries/:id/reject`, and rotates the order to the next online rider.
  - 15-second cooldown prevents back-to-back re-offering when only one rider is online.
  - Looping **`order-alert.mp3`** alert while an incoming offer is active.
  - 3-second dashboard polling for snappy offer rotation.
- **Live Delivery Map & GPS Broadcasting** (`RiderRouteMap.tsx`, `RiderPages.tsx`):
  - Uses exact saved **`delivery_latitude` / `delivery_longitude`** from customer's `user_addresses` and **`restaurant_latitude` / `restaurant_longitude`** from `restaurants` (so Rider and Customer pins always match).
  - Draws live orange OSRM road route **Rider → Restaurant** on `RIDER_ASSIGNED` and **Rider → Customer** on `PICKED_UP` / `OUT_FOR_DELIVERY` (even if restaurant coords are missing).
  - Sends an **immediate GPS ping on order accept**, initial fix on mount, and **8-second stationary heartbeat** so customer tracking never stalls.
  - **GPS accuracy guard**: ignores coarse desktop IP-based location jumps (`> 2000m`) once an accurate GPS fix is obtained.
  - Explicit `Navigate ↗` deep-link with origin/destination coordinates.
- **Android Build & Back Button** (`MainActivity.java`, `settings.gradle`, `AndroidManifest.xml`):
  - Added `OnBackPressedCallback` back-button navigation.
  - Location permissions (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`) and `allowBackup="false"`.
  - Unique Gradle root project name: `decuise-rider-android`.

---

## 5. Admin Portal (`apps/admin`) & SMS Observer (`apps/sms-observer-android`)

- **Admin Operations** (`AdminPages.tsx`):
  - Dashboard, restaurant & rider onboarding/approval, customer status, order assignments, refunds, support tickets, audit logs.
  - Human-friendly billing settings: **Delivery Fee (`1 km = ₹X`)**, **Platform Fee (`%`)**, **Taxes / GST (`%`)**, **Default Commission (`%`)**.
  - Dev CORS proxy configured in `vite.config.ts`.
- **Decuise Pay Hub** (`DecuisePayHub.tsx`):
  - Full 6-tab payment gateway admin hub with UPI accounts, queue management, Gmail/WhatsApp observer switching, QR auto-start, and copyable pairing code.
- **Native Android SMS Observer** (`apps/sms-observer-android`):
  - Foreground service, boot receiver, bank SMS filter, payment notification listener, QR scanner pairing activity, and API client (`decuise-sms-observer.apk`).

---

## 6. Rust Backend API (`backend/rust-api`)

**Production Endpoint:** `https://api.decuise.in`

| Module | File | Highlights |
| :--- | :--- | :--- |
| **Router & Entry** | `src/lib.rs` | All REST routes, CORS handling, WebSocket ticket auth & Durable Object upgrade |
| **Auth** | `src/auth/mod.rs`, `src/routes/auth.rs` | Session tokens, Resend email OTP, role guards, WS ticket issuance |
| **Domain** | `src/domain/{models,pricing,state_machine}.rs` | Order lifecycle state machine, server-side pricing, dynamic 3-tier recipe commission |
| **Orders & Cart** | `src/routes/orders.rs` | Restaurant-scoped Offer Zone discounts (`ORDER` & `ITEM`, `%` & `₹`), per-km delivery fee, `latest_tracking` + rider-level GPS fallback in `get_order_details` |
| **Restaurants & Partner** | `src/routes/restaurants.rs` | Menu/category CRUD, Offer Zone CRUD, `GET /api/v1/partner/active-riders`, `partner_update_profile` saving lat/lng/address, blocks inline `data:` base64 images |
| **Riders & Dispatch** | `src/routes/riders.rs` | Exclusive 15s `dispatch_pending_orders()`, `reject_delivery()`, back-to-back cooldown, exact `delivery_latitude`/`longitude` on `active_orders`, realtime broadcast to both `order:{id}` and `restaurant:{id}` |
| **Payments** | `src/routes/payments.rs` | COD, UPI, Decuise Pay / OwnPay / YouPI webhooks & admin proxy |
| **Customers** | `src/routes/customers.rs` | Addresses, favourites, notifications, reviews, support tickets |
| **Admin** | `src/routes/admin.rs` | Platform settings, approvals, settlements, payouts, coupons, audit logs |
| **Realtime** | `src/realtime/mod.rs` | Durable Object `RealtimeHub` pub/sub channels |

---

## 7. Database Migrations (`database/migrations`)

1. `0001_initial_schema.sql` — Core tables (`users`, `restaurants`, `menu_items`, `orders`, `rider_assignments` with `idx_one_active_assignment_per_order`, `delivery_tracking`, `payments`, settlements, payouts, etc.)
2. `0002_restaurant_login_code_and_tiers.sql` — Partner login codes & tiers
3. `0003_restaurant_allotted_code.sql` — Restaurant allotted code
4. `0004_rider_login_code_and_self_signup.sql` — Rider login codes & self-signup
5. `0005_recipe_tier_commission_and_rider_payment_confirm.sql` — 3-level recipe commission & rider payment confirmation
6. `0006_security_and_highscale_indexes.sql` — High-scale query & uniqueness indexes
7. `0007_email_otps.sql` — Resend email OTP storage
8. `0008_restaurant_offers.sql` — Restaurant-scoped Offer Zone (`restaurant_offers`)

---

## 8. Build, Android & Tooling Fixes

- Resolved duplicate Gradle root project error (`Duplicate root element android`) by setting unique `rootProject.name` in all 3 `settings.gradle` files (`e86d5af`).
- Added `.vscode/settings.json` guards to silence Java 25 Groovy parser errors (`Unsupported class file major version 69`) in Antigravity/VS Code.
- Added Google Play Store configuration, icons, privacy policy page, and feature graphics (`19dae39`, `3a2f165`).
- Saved `KSHATHRIYAFOODS` coordinates (`16.543813, 81.516493`) directly in remote D1 (`decuise-db`).
- Deployed Cloudflare Worker `decuise-api` (`https://api.decuise.in`) with all latest endpoints active.

---

## 9. Pending / Optional Follow-Ups

- Deploy latest web builds to Cloudflare Pages (`decuise-customer`, `decuise-restaurant`, `decuise-rider`) and rebuild APKs/AABs so mobile installs include Offer Zone, Active Riders, laptop/mobile Live Orders improvements, and map tracking fixes.
- Save coordinates for the second restaurant (`Chandrika`) in **Partner → Profile & Settings → My Location**.
- Add `apps/restaurant/android/.idea/` to `.gitignore` if desired to keep `git status` clean.
