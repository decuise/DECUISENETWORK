import React, { useEffect, useRef, useState } from 'react';
import { Order, Restaurant } from '@decuise/shared-types';
import { RealtimeClient } from '@decuise/api-client';
import { formatMoney } from '@decuise/validation';
import { apiClient, ENV, getAuthToken } from '../lib/env';
import { useOrderAlertSound } from '../lib/useOrderAlertSound';

type LiveTab = 'ALL' | 'NEW' | 'PREPARING' | 'READY' | 'OUT';

function getStatusMeta(status: string): {
  label: string;
  pillClass: string;
  icon: string;
  subLabel: string;
} {
  switch (status) {
    case 'PENDING':
      return {
        label: 'New Order',
        pillClass: 'bg-brand-orange/15 text-brand-orange border border-brand-orange/25',
        icon: 'notifications_active',
        subLabel: 'Accept or reject',
      };
    case 'CONFIRMED':
      return {
        label: 'Confirmed',
        pillClass: 'bg-brand-yellow/60 text-brand-dark border border-brand-yellow',
        icon: 'thumb_up',
        subLabel: 'Ready to cook',
      };
    case 'PREPARING':
      return {
        label: 'Preparing',
        pillClass: 'bg-orange-tint text-brand-orange border border-brand-orange/20',
        icon: 'skillet',
        subLabel: 'In kitchen',
      };
    case 'READY_FOR_PICKUP':
      return {
        label: 'Ready for Pickup',
        pillClass: 'bg-success/15 text-success border border-success/25',
        icon: 'check_circle',
        subLabel: 'Waiting for rider',
      };
    case 'RIDER_ASSIGNED':
    case 'PICKED_UP':
    case 'OUT_FOR_DELIVERY':
      return {
        label: status.replace(/_/g, ' '),
        pillClass: 'bg-purple-tint text-on-purple-tint border border-brand-purple/20',
        icon: 'two_wheeler',
        subLabel: 'Out with rider',
      };
    case 'DELIVERED':
      return {
        label: 'Delivered',
        pillClass: 'bg-purple-tint text-on-purple-tint border border-brand-purple/20',
        icon: 'verified',
        subLabel: 'Completed',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        pillClass: 'bg-surface-subtle text-muted-text border border-brand-light',
        icon: 'cancel',
        subLabel: 'Order cancelled',
      };
    default:
      return {
        label: status.replace(/_/g, ' '),
        pillClass: 'bg-surface-subtle text-brand-dark border border-brand-light',
        icon: 'receipt_long',
        subLabel: '',
      };
  }
}

