import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'RIDER_ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
];

function isActiveOrderStatus(status: OrderStatus): boolean {
  return ACTIVE_ORDER_STATUSES.includes(status);
}

function isRawRestaurantId(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return /^rest_[a-f0-9-]{8,}$/i.test(trimmed);
}

function formatOrderCardDate(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  const timeStr = date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  if (sameDay) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;
  const dateStr = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
  return `${dateStr} · ${timeStr}`;
}

function getOrderStatusMeta(status: OrderStatus) {
  if (status === 'DELIVERED') {
    return {
      label: 'Delivered',
      badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
      icon: 'check_circle',
      isActive: false,
      isDelivered: true,
      isCancelled: false,
    };
  }
  if (status === 'CANCELLED') {
    return {
      label: 'Cancelled',
      badgeClass: 'bg-red-50 text-red-700 border border-red-200/80',
      icon: 'cancel',
      isActive: false,
      isDelivered: false,
      isCancelled: true,
    };
  }
  const shortMap: Partial<Record<OrderStatus, string>> = {
    PENDING: 'Placed',
    CONFIRMED: 'Confirmed',
    PREPARING: 'Preparing',
    READY_FOR_PICKUP: 'Ready',
    RIDER_ASSIGNED: 'Rider Assigned',
    PICKED_UP: 'Picked Up',
    OUT_FOR_DELIVERY: 'On the Way',
  };
  return {
    label: shortMap[status] || status.replace(/_/g, ' '),
    badgeClass: 'bg-orange-tint text-brand-orange border border-brand-orange/25',
    icon: 'bolt',
    isActive: true,
    isDelivered: false,
    isCancelled: false,
  };
}

type OrderFilterTab = 'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED';

