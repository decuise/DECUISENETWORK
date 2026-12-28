import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Order, OrderStatus, Restaurant, UserAddress } from '@decuise/shared-types';
import { RealtimeClient } from '@decuise/api-client';
import { formatMoney } from '@decuise/validation';
import { apiClient, ENV, getAuthToken } from '../lib/env';
import { useCart } from '../context/CartContext';
import { DeliveryTrackingMap } from '../components/OsmMap';

async function geocodeAddress(query: string): Promise<{ lat: number; lng: number } | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const cacheKey = `decuise_geo_${trimmed.toLowerCase().slice(0, 120)}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { lat: number; lng: number };
      if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = data?.[0];
    if (!first?.lat || !first?.lon) return null;
    const result = { lat: Number(first.lat), lng: Number(first.lon) };
    if (!Number.isFinite(result.lat) || !Number.isFinite(result.lng)) return null;
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify(result));
    } catch {
      // ignore storage errors
    }
    return result;
  } catch {
    return null;
  }
}

const LIFECYCLE: { key: string; label: string; icon: string; statuses: OrderStatus[] }[] = [
  { key: 'placed', label: 'Placed', icon: 'receipt_long', statuses: ['PENDING'] },
  { key: 'preparing', label: 'Preparing', icon: 'restaurant', statuses: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
  { key: 'on_the_way', label: 'On the Way', icon: 'delivery_dining', statuses: ['RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'] },
  { key: 'delivered', label: 'Delivered', icon: 'home', statuses: ['DELIVERED'] },
];

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Order Placed',
  CONFIRMED: 'Confirmed by Kitchen',
  PREPARING: 'Preparing Your Food',
  READY_FOR_PICKUP: 'Ready for Pickup',
  RIDER_ASSIGNED: 'Rider Assigned',
  PICKED_UP: 'Picked Up by Rider',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Order Delivered',
  CANCELLED: 'Order Cancelled',
};

const RATING_LABELS: Record<number, string> = {
  1: 'Needs work',
  2: 'Below average',
  3: 'Good',
  4: 'Very good',
  5: 'Loved it!',
};

function formatPaymentMethod(method?: string): string {
  switch (method) {
    case 'CASH_ON_DELIVERY':
      return 'Cash on Delivery';
    case 'ONLINE_CARD':
      return 'Online Payment';
    case 'ONLINE_WALLET':
      return 'Wallet';
    default:
      return method ? method.replace(/_/g, ' ') : 'Online Payment';
  }
}

export const OrderHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get<Order[]>('/api/v1/orders')
      .then((res) => setOrders(res.data ?? []))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-12 text-center text-muted-text">Loading order history...</div>;

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Order History</h1>
      {orders.length === 0 ? (
        <div className="bg-surface-subtle border border-brand-light rounded-xl p-10 text-center">
          <p className="font-headline text-headline-sm text-brand-dark">No orders yet</p>
          <p className="font-body text-body-md text-muted-text mt-1">Your past and active orders will appear here.</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-4 px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md"
          >
            Explore Restaurants
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((o) => (
            <div
              key={o.id}
              className="bg-surface border border-brand-light rounded-xl p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-mono-sm text-brand-dark font-bold">{o.order_number}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-orange-tint text-on-orange-tint font-label text-label-sm">
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="font-headline text-title-md text-brand-dark mt-1">
                  {o.restaurant_name || o.restaurant_id}
                </div>
                <div className="font-body text-body-sm text-muted-text">
                  {new Date(o.created_at).toLocaleString()} • {formatMoney(o.total_minor)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/orders/${o.id}/track`)}
                className="px-5 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-md text-brand-dark hover:border-brand-dark"
              >
                Track / Details
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const OrderTrackingPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addItem, clearCart } = useCart();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [msg, setMsg] = useState('');
  const [riderCoords, setRiderCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [customerCoords, setCustomerCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [restaurantCoords, setRestaurantCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [defaultPrepMins, setDefaultPrepMins] = useState<number>(25);

  const [riderUpdatedAt, setRiderUpdatedAt] = useState<string | null>(null);

  const fetchOrder = async () => {
    if (!id) return;
    try {
      const res = await apiClient.get<
        Order & {
          rider_latitude?: number | null;
          rider_longitude?: number | null;
          rider_location_updated_at?: string | null;
          restaurant_latitude?: number | null;
          restaurant_longitude?: number | null;
        }
      >(`/api/v1/orders/${id}`);
      const d = res.data ?? null;
      setOrder(d);
      if (d) {
        const rLat = Number(d.rider_latitude);
        const rLng = Number(d.rider_longitude);
        if (Number.isFinite(rLat) && Number.isFinite(rLng) && (rLat !== 0 || rLng !== 0)) {
          setRiderCoords({ lat: rLat, lng: rLng });
        }
        if (d.rider_location_updated_at) {
          setRiderUpdatedAt(d.rider_location_updated_at);
        }
        const restLat = Number(d.restaurant_latitude);
        const restLng = Number(d.restaurant_longitude);
        if (Number.isFinite(restLat) && Number.isFinite(restLng) && (restLat !== 0 || restLng !== 0)) {
          setRestaurantCoords({ lat: restLat, lng: restLng });
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchOrder();
    if (!id) return;
    const rt = new RealtimeClient({
      wsBaseUrl: ENV.wsBaseUrl,
      channel: `order:${id}`,
      getToken: getAuthToken,
      onEvent: (event) => {
        if (event.type === 'DELIVERY_LOCATION_UPDATED' && event.payload) {
          const lat = Number((event.payload as { latitude?: number }).latitude);
          const lng = Number((event.payload as { longitude?: number }).longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            setRiderCoords({ lat, lng });
            setRiderUpdatedAt(event.timestamp || new Date().toISOString());
          }
        }
        void fetchOrder();
      },
      onPollFallback: fetchOrder,
      pollIntervalMs: 4000,
    });
    rt.start();
    // Always keep a gentle HTTP refresh active so rider GPS never goes stale if WS misses an event
    const gpsPoll = window.setInterval(() => void fetchOrder(), 6000);
    return () => {
      window.clearInterval(gpsPoll);
      rt.stop();
    };
  }, [id]);

  // Resolve Customer & Restaurant coordinates for the live route map
  useEffect(() => {
    if (!order) return;
    let cancelled = false;

    const resolveCoords = async () => {
      // 1. Customer coordinates from saved addresses, falling back to geocoding snapshot
      let cFound: { lat: number; lng: number } | null = null;
      try {
        const addrRes = await apiClient.get<UserAddress[]>('/api/v1/customers/addresses');
        const list = addrRes.data ?? [];
        const snapshot = (order.delivery_address_snapshot || '').toLowerCase();
        const matched =
          list.find((a) => a.line1 && snapshot.includes(a.line1.toLowerCase())) ||
          list.find((a) => a.is_default) ||
          list[0];
        if (
          matched &&
          typeof matched.latitude === 'number' &&
          typeof matched.longitude === 'number' &&
          (matched.latitude !== 0 || matched.longitude !== 0)
        ) {
          cFound = { lat: matched.latitude, lng: matched.longitude };
        }
      } catch {
        // ignore and fall back to geocoding
      }
      if (!cFound && order.delivery_address_snapshot) {
        cFound = await geocodeAddress(order.delivery_address_snapshot);
      }
      if (!cancelled && cFound) setCustomerCoords(cFound);

      // 2. Restaurant coordinates from API, local partner location, or geocoding
      let rFound: { lat: number; lng: number } | null = null;
      try {
        const savedLocal = localStorage.getItem(`decuise_partner_location_${order.restaurant_id}`);
        if (savedLocal) {
          const parsed = JSON.parse(savedLocal) as { lat?: number | string; lng?: number | string };
          const lat = Number(parsed.lat);
          const lng = Number(parsed.lng);
          if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
            rFound = { lat, lng };
          }
        }
      } catch {
        // ignore
      }

      try {
        const restRes = await apiClient.get<Restaurant>(`/api/v1/restaurants/${order.restaurant_id}`);
        const rest = restRes.data;
        if (rest) {
          if (!cancelled && typeof rest.estimated_prep_minutes === 'number' && rest.estimated_prep_minutes > 0) {
            setDefaultPrepMins(rest.estimated_prep_minutes);
          }
          const restLat = Number(rest.latitude);
          const restLng = Number(rest.longitude);
          if (Number.isFinite(restLat) && Number.isFinite(restLng) && (restLat !== 0 || restLng !== 0)) {
            rFound = { lat: restLat, lng: restLng };
          } else if (!rFound) {
            const addrQuery = [rest.address_line1, rest.city, rest.state].filter(Boolean).join(', ');
            if (addrQuery) rFound = await geocodeAddress(addrQuery);
            if (!rFound && rest.name && rest.city) {
              rFound = await geocodeAddress(`${rest.name}, ${rest.city}`);
            }
          }
        }
      } catch {
        // ignore
      }
      if (!cancelled && rFound) setRestaurantCoords(rFound);
    };

    void resolveCoords();
    return () => {
      cancelled = true;
    };
  }, [order?.id, order?.restaurant_id, order?.delivery_address_snapshot]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg pb-12">
        <div className="h-8 w-48 bg-surface-subtle rounded-lg animate-pulse mb-6" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-[420px] bg-surface-subtle rounded-2xl animate-pulse" />
          <div className="lg:col-span-4 h-[420px] bg-surface-subtle rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-gutter-md py-16 text-center">
        <span className="material-symbols-outlined text-[48px] text-muted-text mb-3 block">receipt_long</span>
        <h1 className="font-headline text-headline-sm text-brand-dark">Order not found</h1>
        <p className="font-body text-body-md text-muted-text mt-1">We couldn&apos;t find this order in your history.</p>
        <button
          type="button"
          onClick={() => navigate('/orders')}
          className="mt-5 px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md"
        >
          Back to Orders
        </button>
      </div>
    );
  }

  const canCancel = order.status === 'PENDING' || order.status === 'CONFIRMED';
  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = order.status === 'CANCELLED';
  const activeIndex = LIFECYCLE.findIndex((s) => s.statuses.includes(order.status));
  const progressPct = isDelivered ? 100 : activeIndex >= 0 ? (activeIndex / (LIFECYCLE.length - 1)) * 100 : 0;
  const displayRating = hoverRating ?? rating;

  // Read restaurant-confirmed prep time from status history (note: "PREP_TIME:<mins>")
  const confirmedPrepEntry = [...(order.status_history ?? [])]
    .reverse()
    .find((h) => h.note && h.note.startsWith('PREP_TIME:'));
  const confirmedPrepMins = confirmedPrepEntry?.note
    ? Number(confirmedPrepEntry.note.replace('PREP_TIME:', '').trim())
    : null;
  const shownPrepMins =
    confirmedPrepMins && Number.isFinite(confirmedPrepMins) && confirmedPrepMins > 0
      ? confirmedPrepMins
      : defaultPrepMins;
  const isKitchenBusy =
    !isDelivered &&
    !isCancelled &&
    confirmedPrepMins !== null &&
    Number.isFinite(confirmedPrepMins) &&
    confirmedPrepMins > defaultPrepMins;

  // Read rejection reason from order field or latest CANCELLED history entry
  const cancelNote = [...(order.status_history ?? [])]
    .reverse()
    .find((h) => h.to_status === 'CANCELLED' && h.note)?.note;
  const rejectionReason = order.cancellation_reason || cancelNote || 'No reason provided.';

  const handleCancel = async () => {
    await apiClient.post(`/api/v1/orders/${order.id}/cancel`, { reason: 'Customer requested cancellation' });
    await fetchOrder();
  };

  const handleReorder = () => {
    clearCart();
    for (const item of order.items ?? []) {
      addItem(order.restaurant_id, order.restaurant_name || 'Restaurant', {
        menu_item_id: item.menu_item_id,
        variant_id: null,
        addon_ids: [],
        quantity: item.quantity,
        instructions: item.instructions,
        name: item.item_name,
        unit_price_minor: item.unit_price_minor,
      });
    }
    navigate('/cart');
  };

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      await apiClient.post('/api/v1/reviews', {
        order_id: order.id,
        restaurant_rating: rating,
        rider_rating: rating,
        comment,
      });
      setMsg('Thank you for rating your order!');
    } finally {
      setSubmittingReview(false);
    }
  };

  const statusSubtitle = isDelivered
    ? order.rider_name
      ? `Delivered by ${order.rider_name}`
      : 'Enjoy your meal!'
    : order.rider_name
      ? `${order.rider_name} is on the way with your order`
      : `${order.restaurant_name || 'Kitchen'} is preparing your order`;

  const placedDate = new Date(order.created_at);

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-md md:pt-gutter-lg pb-12 flex flex-col gap-6">
      {/* Top Breadcrumb & Order Header */}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => navigate('/orders')}
          className="inline-flex items-center gap-1.5 w-fit font-label text-label-sm text-muted-text hover:text-brand-dark transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Back to Orders
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-brand-light font-mono text-[12px] font-semibold text-brand-dark">
                {order.order_number}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                  isDelivered
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : isCancelled
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : 'bg-orange-tint text-brand-orange border border-brand-orange/25'
                }`}
              >
                {!isDelivered && !isCancelled && (
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-orange animate-pulse" />
                )}
                {STATUS_LABELS[order.status] || order.status.replace(/_/g, ' ')}
              </span>
            </div>
            <h1 className="font-display text-headline-lg text-brand-dark tracking-tight truncate">
              {order.restaurant_name}
            </h1>
            <p className="font-body text-body-sm text-muted-text mt-0.5">
              Placed on {placedDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} at{' '}
              {placedDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </p>
          </div>

          {canCancel && (
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCancel()}
                className="px-4 py-2.5 rounded-full bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 font-label text-label-md transition-colors"
              >
                Cancel Order
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main 2-Column Asymmetric Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Map + Progress + Timeline */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Cancelled Banner */}
          {isCancelled && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-5 flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-red-100 text-red-600 inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">cancel</span>
              </span>
              <div>
                <h2 className="font-headline text-title-md text-red-900">This order was rejected / cancelled</h2>
                <p className="font-body text-body-sm text-red-700 mt-0.5">
                  Reason: {rejectionReason}
                </p>
              </div>
            </div>
          )}

          {/* Hero Map Card */}
          {!isCancelled && (
            <div className="relative rounded-2xl overflow-hidden border border-brand-light bg-surface shadow-sm">
              <DeliveryTrackingMap
                customerLat={customerCoords?.lat}
                customerLng={customerCoords?.lng}
                restaurantLat={restaurantCoords?.lat}
                restaurantLng={restaurantCoords?.lng}
                riderLat={riderCoords?.lat}
                riderLng={riderCoords?.lng}
                restaurantName={order.restaurant_name || 'Restaurant'}
                orderStatus={order.status}
                className="w-full h-[320px] sm:h-[400px]"
              />

              {/* Top-left subtle map status chip */}
              <div className="absolute top-3 left-3 z-[400] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-white/95 backdrop-blur-md border border-brand-light shadow-sm">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isDelivered ? 'bg-emerald-500' : 'bg-brand-orange animate-pulse'
                  }`}
                />
                <span className="font-label text-[11px] font-semibold text-brand-dark">
                  {isDelivered ? 'Completed' : 'Live Map'}
                </span>
              </div>
            </div>
          )}

          {/* Status Summary Card (moved cleanly below the map) */}
          {!isCancelled && (
            <div className="bg-surface border border-brand-light rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <span
                    className={`inline-flex items-center gap-1 font-label text-[10px] uppercase tracking-wider font-bold ${
                      isDelivered ? 'text-emerald-600' : 'text-brand-orange'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]">
                      {isDelivered ? 'verified' : 'bolt'}
                    </span>
                    {isDelivered ? 'Completed' : 'Live Update'}
                  </span>
                  <div className="font-display text-[20px] leading-tight font-bold text-brand-dark mt-0.5">
                    {STATUS_LABELS[order.status] || order.status.replace(/_/g, ' ')}
                  </div>
                  <p className="font-body text-body-sm text-muted-text mt-0.5">{statusSubtitle}</p>
                </div>

                <div
                  className={`px-3.5 py-2 rounded-xl text-white text-center shrink-0 min-w-[64px] ${
                    isDelivered ? 'bg-emerald-600' : 'bg-brand-orange'
                  }`}
                >
                  <div className="font-display text-[18px] leading-none font-bold tabular-nums">
                    {isDelivered ? '✓' : shownPrepMins}
                  </div>
                  <div className="font-label text-[10px] opacity-90 mt-0.5">
                    {isDelivered ? 'Done' : 'mins'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleReorder}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-brand-orange text-on-brand-orange hover:brightness-95 font-label text-label-md font-semibold shadow-sm transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">replay</span>
                Reorder
              </button>
            </div>
          )}

          {/* Small Busy Kitchen Notice when confirmed prep time exceeds default */}
          {isKitchenBusy && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-start gap-3">
              <span className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-[18px]">schedule</span>
              </span>
              <p className="font-body text-[13px] leading-snug text-amber-900">
                <strong className="font-semibold">Kitchen is busy right now.</strong> Please wait — we will deliver your order as soon as possible.
              </p>
            </div>
          )}

          {/* Compact 4-Step Connected Progress Stepper */}
          {!isCancelled && (
            <div className="bg-surface border border-brand-light rounded-2xl p-5">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-headline text-title-md text-brand-dark">Order Progress</h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold tabular-nums ${
                    isDelivered
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-orange-tint text-brand-orange'
                  }`}
                >
                  {isDelivered ? 'Completed' : `Step ${Math.max(activeIndex + 1, 1)} of ${LIFECYCLE.length}`}
                </span>
              </div>

              <div className="relative grid grid-cols-4 gap-1 items-start">
                {/* Track Background */}
                <div className="absolute top-[22px] left-[12.5%] right-[12.5%] h-[4px] bg-brand-light rounded-full" />
                {/* Active Fill Line */}
                <div
                  className={`absolute top-[22px] left-[12.5%] h-[4px] rounded-full transition-all duration-500 ${
                    isDelivered ? 'bg-emerald-500' : 'bg-brand-orange'
                  }`}
                  style={{ width: `calc(75% * ${progressPct / 100})` }}
                />

                {LIFECYCLE.map((step, idx) => {
                  const completed = idx < activeIndex || isDelivered;
                  const current = idx === activeIndex && !isDelivered;
                  return (
                    <div key={step.key} className="relative z-10 flex flex-col items-center gap-2 text-center">
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center transition-all border-2 ${
                          completed
                            ? isDelivered
                              ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                              : 'bg-brand-orange border-brand-orange text-white shadow-sm'
                            : current
                              ? 'bg-brand-white border-brand-orange text-brand-orange ring-4 ring-brand-orange/20 shadow-sm'
                              : 'bg-surface-subtle border-brand-light text-muted-text'
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-[22px]"
                          style={{
                            fontVariationSettings: completed || current ? "'FILL' 1, 'wght' 600" : "'FILL' 0, 'wght' 400",
                          }}
                        >
                          {completed ? 'check' : step.icon}
                        </span>
                      </div>
                      <span
                        className={`font-label text-[11px] sm:text-[12px] leading-tight ${
                          completed || current ? 'text-brand-dark font-bold' : 'text-muted-text'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        </div>

        {/* Right Column: Receipt Summary + Rider Card + Rating */}
        <div className="lg:col-span-4 flex flex-col gap-6 lg:sticky lg:top-24">
          {/* Itemized Receipt Card */}
          <div className="bg-surface border border-brand-light rounded-2xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-md text-brand-dark">Order Summary</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                  order.payment_status === 'PAID'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : order.payment_status === 'CANCELLED' || (order.status === 'CANCELLED' && order.payment_status === 'PENDING')
                      ? 'bg-slate-100 text-slate-600 border border-slate-200'
                      : 'bg-surface-subtle text-muted-text border border-brand-light'
                }`}
              >
                {order.status === 'CANCELLED' && order.payment_status === 'PENDING' ? 'CANCELLED' : order.payment_status}
              </span>
            </div>

            {/* Items */}
            <div className="flex flex-col divide-y divide-brand-light/70">
              {(order.items ?? []).map((it) => (
                <div key={it.id} className="py-3 first:pt-0 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-orange-tint text-brand-orange font-mono text-[12px] font-bold shrink-0 mt-0.5">
                      {it.quantity}×
                    </span>
                    <div className="min-w-0">
                      <div className="font-body text-body-md text-brand-dark font-medium leading-snug">
                        {it.item_name}
                      </div>
                      {it.variant_name && (
                        <div className="font-body text-[12px] text-muted-text">{it.variant_name}</div>
                      )}
                      {it.addons && it.addons.length > 0 && (
                        <div className="font-body text-[12px] text-muted-text">
                          + {it.addons.map((a) => a.addon_name).join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-body-sm text-brand-dark font-medium tabular-nums shrink-0 mt-0.5">
                    {formatMoney(it.total_price_minor)}
                  </span>
                </div>
              ))}
            </div>

            {/* Bill Breakdown */}
            <div className="pt-3 border-t border-brand-light flex flex-col gap-2 font-body text-body-sm text-muted-text">
              <div className="flex justify-between">
                <span>Item Subtotal</span>
                <span className="tabular-nums text-brand-dark">{formatMoney(order.subtotal_minor)}</span>
              </div>
              {order.restaurant_charges_minor > 0 && (
                <div className="flex justify-between">
                  <span>Restaurant Charges</span>
                  <span className="tabular-nums text-brand-dark">{formatMoney(order.restaurant_charges_minor)}</span>
                </div>
              )}
              {order.delivery_fee_minor > 0 && (
                <div className="flex justify-between">
                  <span>Delivery Fee</span>
                  <span className="tabular-nums text-brand-dark">{formatMoney(order.delivery_fee_minor)}</span>
                </div>
              )}
              {order.platform_fee_minor > 0 && (
                <div className="flex justify-between">
                  <span>Platform Fee</span>
                  <span className="tabular-nums text-brand-dark">{formatMoney(order.platform_fee_minor)}</span>
                </div>
              )}
              {order.tax_minor > 0 && (
                <div className="flex justify-between">
                  <span>Taxes &amp; GST</span>
                  <span className="tabular-nums text-brand-dark">{formatMoney(order.tax_minor)}</span>
                </div>
              )}
              {order.discount_minor > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Discount {order.coupon_code ? `(${order.coupon_code})` : ''}</span>
                  <span className="tabular-nums">−{formatMoney(order.discount_minor)}</span>
                </div>
              )}
            </div>

            {/* Grand Total */}
            <div className="pt-3 border-t border-dashed border-brand-light flex items-center justify-between">
              <div>
                <div className="font-headline text-title-md text-brand-dark">Total Paid</div>
                <div className="font-body text-[12px] text-muted-text">
                  {formatPaymentMethod(order.payment_method)}
                </div>
              </div>
              <span className="font-display text-[22px] font-bold text-brand-dark tabular-nums">
                {formatMoney(order.total_minor)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleReorder}
              className="w-full mt-1 py-2.5 rounded-full bg-surface-subtle hover:bg-orange-tint border border-brand-light hover:border-brand-orange/40 text-brand-dark hover:text-brand-orange font-label text-label-md transition-colors inline-flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
              Order Again
            </button>
          </div>

          {/* Delivery Partner Card */}
          {order.rider_name && !isCancelled && (
            <div className="bg-surface border border-brand-light rounded-2xl p-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">two_wheeler</span>
                </div>
                <div className="min-w-0">
                  <div className="font-label text-[11px] uppercase tracking-wider text-muted-text">
                    Delivery Partner
                  </div>
                  <div className="font-headline text-title-sm text-brand-dark truncate">{order.rider_name}</div>
                  {order.rider_phone && (
                    <div className="font-mono text-[12px] text-muted-text">{order.rider_phone}</div>
                  )}
                  {!isDelivered && (
                    <div className="mt-1 inline-flex items-center gap-1.5 font-label text-[11px]">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          riderCoords ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                        }`}
                      />
                      <span className={riderCoords ? 'text-emerald-700 font-semibold' : 'text-muted-text'}>
                        {riderCoords
                          ? `Live GPS${riderUpdatedAt ? ` · ${new Date(riderUpdatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`
                          : 'Waiting for rider location…'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              {order.rider_phone && (
                <a
                  href={`tel:${order.rider_phone}`}
                  className="px-4 py-2 rounded-full bg-orange-tint text-brand-orange hover:bg-brand-orange hover:text-white font-label text-label-sm inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">call</span>
                  Call
                </a>
              )}
            </div>
          )}

          {/* Interactive Star Rating Card */}
          {isDelivered && (
            <div className="bg-surface border border-brand-light rounded-2xl p-5 sm:p-6">
              <h2 className="font-headline text-title-md text-brand-dark">Rate Your Order</h2>
              <p className="font-body text-body-sm text-muted-text mt-0.5">
                How was your experience with {order.restaurant_name}?
              </p>

              {msg ? (
                <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-emerald-700 font-label text-label-md">
                  <span className="material-symbols-outlined text-[22px]">check_circle</span>
                  {msg}
                </div>
              ) : (
                <form onSubmit={handleReview} className="mt-4 flex flex-col gap-4">
                  <div className="flex flex-col items-center gap-1.5 py-2 px-3 rounded-xl bg-surface-subtle border border-brand-light/80">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= displayRating;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            onMouseEnter={() => setHoverRating(star)}
                            onMouseLeave={() => setHoverRating(null)}
                            className="p-1 transition-transform hover:scale-110 focus:outline-none"
                            aria-label={`Rate ${star} stars`}
                          >
                            <span
                              className={`material-symbols-outlined text-[30px] transition-colors ${
                                active ? 'text-amber-400' : 'text-brand-light'
                              }`}
                              style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}
                            >
                              star
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <span className="font-label text-label-sm text-brand-dark font-medium">
                      {RATING_LABELS[displayRating]} ({displayRating}/5)
                    </span>
                  </div>

                  <div>
                    <label className="block font-label text-label-sm text-brand-dark mb-1.5">
                      Write a review <span className="text-muted-text font-normal">(optional)</span>
                    </label>
                    <textarea
                      rows={3}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder="How was the food quality, packaging, and delivery?"
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:outline-none focus:border-brand-orange resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full py-2.5 rounded-full bg-brand-orange text-on-brand-orange hover:brightness-95 disabled:opacity-60 font-label text-label-md transition-all"
                  >
                    {submittingReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
