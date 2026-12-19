# DECuise REST API Reference (`/api/v1`)

All responses use the standard envelope:
```json
{
  "success": true,
  "data": {},
  "error": { "code": "...", "message": "..." }
}
```

## Endpoints
- **Health**: `GET /api/v1/health`
- **Auth**: `GET /api/v1/auth/me`, `POST /api/v1/auth/register-customer`, `PUT /api/v1/auth/profile`
- **Customers**: `GET/POST /api/v1/customers/addresses`, `PUT/DELETE /api/v1/customers/addresses/:id`, `GET /api/v1/customers/favourites`, `POST /api/v1/customers/favourites/toggle`, `GET /api/v1/notifications`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/reviews`, `GET/POST /api/v1/support/tickets`
- **Discovery**: `GET /api/v1/restaurants`, `GET /api/v1/restaurants/:id`, `GET /api/v1/restaurants/:id/menu`, `GET /api/v1/menu/search`
- **Cart & Orders**: `POST /api/v1/cart/calculate`, `GET/POST /api/v1/orders`, `GET /api/v1/orders/:id`, `POST /api/v1/orders/:id/cancel`
- **Payments**: `GET /api/v1/payments`, `POST /api/v1/payments/initiate`, `POST /api/v1/payments/verify`, `POST /api/v1/payments/webhook`
- **Restaurant Partner**: `GET /api/v1/partner/dashboard`, `POST /api/v1/partner/orders/:id/status`, `POST /api/v1/partner/categories`, `POST /api/v1/partner/menu-items`, `PUT /api/v1/partner/menu-items/:id`, `PUT /api/v1/partner/profile`, `GET /api/v1/partner/settlements`
- **Rider**: `GET /api/v1/riders/dashboard`, `POST /api/v1/riders/availability`, `POST /api/v1/riders/deliveries/:id/accept`, `POST /api/v1/riders/deliveries/:id/status`, `POST /api/v1/riders/location`, `POST /api/v1/riders/payouts`, `PUT /api/v1/riders/vehicle`
- **Admin**: `GET /api/v1/admin/dashboard`, `GET/POST /api/v1/admin/restaurants`, `PUT /api/v1/admin/restaurants/:id`, `GET/POST /api/v1/admin/riders`, `PUT /api/v1/admin/riders/:id`, `GET /api/v1/admin/customers`, `GET/PUT /api/v1/admin/settings`, `GET/POST /api/v1/admin/coupons`, `GET /api/v1/admin/finance`, `POST /api/v1/admin/settlements/:id/complete`, `POST /api/v1/admin/payouts/:id/complete`, `POST /api/v1/admin/refunds`, `GET /api/v1/admin/support`, `PUT /api/v1/admin/support/:id`, `GET /api/v1/admin/audit-logs`, `GET /api/v1/admin/users`
- **Real-time**: `GET /api/v1/realtime/ws?channel=<channel>`