export const OrderHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { replaceCart } = useCart();
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderDetailsMap, setOrderDetailsMap] = useState<Record<string, Order>>({});
  const [restaurantsMap, setRestaurantsMap] = useState<Record<string, Restaurant>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OrderFilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);

    try {
      const [ordersRes, restaurantsRes] = await Promise.allSettled([
        apiClient.get<Order[]>('/api/v1/orders'),
        apiClient.get<Restaurant[]>('/api/v1/restaurants'),
      ]);

      if (ordersRes.status === 'rejected') {
        throw ordersRes.reason;
      }

      const list = ordersRes.value.data ?? [];
      setOrders(list);

      if (restaurantsRes.status === 'fulfilled' && Array.isArray(restaurantsRes.value.data)) {
        const nextRestMap: Record<string, Restaurant> = {};
        for (const r of restaurantsRes.value.data) {
          nextRestMap[r.id] = r;
        }
        setRestaurantsMap(nextRestMap);
      }

      // Enrich recent orders in background so cards display item summaries and resolved names
      const toEnrich = list.slice(0, 15);
      if (toEnrich.length > 0) {
        setLoadingDetails(true);
        const batchSize = 5;
        const collected: Record<string, Order> = {};
        for (let i = 0; i < toEnrich.length; i += batchSize) {
          const slice = toEnrich.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            slice.map((ord) => apiClient.get<Order>(`/api/v1/orders/${ord.id}`))
          );
          results.forEach((r, idx) => {
            if (r.status === 'fulfilled' && r.value.data) {
              collected[slice[idx].id] = r.value.data;
            }
          });
          setOrderDetailsMap((prev) => ({ ...prev, ...collected }));
        }
        setLoadingDetails(false);
      }
    } catch {
      setErrorMsg('Unable to load your orders right now. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  const resolveRestaurantName = useCallback(
    (order: Order): string => {
      const detail = orderDetailsMap[order.id];
      const restaurant = restaurantsMap[order.restaurant_id];
      if (!isRawRestaurantId(detail?.restaurant_name)) return detail!.restaurant_name!.trim();
      if (!isRawRestaurantId(restaurant?.name)) return restaurant!.name.trim();
      if (!isRawRestaurantId(order.restaurant_name)) return order.restaurant_name!.trim();
      return 'Restaurant Order';
    },
    [orderDetailsMap, restaurantsMap]
  );

  const counts = useMemo(() => {
    let active = 0;
    let delivered = 0;
    let cancelled = 0;
    for (const o of orders) {
      if (o.status === 'DELIVERED') delivered += 1;
      else if (o.status === 'CANCELLED') cancelled += 1;
      else active += 1;
    }
    return { all: orders.length, active, delivered, cancelled };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (activeTab === 'ACTIVE' && !isActiveOrderStatus(o.status)) return false;
      if (activeTab === 'DELIVERED' && o.status !== 'DELIVERED') return false;
      if (activeTab === 'CANCELLED' && o.status !== 'CANCELLED') return false;
      if (!q) return true;

      const restName = resolveRestaurantName(o).toLowerCase();
      const orderNum = (o.order_number || '').toLowerCase();
      const detail = orderDetailsMap[o.id];
      const itemsText = (detail?.items ?? o.items ?? [])
        .map((it) => it.item_name.toLowerCase())
        .join(' ');
      return restName.includes(q) || orderNum.includes(q) || itemsText.includes(q);
    });
  }, [orders, activeTab, searchQuery, resolveRestaurantName, orderDetailsMap]);

  const activeFiltered = useMemo(
    () => filteredOrders.filter((o) => isActiveOrderStatus(o.status)),
    [filteredOrders]
  );
  const pastFiltered = useMemo(
    () => filteredOrders.filter((o) => !isActiveOrderStatus(o.status)),
    [filteredOrders]
  );

  const handleReorder = async (order: Order) => {
    setReorderingId(order.id);
    try {
      let detail = orderDetailsMap[order.id];
      if (!detail || !detail.items || detail.items.length === 0) {
        const res = await apiClient.get<Order>(`/api/v1/orders/${order.id}`);
        if (res.data) {
          detail = res.data;
          setOrderDetailsMap((prev) => ({ ...prev, [order.id]: res.data! }));
        }
      }
      const items = detail?.items ?? order.items ?? [];
      const restName = resolveRestaurantName(order);
      if (items.length > 0) {
        replaceCart(
          order.restaurant_id,
          restName,
          items.map((it) => ({
            menu_item_id: it.menu_item_id,
            variant_id: null,
            addon_ids: [],
            quantity: it.quantity,
            instructions: it.instructions,
            name: it.item_name,
            unit_price_minor: it.unit_price_minor,
          }))
        );
        navigate('/cart');
      } else {
        navigate(`/restaurants/${order.restaurant_id}`);
      }
    } catch {
      navigate(`/restaurants/${order.restaurant_id}`);
    } finally {
      setReorderingId(null);
    }
  };

  const renderOrderCard = (o: Order) => {
    const detail = orderDetailsMap[o.id];
    const restaurant = restaurantsMap[o.restaurant_id];
    const statusMeta = getOrderStatusMeta(o.status);
    const restaurantName = resolveRestaurantName(o);
    const thumbUrl = restaurant?.logo_url || restaurant?.cover_url || null;
    const locality = restaurant?.city || restaurant?.address_line1 || null;
    const items = detail?.items ?? o.items ?? [];
    const totalItemCount = items.reduce((sum, it) => sum + (it.quantity || 1), 0);
    const activeStepIdx = LIFECYCLE.findIndex((step) => step.statuses.includes(o.status));
    const isReordering = reorderingId === o.id;
    const riderName = detail?.rider_name || o.rider_name;
    const cancelReason = detail?.cancellation_reason || o.cancellation_reason;

    return (
      <article
        key={o.id}
        className={`bg-brand-white rounded-2xl border overflow-hidden transition-all shadow-[0_1px_4px_rgba(36,35,31,0.04)] hover:shadow-md ${
          statusMeta.isActive
            ? 'border-brand-orange/40 ring-1 ring-brand-orange/10'
            : 'border-brand-light hover:border-brand-orange/35'
        }`}
      >
        {/* Live Progress Strip for Active Orders */}
        {statusMeta.isActive && (
          <div className="bg-gradient-to-r from-[#FFF3EE] to-[#FFF9F6] border-b border-brand-orange/15 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 font-label text-[11px] font-bold text-brand-orange uppercase tracking-wide">
                <span className="w-2 h-2 rounded-full bg-brand-orange animate-pulse" />
                {STATUS_LABELS[o.status] || statusMeta.label}
              </span>
              {riderName && (
                <span className="inline-flex items-center gap-1 font-label text-[11px] font-medium text-brand-dark truncate max-w-[150px]">
                  <span className="material-symbols-outlined text-[14px] text-brand-orange">two_wheeler</span>
                  {riderName}
                </span>
              )}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {LIFECYCLE.map((step, idx) => {
                const filled = idx <= Math.max(activeStepIdx, 0);
                return (
                  <div key={step.key} className="flex flex-col gap-1">
                    <div
                      className={`h-1.5 rounded-full transition-all ${
                        filled ? 'bg-brand-orange' : 'bg-brand-orange/20'
                      }`}
                    />
                    <span
                      className={`font-label text-[10px] leading-none truncate ${
                        filled ? 'text-brand-dark font-semibold' : 'text-muted-text'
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

        <div className="p-4 flex flex-col gap-3.5">
          {/* Header Row: Restaurant Thumbnail + Name + Status Pill */}
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate(`/restaurants/${o.restaurant_id}`)}
              className="flex items-center gap-3 min-w-0 flex-1 text-left group"
            >
              {thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt={restaurantName}
                  className="w-12 h-12 rounded-xl object-cover border border-brand-light/80 shrink-0 bg-surface-subtle"
                />
              ) : (
                <span
                  className={`w-12 h-12 rounded-xl inline-flex items-center justify-center shrink-0 border ${
                    statusMeta.isActive
                      ? 'bg-orange-tint text-brand-orange border-brand-orange/20'
                      : statusMeta.isCancelled
                        ? 'bg-red-50/70 text-red-500 border-red-100'
                        : 'bg-surface-subtle text-brand-dark/75 border-brand-light/80'
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px]">restaurant</span>
                </span>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <h3 className="font-headline text-[15px] sm:text-[16px] font-bold text-brand-dark group-hover:text-brand-orange transition-colors truncate">
                    {restaurantName}
                  </h3>
                  <span className="material-symbols-outlined text-[16px] text-muted-text group-hover:text-brand-orange transition-colors shrink-0">
                    chevron_right
                  </span>
                </div>
                <p className="font-body text-[12px] text-muted-text truncate mt-0.5">
                  {locality ? `${locality} · ` : ''}
                  {formatOrderCardDate(o.created_at)}
                </p>
              </div>
            </button>

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-[11px] font-bold shrink-0 ${statusMeta.badgeClass}`}
            >
              {statusMeta.isActive ? (
                <span className="w-1.5 h-1.5 rounded-full bg-brand-orange animate-pulse" />
              ) : (
                <span className="material-symbols-outlined text-[13px]">{statusMeta.icon}</span>
              )}
              {statusMeta.label}
            </span>
          </div>

          {/* Ordered Items Receipt Preview */}
          <div className="rounded-xl bg-surface-subtle/80 border border-brand-light/70 px-3 py-2.5">
            {items.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {items.slice(0, 3).map((it) => (
                  <div key={it.id} className="flex items-baseline justify-between gap-2 text-[13px]">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-brand-white border border-brand-light font-mono text-[11px] font-bold text-brand-dark shrink-0">
                        {it.quantity}×
                      </span>
                      <span className="font-body text-brand-dark truncate">
                        {it.item_name}
                        {it.variant_name ? (
                          <span className="text-muted-text"> ({it.variant_name})</span>
                        ) : null}
                      </span>
                    </div>
                    <span className="font-mono text-[12px] text-muted-text tabular-nums shrink-0">
                      {formatMoney(it.total_price_minor)}
                    </span>
                  </div>
                ))}
                {items.length > 3 && (
                  <div className="font-label text-[11px] text-brand-orange font-semibold pt-0.5">
                    +{items.length - 3} more item{items.length - 3 > 1 ? 's' : ''}
                  </div>
                )}
              </div>
            ) : loadingDetails && !detail ? (
              <div className="flex items-center justify-between gap-3 py-0.5 animate-pulse">
                <div className="h-3.5 w-44 rounded bg-brand-light/80" />
                <div className="h-3.5 w-12 rounded bg-brand-light/80" />
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-[12px] text-muted-text">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span className="material-symbols-outlined text-[15px] text-muted-text shrink-0">
                    receipt_long
                  </span>
                  <span className="truncate">
                    {o.delivery_address_snapshot || formatPaymentMethod(o.payment_method)}
                  </span>
                </span>
                <span className="font-label text-[11px] font-semibold text-brand-orange shrink-0">
                  View receipt
                </span>
              </div>
            )}

            {statusMeta.isCancelled && cancelReason && (
              <div className="mt-2 pt-2 border-t border-brand-light/70 flex items-start gap-1.5 text-[11px] text-red-700">
                <span className="material-symbols-outlined text-[14px] shrink-0 mt-0.5">info</span>
                <span className="line-clamp-2">{cancelReason}</span>
              </div>
            )}
          </div>

          {/* Order Meta & Bill Total Row */}
          <div className="flex items-center justify-between gap-3 px-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span className="font-mono text-[11px] font-semibold text-muted-text bg-surface-subtle px-2 py-0.5 rounded-md border border-brand-light/70">
                {o.order_number}
              </span>
              <span className="inline-flex items-center gap-1 font-body text-[11px] text-muted-text">
                <span className="material-symbols-outlined text-[13px]">
                  {o.payment_method === 'CASH_ON_DELIVERY' ? 'payments' : 'credit_card'}
                </span>
                {formatPaymentMethod(o.payment_method)}
              </span>
              {totalItemCount > 0 && (
                <span className="font-body text-[11px] text-muted-text">
                  · {totalItemCount} item{totalItemCount > 1 ? 's' : ''}
                </span>
              )}
            </div>

            <div className="text-right shrink-0">
              <div className="font-display text-[17px] leading-none font-bold text-brand-dark tabular-nums">
                {formatMoney(o.total_minor)}
              </div>
            </div>
          </div>

          {/* Action Buttons Footer */}
          <div className="pt-3 border-t border-brand-light/70 grid grid-cols-2 gap-2.5">
            {statusMeta.isActive ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/support')}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-[12px] font-semibold text-brand-dark transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">support_agent</span>
                  Help
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/orders/${o.id}/track`)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-orange hover:bg-orange-hover text-white font-label text-[12px] font-bold shadow-sm transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">location_searching</span>
                  Track Live
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => navigate(`/orders/${o.id}/track`)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-[12px] font-semibold text-brand-dark transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                  {statusMeta.isDelivered ? 'Details & Rate' : 'View Details'}
                </button>
                <button
                  type="button"
                  disabled={isReordering}
                  onClick={() => void handleReorder(o)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-orange hover:bg-orange-hover disabled:opacity-60 text-white font-label text-[12px] font-bold shadow-sm transition-colors"
                >
                  <span
                    className={`material-symbols-outlined text-[16px] ${isReordering ? 'animate-spin' : ''}`}
                  >
                    {isReordering ? 'progress_activity' : 'replay'}
                  </span>
                  {isReordering ? 'Adding…' : 'Reorder'}
                </button>
              </>
            )}
          </div>
        </div>
      </article>
    );
  };

  const filterTabs: { key: OrderFilterTab; label: string; count: number; showDot?: boolean }[] = [
    { key: 'ALL', label: 'All', count: counts.all },
    { key: 'ACTIVE', label: 'Active', count: counts.active, showDot: counts.active > 0 },
    { key: 'DELIVERED', label: 'Delivered', count: counts.delivered },
    ...(counts.cancelled > 0
      ? [{ key: 'CANCELLED' as OrderFilterTab, label: 'Cancelled', count: counts.cancelled }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-surface-subtle">
      {/* Top Sticky Header Band */}
      <div className="sticky top-0 md:top-16 z-30 bg-surface/95 backdrop-blur-md border-b border-brand-light pt-[max(0.875rem,env(safe-area-inset-top))] md:pt-5 pb-3.5">
        <div className="max-w-4xl mx-auto px-4 md:px-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-[24px] sm:text-[28px] leading-tight font-bold text-brand-dark tracking-tight">
                  My Orders
                </h1>
                {!loading && counts.active > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-tint border border-brand-orange/25 font-label text-[11px] font-bold text-brand-orange">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-orange animate-pulse" />
                    {counts.active} live
                  </span>
                )}
              </div>
              <p className="font-body text-[12px] sm:text-[13px] text-muted-text mt-0.5">
                {loading
                  ? 'Fetching your recent orders…'
                  : orders.length === 0
                    ? 'Track live deliveries and reorder past favourites'
                    : `${orders.length} order${orders.length === 1 ? '' : 's'} placed · ${counts.delivered} delivered`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadOrders(true)}
                disabled={refreshing || loading}
                aria-label="Refresh orders"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:border-brand-orange/40 hover:text-brand-orange transition-colors disabled:opacity-50"
              >
                <span
                  className={`material-symbols-outlined text-[19px] ${refreshing ? 'animate-spin' : ''}`}
                >
                  refresh
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/support')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:border-brand-orange/40 font-label text-[12px] font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[15px] text-brand-orange">support_agent</span>
                Help
              </button>
            </div>
          </div>

          {/* Search & Filter Tabs (shown when user has orders) */}
          {!loading && orders.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search restaurant, dish, or order #"
                  className="w-full pl-10 pr-9 py-2 rounded-xl bg-surface-subtle border border-brand-light text-[13px] text-brand-dark placeholder:text-muted-text focus:bg-brand-white focus:border-brand-orange focus:ring-0 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full inline-flex items-center justify-center text-muted-text hover:text-brand-dark hover:bg-brand-light/60"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                {filterTabs.map((tab) => {
                  const selected = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-[12px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                        selected
                          ? 'bg-brand-dark text-brand-white shadow-sm'
                          : 'bg-brand-white text-muted-text border border-brand-light hover:border-brand-dark/30 hover:text-brand-dark'
                      }`}
                    >
                      {tab.showDot && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            selected ? 'bg-brand-orange' : 'bg-brand-orange animate-pulse'
                          }`}
                        />
                      )}
                      <span>{tab.label}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                          selected ? 'bg-white/20 text-white' : 'bg-surface-subtle text-muted-text'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 pt-4 pb-10">
        {loading ? (
          <div className="flex flex-col gap-3.5">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm animate-pulse flex flex-col gap-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="w-12 h-12 rounded-xl bg-surface-subtle shrink-0" />
                    <div className="space-y-2 flex-1">
                      <div className="h-4 w-40 rounded bg-surface-subtle" />
                      <div className="h-3 w-28 rounded bg-surface-subtle" />
                    </div>
                  </div>
                  <div className="h-6 w-20 rounded-full bg-surface-subtle" />
                </div>
                <div className="h-14 rounded-xl bg-surface-subtle" />
                <div className="flex items-center justify-between">
                  <div className="h-4 w-32 rounded bg-surface-subtle" />
                  <div className="h-5 w-16 rounded bg-surface-subtle" />
                </div>
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-brand-light/70">
                  <div className="h-10 rounded-xl bg-surface-subtle" />
                  <div className="h-10 rounded-xl bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="bg-brand-white border border-red-200 rounded-2xl p-8 text-center shadow-sm flex flex-col items-center gap-3">
            <span className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">cloud_off</span>
            </span>
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">Couldn&apos;t load orders</h2>
              <p className="font-body text-body-sm text-muted-text mt-1">{errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadOrders(false)}
              className="mt-1 px-6 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-label-md font-bold shadow-sm transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-brand-white border border-brand-light rounded-2xl p-8 sm:p-12 text-center shadow-sm flex flex-col items-center gap-3.5 mt-2">
            <div className="w-16 h-16 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[34px]">receipt_long</span>
            </div>
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">No orders yet</h2>
              <p className="font-body text-body-md text-muted-text mt-1 max-w-xs mx-auto">
                Craving something delicious? Your live deliveries and past receipts will show up right here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="mt-1 inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-label-md font-bold shadow-sm transition-colors"
            >
              <span>Explore Restaurants</span>
              <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-brand-white border border-brand-light rounded-2xl p-8 text-center shadow-sm flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-surface-subtle text-muted-text inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">search_off</span>
            </div>
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">No matching orders</h2>
              <p className="font-body text-body-sm text-muted-text mt-1">
                Try adjusting your search or switching the order filter.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveTab('ALL');
              }}
              className="mt-1 px-5 py-2 rounded-full bg-surface-subtle border border-brand-light hover:border-brand-dark font-label text-label-md text-brand-dark transition-colors"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Active Orders Section */}
            {activeFiltered.length > 0 && (
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-label text-[11px] font-bold uppercase tracking-[0.12em] text-brand-dark inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-brand-orange animate-pulse" />
                    Active Orders ({activeFiltered.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activeFiltered.map(renderOrderCard)}
                </div>
              </section>
            )}

            {/* Past Orders Section */}
            {pastFiltered.length > 0 && (
              <section className="flex flex-col gap-3">
                {activeFiltered.length > 0 && (
                  <div className="flex items-center justify-between px-1">
                    <h2 className="font-label text-[11px] font-bold uppercase tracking-[0.12em] text-muted-text">
                      Past Orders ({pastFiltered.length})
                    </h2>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {pastFiltered.map(renderOrderCard)}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const OrderTrackingPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { replaceCart } = useCart();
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
    replaceCart(
      order.restaurant_id,
      order.restaurant_name || 'Restaurant',
      (order.items ?? []).map((item) => ({
        menu_item_id: item.menu_item_id,
        variant_id: null,
        addon_ids: [],
        quantity: item.quantity,
        instructions: item.instructions,
        name: item.item_name,
        unit_price_minor: item.unit_price_minor,
      }))
    );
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

          {/* Dynamic 6-digit Delivery OTP PIN */}
          {!isCancelled && !isDelivered && order.delivery_otp && (
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">pin</span>
                  </span>
                  <div>
                    <h2 className="font-headline text-sm font-bold text-brand-dark">Delivery Verification PIN</h2>
                    <p className="font-body text-[11px] text-muted-text">
                      Share this unique 6-digit PIN with your rider only when you receive your order.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(order.delivery_otp || '').catch(() => {})}
                  className="px-3 py-1.5 rounded-full bg-white border border-emerald-300 text-emerald-700 font-label text-xs font-semibold hover:bg-emerald-50 shrink-0"
                >
                  Copy
                </button>
              </div>
              <div className="flex items-center gap-2">
                {order.delivery_otp.split('').map((digit, i) => (
                  <span
                    key={i}
                    className="flex-1 h-12 rounded-xl bg-white border border-emerald-300 font-mono text-2xl font-extrabold text-brand-dark flex items-center justify-center shadow-sm"
                  >
                    {digit}
                  </span>
                ))}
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