export const PartnerLiveOrdersPage: React.FC = () => {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingKitchen, setTogglingKitchen] = useState(false);
  const [tab, setTab] = useState<LiveTab>('ALL');
  const [search, setSearch] = useState('');
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [actionError, setActionError] = useState('');

  // Accept Order (prep time) modal state
  const [acceptModalOrder, setAcceptModalOrder] = useState<Order | null>(null);
  const [prepMinutes, setPrepMinutes] = useState<number>(25);

  // Reject Order (reason) modal state
  const [rejectModalOrder, setRejectModalOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [rejectError, setRejectError] = useState<string>('');

  const REJECT_PRESETS = [
    'Item out of stock',
    'Kitchen is too busy right now',
    'Closing soon',
    'Unable to fulfill special request',
  ];

  const orderDetailsCacheRef = useRef<Map<string, Order>>(new Map());

  const load = async () => {
    try {
      const [dRes, oRes] = await Promise.all([
        apiClient.get<{ restaurant: Restaurant; stats: Record<string, number> }>('/api/v1/partner/dashboard'),
        apiClient.get<Order[]>('/api/v1/orders'),
      ]);
      if (dRes.data) {
        setRestaurant(dRes.data.restaurant);
        setStats(dRes.data.stats ?? {});
      }
      const rawOrders = oRes.data ?? [];
      const cache = orderDetailsCacheRef.current;

      // Merge any already-cached details (items, address, phone, instructions)
      const mergedOrders = rawOrders.map((o) => {
        const cached = cache.get(o.id);
        if (cached && (!o.items || o.items.length === 0)) {
          return {
            ...cached,
            ...o,
            items: cached.items ?? o.items,
            delivery_address_snapshot: o.delivery_address_snapshot || cached.delivery_address_snapshot,
            customer_phone: o.customer_phone || cached.customer_phone,
            special_instructions: o.special_instructions || cached.special_instructions,
          };
        }
        return o;
      });
      setOrders(mergedOrders);

      // Fetch full details for active live orders missing items
      const toFetch = rawOrders.filter(
        (o) =>
          o.status !== 'DELIVERED' &&
          o.status !== 'CANCELLED' &&
          (!o.items || o.items.length === 0) &&
          !cache.has(o.id)
      );

      if (toFetch.length > 0) {
        const detailResults = await Promise.all(
          toFetch.map((o) =>
            apiClient
              .get<Order>(`/api/v1/orders/${o.id}`)
              .then((res) => res.data ?? null)
              .catch(() => null)
          )
        );
        let updated = false;
        for (const detail of detailResults) {
          if (detail?.id) {
            cache.set(detail.id, detail);
            updated = true;
          }
        }
        if (updated) {
          setOrders((prev) =>
            prev.map((o) => {
              const cached = cache.get(o.id);
              if (!cached) return o;
              return {
                ...cached,
                ...o,
                items: cached.items ?? o.items,
                delivery_address_snapshot: o.delivery_address_snapshot || cached.delivery_address_snapshot,
                customer_phone: o.customer_phone || cached.customer_phone,
                special_instructions: o.special_instructions || cached.special_instructions,
              };
            })
          );
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 6000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!restaurant?.id) return;
    const rt = new RealtimeClient({
      wsBaseUrl: ENV.wsBaseUrl,
      channel: `restaurant:${restaurant.id}`,
      getToken: getAuthToken,
      onEvent: () => void load(),
      onPollFallback: load,
      pollIntervalMs: 6000,
    });
    rt.start();
    return () => rt.stop();
  }, [restaurant?.id]);

  const toggleKitchen = async () => {
    if (!restaurant) return;
    setTogglingKitchen(true);
    setActionError('');
    try {
      await apiClient.put('/api/v1/partner/profile', { is_open: !restaurant.is_open });
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update kitchen status');
    } finally {
      setTogglingKitchen(false);
    }
  };

  const transitionOrder = async (orderId: string, nextStatus: string, note?: string) => {
    setBusyOrderId(orderId);
    setActionError('');
    try {
      await apiClient.post(`/api/v1/partner/orders/${orderId}/status`, {
        status: nextStatus,
        ...(note ? { note } : {}),
      });
      await load();
      if (selectedOrder?.id === orderId) {
        const res = await apiClient.get<Order>(`/api/v1/orders/${orderId}`).catch(() => null);
        if (res?.data) setSelectedOrder(res.data);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update order status';
      // Always refresh immediately so stale action buttons disappear if a rider already updated the order
      await load();
      if (msg.includes('Invalid order status transition')) {
        setActionError('This order was already updated by a rider. The list has been refreshed.');
      } else {
        setActionError(msg);
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const openAcceptModal = (order: Order) => {
    setPrepMinutes(restaurant?.estimated_prep_minutes || 25);
    setAcceptModalOrder(order);
  };

  const confirmAccept = async () => {
    if (!acceptModalOrder) return;
    const mins = Math.max(5, Math.min(180, Math.round(prepMinutes || 25)));
    const targetId = acceptModalOrder.id;
    setAcceptModalOrder(null);
    await transitionOrder(targetId, 'CONFIRMED', `PREP_TIME:${mins}`);
  };

  const openRejectModal = (order: Order) => {
    setRejectReason('');
    setRejectError('');
    setRejectModalOrder(order);
  };

  const confirmReject = async () => {
    if (!rejectModalOrder) return;
    const clean = rejectReason.trim();
    if (!clean) {
      setRejectError('Please select or enter a reason for rejecting this order.');
      return;
    }
    const targetId = rejectModalOrder.id;
    setRejectModalOrder(null);
    await transitionOrder(targetId, 'CANCELLED', clean);
  };

  const openDetails = async (order: Order) => {
    setSelectedOrder(order);
    setLoadingDetails(true);
    try {
      const res = await apiClient.get<Order>(`/api/v1/orders/${order.id}`);
      if (res.data) setSelectedOrder(res.data);
    } catch {
      // Keep summary order object if detail request fails
    } finally {
      setLoadingDetails(false);
    }
  };

  const hasPendingOrders = orders.some((o) => o.status === 'PENDING');
  const { blocked: soundBlocked, enableSound } = useOrderAlertSound(hasPendingOrders);

  if (loading) {
    return <div className="p-8 text-muted-text font-body text-body-md">Loading live orders...</div>;
  }

  const isOnline = Boolean(restaurant?.is_open);

  // Live Orders excludes past/closed orders (Delivered & Cancelled live in the Orders history page)
  const liveOrders = orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED');

  const newOrders = liveOrders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED');
  const preparingOrders = liveOrders.filter((o) => o.status === 'PREPARING');
  const readyOrders = liveOrders.filter((o) => o.status === 'READY_FOR_PICKUP');
  const outOrders = liveOrders.filter((o) =>
    ['RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status)
  );
  const delayedCount = liveOrders.filter((o) => o.status === 'PENDING').length;

  const filteredOrders = liveOrders.filter((o) => {
    if (tab === 'NEW' && o.status !== 'PENDING' && o.status !== 'CONFIRMED') return false;
    if (tab === 'PREPARING' && o.status !== 'PREPARING') return false;
    if (tab === 'READY' && o.status !== 'READY_FOR_PICKUP') return false;
    if (
      tab === 'OUT' &&
      !['RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(o.status)
    ) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.customer_name || '').toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const onTrackPct =
    liveOrders.length === 0
      ? 100
      : Math.min(100, Math.round(((readyOrders.length + outOrders.length) / liveOrders.length) * 100));

  const avgPrepMin = restaurant?.estimated_prep_minutes || 20;

  return (
    <div className="flex flex-col gap-5">
      {/* Kitchen Online / Offline Banner */}
      <section
        className={`relative overflow-hidden rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm transition-colors ${
          isOnline
            ? 'bg-gradient-to-r from-[#F2FAF4] via-brand-white to-[#FFF3EC] border-success/25'
            : 'bg-gradient-to-r from-[#FDF2F2] via-brand-white to-surface-subtle border-error/25'
        }`}
      >
        <div className="relative z-10 flex items-start sm:items-center gap-3.5">
          <span className="relative flex h-4 w-4 mt-1 sm:mt-0 shrink-0">
            {isOnline && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-50" />
            )}
            <span
              className={`relative inline-flex rounded-full h-4 w-4 border-2 border-white shadow-sm ${
                isOnline ? 'bg-success' : 'bg-error'
              }`}
            />
          </span>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-[19px] font-bold text-brand-dark tracking-tight">
                {restaurant?.name || 'Your Kitchen'}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold uppercase tracking-wide ${
                  isOnline ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
                }`}
              >
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="font-body text-body-sm text-muted-text mt-0.5">
              {isOnline
                ? 'Your restaurant is live and accepting orders.'
                : 'Your restaurant is offline and hidden from the home feed.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={togglingKitchen}
          onClick={() => void toggleKitchen()}
          className={`relative z-10 self-start sm:self-center inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full font-label text-label-md font-semibold shadow-sm transition-all shrink-0 disabled:opacity-60 ${
            isOnline
              ? 'bg-brand-orange hover:bg-orange-hover text-on-brand-orange'
              : 'bg-success hover:opacity-95 text-on-success'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {isOnline ? 'pause_circle' : 'play_circle'}
          </span>
          <span>{togglingKitchen ? 'Updating...' : isOnline ? 'Go Offline' : 'Go Online'}</span>
        </button>
      </section>

      {hasPendingOrders && soundBlocked && (
        <button
          type="button"
          onClick={enableSound}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-orange text-white font-label text-label-sm font-semibold shadow-sm animate-pulse"
        >
          <span className="material-symbols-outlined text-[18px]">volume_up</span>
          New order arrived — Tap to play alert sound
        </button>
      )}

      {actionError && (
        <div className="rounded-xl bg-error/10 border border-error/25 px-4 py-2.5 font-body text-body-sm text-error">
          {actionError}
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <section className="order-2 xl:order-none grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setTab('NEW')}
          className="text-left bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm hover:border-brand-orange/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">shopping_bag</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text">New Orders</div>
            <div className="font-display text-[26px] leading-tight font-bold text-brand-orange tabular-nums">
              {newOrders.length}
            </div>
            <div className="font-body text-[11px] text-muted-text">Requires action &rsaquo;</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('PREPARING')}
          className="text-left bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm hover:border-brand-orange/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">skillet</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text">Preparing</div>
            <div className="font-display text-[26px] leading-tight font-bold text-brand-dark tabular-nums">
              {preparingOrders.length}
            </div>
            <div className="font-body text-[11px] text-muted-text">In kitchen &rsaquo;</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('READY')}
          className="text-left bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm hover:border-success/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-success/10 text-success inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">check_circle</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text">Ready for Pickup</div>
            <div className="font-display text-[26px] leading-tight font-bold text-brand-dark tabular-nums">
              {readyOrders.length}
            </div>
            <div className="font-body text-[11px] text-muted-text">Waiting for rider &rsaquo;</div>
          </div>
        </button>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">currency_rupee</span>
          </span>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-muted-text">Today&apos;s Revenue</div>
            <div className="font-display text-[24px] leading-tight font-bold text-brand-dark tabular-nums truncate">
              {formatMoney(stats.gross_sales_minor ?? 0)}
            </div>
            <div className="font-body text-[11px] text-success">
              {stats.completed_orders ?? 0} completed orders
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Live Orders Table + Kitchen Status */}
      <div className="contents xl:grid xl:grid-cols-[1fr_290px] xl:gap-5 xl:items-start">
        <section className="order-1 xl:order-none bg-brand-white border border-brand-light rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 md:p-5 border-b border-brand-light/70 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-orange-tint text-brand-orange inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">bolt</span>
                </span>
                <h2 className="font-headline text-headline-sm font-bold text-brand-dark">Live Orders</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success/10 text-success font-label text-[10px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                  Live
                </span>
              </div>

              <div className="relative w-full sm:w-64">
                <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3 top-1/2 -translate-y-1/2">
                  search
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search orders..."
                  className="w-full rounded-full bg-surface-subtle border border-brand-light pl-9 pr-3.5 py-1.5 text-body-sm focus:border-brand-orange focus:ring-0"
                />
              </div>
            </div>

            <div className="flex items-center gap-5 overflow-x-auto no-scrollbar -mb-4 md:-mb-5">
              {(
                [
                  { key: 'ALL', label: `All (${liveOrders.length})` },
                  { key: 'NEW', label: `New (${newOrders.length})` },
                  { key: 'PREPARING', label: `Preparing (${preparingOrders.length})` },
                  { key: 'READY', label: `Ready (${readyOrders.length})` },
                  { key: 'OUT', label: `With Rider (${outOrders.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`pb-3 font-label text-label-sm whitespace-nowrap border-b-2 transition-colors ${
                    tab === t.key
                      ? 'border-brand-orange text-brand-orange font-bold'
                      : 'border-transparent text-muted-text hover:text-brand-dark'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-brand-light/70">
            {filteredOrders.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center gap-2">
                <span className="material-symbols-outlined text-[36px] text-muted-text/60">receipt_long</span>
                <p className="font-headline text-title-md text-brand-dark">No orders here right now</p>
                <p className="font-body text-body-sm text-muted-text">
                  New customer orders will appear here automatically in real time.
                </p>
              </div>
            ) : (
              filteredOrders.map((o) => {
                const meta = getStatusMeta(o.status);
                const isBusy = busyOrderId === o.id;
                const items = o.items ?? [];
                const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
                const visibleItems = items.slice(0, 3);
                const extraItems = Math.max(0, items.length - visibleItems.length);
                const paymentLabel = o.payment_method ? o.payment_method.replace(/_/g, ' ') : '';
                const discountMinor = Math.max(0, o.discount_minor || 0);
                const netOrderMinor = Math.max(0, o.subtotal_minor - discountMinor);

                return (
                  <div
                    key={o.id}
                    className={`p-4 md:p-5 flex flex-col gap-3 transition-colors ${
                      o.status === 'PENDING'
                        ? 'bg-orange-tint/40 hover:bg-orange-tint/60'
                        : 'hover:bg-surface-subtle/60'
                    }`}
                  >
                    {/* Header Row: Order # & Time on left, Status Pill on right */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-mono-sm font-bold text-brand-dark">
                          {o.order_number}
                        </div>
                        <div className="font-body text-[11px] text-muted-text mt-0.5">
                          {new Date(o.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {itemCount > 0 ? ` • ${itemCount} item${itemCount === 1 ? '' : 's'}` : ''}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-[11px] font-semibold whitespace-nowrap shrink-0 ${meta.pillClass}`}
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {meta.icon}
                        </span>
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    {/* Full-Width Order Info Card (Customer, Total, Items, Delivery Info) */}
                    <div className="w-full min-w-0 rounded-xl bg-brand-white/95 border border-brand-light/70 p-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-9 h-9 rounded-full bg-orange-tint border border-brand-light text-brand-orange inline-flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[18px]">person</span>
                          </span>
                          <div className="min-w-0">
                            <div className="font-label text-label-md text-brand-dark font-semibold truncate">
                              {o.customer_name || 'Customer Order'}
                            </div>
                            <div className="font-body text-[11px] text-muted-text truncate">
                              {paymentLabel ? `${paymentLabel}` : 'Order'}
                              {o.payment_status ? ` • ${o.payment_status}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-display text-[18px] leading-tight font-bold text-brand-dark tabular-nums">
                            {formatMoney(netOrderMinor)}
                          </div>
                          {discountMinor > 0 ? (
                            <div className="font-body text-[11px] text-success font-medium tabular-nums">
                              {formatMoney(o.subtotal_minor)} − {formatMoney(discountMinor)}
                            </div>
                          ) : (
                            <div className="font-body text-[11px] text-muted-text">
                              {itemCount > 0 ? `${itemCount} item${itemCount === 1 ? '' : 's'}` : 'Order Price'}
                            </div>
                          )}
                        </div>
                      </div>

                      {visibleItems.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-brand-light/70 flex flex-col gap-1.5">
                          <div className="font-label text-[10px] font-bold uppercase tracking-wide text-muted-text">
                            Order Items
                          </div>
                          {visibleItems.map((it) => (
                            <div
                              key={it.id}
                              className="flex items-center justify-between gap-3 text-body-sm"
                            >
                              <span className="text-brand-dark truncate flex items-center gap-2 min-w-0">
                                <span className="inline-flex items-center justify-center min-w-[26px] h-5 px-1.5 rounded-md bg-orange-tint text-brand-orange font-mono text-[11px] font-bold shrink-0">
                                  {it.quantity}&times;
                                </span>
                                <span className="truncate font-medium">{it.item_name}</span>
                              </span>
                              <span className="font-mono text-[12px] text-brand-dark font-semibold tabular-nums shrink-0">
                                {formatMoney(it.total_price_minor)}
                              </span>
                            </div>
                          ))}
                          {extraItems > 0 && (
                            <button
                              type="button"
                              onClick={() => void openDetails(o)}
                              className="text-left font-label text-[11px] font-semibold text-brand-orange hover:underline"
                            >
                              +{extraItems} more item{extraItems === 1 ? '' : 's'} — view all
                            </button>
                          )}
                          {discountMinor > 0 && (
                            <div className="flex items-center justify-between gap-3 pt-1.5 mt-0.5 border-t border-dashed border-brand-light text-[12px] text-success font-semibold">
                              <span className="truncate">
                                Offer Applied{o.coupon_code ? ` (${o.coupon_code})` : ''}
                              </span>
                              <span className="font-mono tabular-nums shrink-0">
                                −{formatMoney(discountMinor)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {o.pickup_otp &&
                        !['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(o.status) && (
                          <div className="mt-3 rounded-xl bg-orange-tint/45 border border-brand-orange/35 p-3 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-label text-[10px] font-bold uppercase tracking-wider text-brand-dark">
                                <span className="material-symbols-outlined text-[15px] text-brand-orange">pin</span>
                                Rider Pickup PIN (OTP)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  navigator.clipboard?.writeText(o.pickup_otp || '').catch(() => {})
                                }
                                className="font-label text-[11px] font-semibold text-brand-orange hover:underline"
                              >
                                Copy
                              </button>
                            </div>
                            <div className="grid grid-cols-6 gap-1.5">
                              {o.pickup_otp.split('').map((digit, i) => (
                                <span
                                  key={i}
                                  className="h-9 rounded-lg bg-white border border-brand-orange/40 font-mono text-base font-extrabold text-brand-dark flex items-center justify-center shadow-sm"
                                >
                                  {digit}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                      {(o.delivery_address_snapshot || o.customer_phone || o.special_instructions) && (
                        <div className="mt-3 pt-2.5 border-t border-brand-light/70 flex flex-col gap-1.5 text-[12px] text-muted-text">
                          {o.delivery_address_snapshot && (
                            <div className="flex items-start gap-1.5 min-w-0">
                              <span className="material-symbols-outlined text-[15px] text-brand-orange shrink-0 mt-0.5">
                                location_on
                              </span>
                              <span className="line-clamp-2 text-brand-dark/80">
                                {o.delivery_address_snapshot}
                              </span>
                            </div>
                          )}
                          {o.customer_phone && (
                            <div className="flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-[15px] text-muted-text shrink-0">
                                call
                              </span>
                              <span className="font-mono text-brand-dark/80">{o.customer_phone}</span>
                            </div>
                          )}
                          {o.special_instructions && (
                            <div className="flex items-start gap-1.5 text-brand-orange bg-orange-tint/60 rounded-lg px-2.5 py-1.5 mt-0.5">
                              <span className="material-symbols-outlined text-[15px] shrink-0 mt-0.5">
                                sticky_note_2
                              </span>
                              <span className="line-clamp-2">{o.special_instructions}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Row: balanced on mobile, cleanly right-aligned on laptop */}
                    <div className="flex items-center sm:justify-end gap-2 flex-wrap">
                      {o.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openAcceptModal(o)}
                            className="flex-1 sm:flex-none px-5 py-2.5 sm:py-2 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            {isBusy ? 'Updating...' : 'Accept Order'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openRejectModal(o)}
                            className="px-4 py-2.5 sm:py-2 rounded-full bg-error/10 hover:bg-error hover:text-white text-error font-label text-label-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </>
                      )}

                      {o.status === 'CONFIRMED' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void transitionOrder(o.id, 'PREPARING')}
                          className="flex-1 sm:flex-none px-5 py-2.5 sm:py-2 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap"
                        >
                          {isBusy ? 'Updating...' : 'Start Preparing'}
                        </button>
                      )}

                      {o.status === 'PREPARING' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void transitionOrder(o.id, 'READY_FOR_PICKUP')}
                          className="flex-1 sm:flex-none px-5 py-2.5 sm:py-2 rounded-full bg-success hover:opacity-95 text-on-success font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap"
                        >
                          {isBusy ? 'Updating...' : 'Mark Ready'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void openDetails(o)}
                        className="px-4 py-2.5 sm:py-2 rounded-full bg-orange-tint/80 hover:bg-orange-tint text-brand-dark font-label text-label-sm font-medium border border-brand-light transition-colors whitespace-nowrap"
                      >
                        View Details
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Kitchen Status Donut Card */}
        <aside className="order-3 xl:order-none bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-5">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-brand-orange text-[20px]">bar_chart</span>
            <h2 className="font-headline text-headline-sm font-bold text-brand-dark">Kitchen Status</h2>
          </div>

          <div className="flex justify-center">
            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle cx="60" cy="60" r="48" fill="none" stroke="#F4F2EE" strokeWidth="14" />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#D95326"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 48}`}
                  strokeDashoffset={`${2 * Math.PI * 48 * (1 - onTrackPct / 100)}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-[26px] leading-none font-bold text-brand-dark tabular-nums">
                  {onTrackPct}%
                </span>
                <span className="inline-flex items-center gap-1 font-label text-[11px] text-success mt-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-success" />
                  On Track
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 text-body-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-brand-dark">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-orange" />
                Preparing
              </span>
              <span className="font-mono font-bold tabular-nums">{preparingOrders.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-brand-dark">
                <span className="w-2.5 h-2.5 rounded-full bg-success" />
                Ready for Pickup
              </span>
              <span className="font-mono font-bold tabular-nums">{readyOrders.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-brand-dark">
                <span className="w-2.5 h-2.5 rounded-full bg-error" />
                Awaiting Accept
              </span>
              <span className="font-mono font-bold tabular-nums">{delayedCount}</span>
            </div>
          </div>

          <div className="rounded-xl bg-orange-tint border border-brand-orange/15 p-3.5 flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-brand-white text-brand-orange inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">schedule</span>
            </span>
            <div>
              <div className="font-body text-[11px] text-muted-text">Avg. Preparation Time</div>
              <div className="font-display text-[18px] font-bold text-brand-orange tabular-nums">
                {avgPrepMin} min
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-brand-dark/45 flex items-center justify-center p-4"
          onClick={() => setSelectedOrder(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-brand-white border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-mono-sm font-bold text-brand-orange">
                  {selectedOrder.order_number}
                </span>
                <h3 className="font-headline text-headline-sm text-brand-dark mt-0.5">
                  {selectedOrder.customer_name || 'Customer Order'}
                </h3>
                <p className="font-body text-body-sm text-muted-text">
                  {new Date(selectedOrder.created_at).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {selectedOrder.pickup_otp &&
              !['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(selectedOrder.status) && (
                <div className="rounded-xl bg-orange-tint/45 border border-brand-orange/35 p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-label text-[11px] font-bold uppercase tracking-wider text-brand-dark">
                      <span className="material-symbols-outlined text-[16px] text-brand-orange">pin</span>
                      Rider Pickup PIN (OTP)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigator.clipboard?.writeText(selectedOrder.pickup_otp || '').catch(() => {})
                      }
                      className="font-label text-xs font-semibold text-brand-orange hover:underline"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {selectedOrder.pickup_otp.split('').map((digit, i) => (
                      <span
                        key={i}
                        className="h-10 rounded-lg bg-white border border-brand-orange/40 font-mono text-lg font-extrabold text-brand-dark flex items-center justify-center shadow-sm"
                      >
                        {digit}
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-muted-text">
                    Share this unique 6-digit PIN with the assigned rider on pickup.
                  </p>
                </div>
              )}

            <div className="rounded-xl bg-surface-subtle border border-brand-light p-3.5 flex flex-col gap-1 text-body-sm">
              <div>
                <strong className="text-brand-dark">Delivery:</strong>{' '}
                <span className="text-muted-text">{selectedOrder.delivery_address_snapshot || '—'}</span>
              </div>
              <div>
                <strong className="text-brand-dark">Payment:</strong>{' '}
                <span className="text-muted-text">
                  {selectedOrder.payment_method.replace(/_/g, ' ')} ({selectedOrder.payment_status})
                </span>
              </div>
              {selectedOrder.customer_phone && (
                <div>
                  <strong className="text-brand-dark">Phone:</strong>{' '}
                  <span className="text-muted-text">{selectedOrder.customer_phone}</span>
                </div>
              )}
            </div>

            <div>
              <div className="font-label text-label-sm uppercase text-muted-text mb-2">Order Items</div>
              {loadingDetails && !selectedOrder.items ? (
                <p className="font-body text-body-sm text-muted-text">Loading items...</p>
              ) : (selectedOrder.items ?? []).length === 0 ? (
                <p className="font-body text-body-sm text-muted-text">No item breakdown available.</p>
              ) : (
                <div className="divide-y divide-brand-light/70">
                  {(selectedOrder.items ?? []).map((it) => (
                    <div key={it.id} className="py-2 flex items-center justify-between text-body-sm">
                      <span>
                        <strong className="text-brand-dark">{it.quantity}&times;</strong> {it.item_name}
                      </span>
                      <span className="font-mono tabular-nums">{formatMoney(it.total_price_minor)}</span>
                    </div>
                  ))}
                </div>
              )}
              {selectedOrder.discount_minor > 0 && (
                <>
                  <div className="flex items-center justify-between pt-3 mt-2 border-t border-brand-light text-body-sm text-muted-text">
                    <span>Item Subtotal</span>
                    <span className="font-mono tabular-nums">{formatMoney(selectedOrder.subtotal_minor)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-body-sm text-success font-semibold">
                    <span>Offer Discount{selectedOrder.coupon_code ? ` (${selectedOrder.coupon_code})` : ''}</span>
                    <span className="font-mono tabular-nums">−{formatMoney(selectedOrder.discount_minor)}</span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between pt-3 mt-2 border-t border-brand-light font-headline text-title-md text-brand-dark">
                <span>Order Price</span>
                <span className="tabular-nums">
                  {formatMoney(Math.max(0, selectedOrder.subtotal_minor - (selectedOrder.discount_minor || 0)))}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {selectedOrder.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    disabled={busyOrderId === selectedOrder.id}
                    onClick={() => openRejectModal(selectedOrder)}
                    className="px-4 py-2 rounded-full bg-error/10 text-error font-label text-label-sm font-semibold"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={busyOrderId === selectedOrder.id}
                    onClick={() => openAcceptModal(selectedOrder)}
                    className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm font-semibold"
                  >
                    Accept Order
                  </button>
                </>
              )}
              {selectedOrder.status === 'CONFIRMED' && (
                <button
                  type="button"
                  disabled={busyOrderId === selectedOrder.id}
                  onClick={() => void transitionOrder(selectedOrder.id, 'PREPARING')}
                  className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm font-semibold"
                >
                  Start Preparing
                </button>
              )}
              {selectedOrder.status === 'PREPARING' && (
                <button
                  type="button"
                  disabled={busyOrderId === selectedOrder.id}
                  onClick={() => void transitionOrder(selectedOrder.id, 'READY_FOR_PICKUP')}
                  className="px-5 py-2 rounded-full bg-success text-on-success font-label text-label-sm font-semibold"
                >
                  Mark Ready
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-full bg-surface-subtle text-brand-dark font-label text-label-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Accept Order — Preparation Time Modal */}
      {acceptModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-brand-white border border-brand-light rounded-2xl p-6 shadow-2xl flex flex-col gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-title-md text-brand-dark">Set Preparation Time</h2>
                <p className="font-body text-body-sm text-muted-text mt-0.5">
                  Order <span className="font-mono font-semibold text-brand-dark">{acceptModalOrder.order_number}</span> · Default:{' '}
                  <strong className="text-brand-dark">{restaurant?.estimated_prep_minutes || 25} mins</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAcceptModalOrder(null)}
                className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Time Stepper */}
            <div className="flex items-center justify-center gap-5 py-3 px-4 rounded-2xl bg-surface-subtle border border-brand-light">
              <button
                type="button"
                onClick={() => setPrepMinutes((p) => Math.max(1, p - 1))}
                className="w-11 h-11 rounded-full bg-brand-white border border-brand-light hover:border-brand-orange text-brand-dark font-bold text-xl inline-flex items-center justify-center transition-colors"
                aria-label="Decrease minutes"
              >
                −
              </button>
              <div className="text-center min-w-[96px]">
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={prepMinutes}
                  onChange={(e) => setPrepMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 0)))}
                  className="w-20 text-center font-display text-[34px] leading-none font-extrabold text-brand-orange bg-transparent border-0 p-0 focus:ring-0 tabular-nums"
                />
                <div className="font-label text-[11px] uppercase tracking-wider text-muted-text mt-1">
                  minutes
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrepMinutes((p) => Math.min(180, p + 1))}
                className="w-11 h-11 rounded-full bg-brand-white border border-brand-light hover:border-brand-orange text-brand-dark font-bold text-xl inline-flex items-center justify-center transition-colors"
                aria-label="Increase minutes"
              >
                +
              </button>
            </div>

            {/* Busy Kitchen Notice */}
            {prepMinutes > (restaurant?.estimated_prep_minutes || 25) && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-amber-800">
                <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0">schedule</span>
                <p className="font-body text-[12px] leading-snug">
                  This is longer than your default <strong>{restaurant?.estimated_prep_minutes || 25} min</strong> prep time. The customer will see a <strong>busy kitchen</strong> notice.
                </p>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setAcceptModalOrder(null)}
                className="flex-1 py-2.5 rounded-full bg-surface-subtle border border-brand-light text-brand-dark font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmAccept()}
                className="flex-1 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-label-md font-semibold shadow-sm"
              >
                Confirm &amp; Accept
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Order — Reason Modal */}
      {rejectModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-brand-white border border-brand-light rounded-2xl p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-headline text-title-md text-brand-dark">Reject Order</h2>
                <p className="font-body text-body-sm text-muted-text mt-0.5">
                  Tell the customer why order <span className="font-mono font-semibold text-brand-dark">{rejectModalOrder.order_number}</span> is being rejected.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Preset Reason Chips */}
            <div className="flex flex-wrap gap-2">
              {REJECT_PRESETS.map((reason) => {
                const active = rejectReason === reason;
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      setRejectReason(reason);
                      setRejectError('');
                    }}
                    className={`px-3 py-1.5 rounded-full font-label text-label-sm border transition-colors ${
                      active
                        ? 'bg-error text-white border-error'
                        : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-error/50'
                    }`}
                  >
                    {reason}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block font-label text-label-sm text-brand-dark mb-1.5">
                Reason <span className="text-error">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectError('');
                }}
                placeholder="Write a brief reason for rejecting this order..."
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:outline-none focus:border-error resize-none"
              />
              {rejectError && <p className="font-body text-[12px] text-error mt-1">{rejectError}</p>}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRejectModalOrder(null)}
                className="flex-1 py-2.5 rounded-full bg-surface-subtle border border-brand-light text-brand-dark font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmReject()}
                className="flex-1 py-2.5 rounded-full bg-error hover:brightness-95 text-white font-label text-label-md font-semibold shadow-sm"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
