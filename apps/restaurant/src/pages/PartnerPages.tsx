import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FoodCategory, MenuItem, NotificationItem, Order, Restaurant, RestaurantSettlement, SupportTicket } from '@decuise/shared-types';
import { RealtimeClient } from '@decuise/api-client';
import { formatMoney, isValidEmail } from '@decuise/validation';
import { apiClient, ENV, firebaseService, getAuthToken } from '../lib/env';
import { useAuth } from '../context/AuthContext';

export const PartnerLoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) return setError('Valid email required');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface-subtle text-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-md">
      <main className="w-full max-w-md bg-surface border border-brand-light rounded-xl p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center gap-gutter-sm">
          <img src="/decuise-logo.png" alt="decuIse" className="w-10 h-10 rounded-full object-cover shrink-0" />
          <span className="font-headline text-headline-sm text-brand-dark">decuIse</span>
          <span className="px-2 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">Partner</span>
        </div>
        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-brand-dark">Partner Sign In</h1>
          <p className="font-body text-body-md text-muted-text mt-1">Manage live orders, menu availability, and settlements.</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-brand-dark mb-1.5">Restaurant Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
          </div>
          <div>
            <div className="flex justify-between mb-1.5">
              <label className="font-label text-label-md text-brand-dark">Restaurant Login Code</label>
            </div>
            <input type="password" placeholder="Enter your restaurant login code" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md font-mono" />
          </div>
          {error && <p className="font-body text-body-sm text-error">{error}</p>}
          <button type="submit" disabled={loading} className="w-full py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover disabled:opacity-50">
            {loading ? 'Signing in...' : 'Sign In with Login Code'}
          </button>
        </form>
      </main>
    </div>
  );
};

export const PartnerForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <div className="bg-surface-subtle min-h-screen flex items-center justify-center p-gutter-md">
      <main className="w-full max-w-md bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
        <h1 className="font-headline text-headline-md text-brand-dark">Reset Partner Password</h1>
        {sent ? (
          <p className="font-body text-body-md">Reset instructions sent to {email}.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (firebaseService.isConfigured) await firebaseService.sendPasswordReset(email);
              setSent(true);
            }}
            className="flex flex-col gap-4"
          >
            <input type="email" placeholder="Partner email" value={email} onChange={(e) => setEmail(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
            <button type="submit" className="py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Send Reset Link</button>
          </form>
        )}
      </main>
    </div>
  );
};

const OrderActionButtons: React.FC<{ order: Order; onUpdated: () => Promise<void> }> = ({ order, onUpdated }) => {
  const transition = async (status: string) => {
    await apiClient.post(`/api/v1/partner/orders/${order.id}/status`, { status });
    await onUpdated();
  };

  if (order.status === 'PENDING') {
    return (
      <div className="flex gap-2">
        <button type="button" onClick={() => void transition('CONFIRMED')} className="px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">Accept</button>
        <button type="button" onClick={() => void transition('CANCELLED')} className="px-3.5 py-1.5 rounded-full bg-error text-on-error font-label text-label-sm">Reject</button>
      </div>
    );
  }
  if (order.status === 'CONFIRMED') {
    return <button type="button" onClick={() => void transition('PREPARING')} className="px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">Start Preparing</button>;
  }
  if (order.status === 'PREPARING') {
    return <button type="button" onClick={() => void transition('READY_FOR_PICKUP')} className="px-3.5 py-1.5 rounded-full bg-brand-purple text-brand-white font-label text-label-sm">Ready for Pickup</button>;
  }
  return <span className="font-body text-body-sm text-muted-text">—</span>;
};

interface PartnerDashboardCharts {
  orders_by_status?: Array<{ status: string; count: number }>;
  orders_by_payment?: Array<{ method: string; count: number; total_minor: number }>;
  category_sales?: Array<{ category: string; items_sold: number; revenue_minor: number }>;
  top_recipes?: Array<{ recipe_name: string; qty_sold: number; revenue_minor: number }>;
  daily_orders?: Array<{ day: string; orders: number; sales_minor: number }>;
}

const PartnerDonutChart: React.FC<{
  segments: Array<{ label: string; value: number; color: string; display: string }>;
  centerLabel: string;
  centerValue: string;
}> = ({ segments, centerLabel, centerValue }) => {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle cx="70" cy="70" r={r} fill="none" stroke="#EBEBEB" strokeWidth="18" />
          {total > 0 &&
            segments.map((seg) => {
              const frac = Math.max(0, seg.value) / total;
              const dash = frac * c;
              const el = (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-label text-[10px] uppercase text-muted-text">{centerLabel}</span>
          <span className="font-headline text-title-md text-brand-dark tabular-nums">{centerValue}</span>
        </div>
      </div>
      <div className="flex-1 w-full flex flex-col gap-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((Math.max(0, seg.value) / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-2 text-body-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="text-brand-dark truncate">{seg.label}</span>
              </div>
              <span className="font-mono text-mono-sm font-semibold tabular-nums text-brand-dark shrink-0">
                {seg.display} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PartnerDashboardPage: React.FC = () => {
  const [data, setData] = useState<{ restaurant: Restaurant; stats: Record<string, number>; charts?: PartnerDashboardCharts } | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingKitchen, setTogglingKitchen] = useState(false);
  const [orderTab, setOrderTab] = useState<'ALL' | 'NEW' | 'PREPARING' | 'READY' | 'COMPLETED'>('ALL');
  const [orderSearch, setOrderSearch] = useState('');

  const load = async () => {
    try {
      const [dRes, oRes] = await Promise.all([
        apiClient.get<{ restaurant: Restaurant; stats: Record<string, number>; charts?: PartnerDashboardCharts }>('/api/v1/partner/dashboard'),
        apiClient.get<Order[]>('/api/v1/orders'),
      ]);
      setData(dRes.data ?? null);
      setOrders(oRes.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!data?.restaurant?.id) return;
    const rt = new RealtimeClient({
      wsBaseUrl: ENV.wsBaseUrl,
      channel: `restaurant:${data.restaurant.id}`,
      getToken: getAuthToken,
      onEvent: () => void load(),
      onPollFallback: load,
      pollIntervalMs: 8000,
    });
    rt.start();
    return () => rt.stop();
  }, [data?.restaurant?.id]);

  if (loading) return <div className="p-8 text-muted-text">Loading partner overview...</div>;
  if (!data) return <div className="p-8 text-muted-text">Unable to load restaurant dashboard.</div>;

  const isKitchenOnline = Boolean(data.restaurant.is_open);

  const handleToggleKitchenStatus = async () => {
    setTogglingKitchen(true);
    try {
      await apiClient.put('/api/v1/partner/profile', { is_open: !isKitchenOnline });
      await load();
    } finally {
      setTogglingKitchen(false);
    }
  };

  const statusRows = data.charts?.orders_by_status ?? [];
  const maxStatusCount = Math.max(1, ...statusRows.map((s) => Number(s.count)));

  const paymentRows = data.charts?.orders_by_payment ?? [];
  const paymentColors = ['#EB3E00', '#5E00EB', '#1F1E00'];
  const paymentSegments = paymentRows.map((p, idx) => ({
    label: String(p.method).replace(/_/g, ' '),
    value: Number(p.count),
    color: paymentColors[idx % paymentColors.length],
    display: `${p.count} (${formatMoney(Number(p.total_minor))})`,
  }));

  const recipeRows = data.charts?.top_recipes ?? [];
  const maxRecipeQty = Math.max(1, ...recipeRows.map((r) => Number(r.qty_sold)));

  const categoryRows = data.charts?.category_sales ?? [];
  const maxCatRev = Math.max(1, ...categoryRows.map((c) => Number(c.revenue_minor)));

  const dailyRows = data.charts?.daily_orders ?? [];
  const maxDailyOrders = Math.max(1, ...dailyRows.map((d) => Number(d.orders)));

  const newOrdersList = orders.filter((o) => o.status === 'PENDING' || o.status === 'CONFIRMED');
  const preparingList = orders.filter((o) => o.status === 'PREPARING');
  const readyList = orders.filter((o) => o.status === 'READY_FOR_PICKUP');
  const completedList = orders.filter((o) => o.status === 'DELIVERED' || o.status === 'CANCELLED');
  const activeTotal = Math.max(1, preparingList.length + readyList.length + newOrdersList.length);
  const onTrackPct =
    orders.length === 0
      ? 100
      : Math.min(100, Math.round(((readyList.length + completedList.filter((o) => o.status === 'DELIVERED').length) / Math.max(1, orders.length)) * 100) || Math.round((readyList.length / activeTotal) * 100));

  const tabFilteredOrders = orders.filter((o) => {
    if (orderTab === 'NEW' && o.status !== 'PENDING' && o.status !== 'CONFIRMED') return false;
    if (orderTab === 'PREPARING' && o.status !== 'PREPARING') return false;
    if (orderTab === 'READY' && o.status !== 'READY_FOR_PICKUP') return false;
    if (orderTab === 'COMPLETED' && o.status !== 'DELIVERED' && o.status !== 'CANCELLED') return false;
    if (orderSearch.trim()) {
      const q = orderSearch.trim().toLowerCase();
      return (
        o.order_number.toLowerCase().includes(q) ||
        (o.customer_name || '').toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const statusPillClass = (st: string) => {
    if (st === 'READY_FOR_PICKUP') return 'bg-success/15 text-success';
    if (st === 'PREPARING' || st === 'PENDING' || st === 'CONFIRMED') return 'bg-orange-tint text-brand-orange';
    if (st === 'DELIVERED') return 'bg-purple-tint text-on-purple-tint';
    if (st === 'CANCELLED') return 'bg-surface-subtle text-muted-text';
    return 'bg-orange-tint text-on-orange-tint';
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Kitchen Online / Offline Banner Card */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm transition-colors ${
          isKitchenOnline
            ? 'bg-gradient-to-r from-[#F2FAF4] via-brand-white to-[#FFF3EC] border-success/25'
            : 'bg-gradient-to-r from-[#FDF2F2] via-brand-white to-surface-subtle border-error/25'
        }`}
      >
        <div className="relative z-10 flex items-start sm:items-center gap-3.5">
          <span className="relative flex h-4 w-4 mt-1 sm:mt-0 shrink-0">
            {isKitchenOnline && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-50" />
            )}
            <span
              className={`relative inline-flex rounded-full h-4 w-4 border-2 border-white shadow-sm ${
                isKitchenOnline ? 'bg-success' : 'bg-error'
              }`}
            />
          </span>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-[19px] font-bold text-brand-dark tracking-tight">
                {data.restaurant.name}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold uppercase tracking-wide ${
                  isKitchenOnline
                    ? 'bg-success/15 text-success'
                    : 'bg-error/15 text-error'
                }`}
              >
                {isKitchenOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="font-body text-body-sm text-muted-text mt-0.5">
              {isKitchenOnline
                ? 'Your restaurant is live and accepting orders.'
                : 'Hidden from home feed. Shows as Offline when customers search.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={togglingKitchen}
          onClick={() => void handleToggleKitchenStatus()}
          className={`relative z-10 self-start sm:self-center inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full font-label text-label-md font-semibold shadow-sm transition-all shrink-0 disabled:opacity-60 ${
            isKitchenOnline
              ? 'bg-brand-orange hover:bg-orange-hover text-on-brand-orange'
              : 'bg-success hover:opacity-95 text-on-success'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {isKitchenOnline ? 'pause_circle' : 'play_circle'}
          </span>
          <span>
            {togglingKitchen
              ? 'Updating...'
              : isKitchenOnline
                ? 'Go Offline'
                : 'Go Online'}
          </span>
        </button>
      </div>

      {/* 4 Icon-in-Circle KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setOrderTab('NEW')}
          className="text-left bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm hover:border-brand-orange/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">shopping_bag</span>
          </span>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-muted-text">New Orders</div>
            <div className="font-display text-[26px] leading-tight font-bold text-brand-orange tabular-nums">
              {data.stats.new_orders ?? newOrdersList.length}
            </div>
            <div className="font-body text-[11px] text-muted-text">Requires action &rsaquo;</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setOrderTab('PREPARING')}
          className="text-left bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm hover:border-brand-orange/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">skillet</span>
          </span>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-muted-text">Preparing</div>
            <div className="font-display text-[26px] leading-tight font-bold text-brand-dark tabular-nums">
              {preparingList.length}
            </div>
            <div className="font-body text-[11px] text-muted-text">In kitchen &rsaquo;</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setOrderTab('READY')}
          className="text-left bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm hover:border-success/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-success/10 text-success inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">check_circle</span>
          </span>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-muted-text">Ready for Pickup</div>
            <div className="font-display text-[26px] leading-tight font-bold text-brand-dark tabular-nums">
              {readyList.length}
            </div>
            <div className="font-body text-[11px] text-muted-text">Waiting for rider &rsaquo;</div>
          </div>
        </button>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">currency_rupee</span>
          </span>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-muted-text">Total Revenue</div>
            <div className="font-display text-[24px] leading-tight font-bold text-brand-dark tabular-nums truncate">
              {formatMoney(data.stats.gross_sales_minor ?? 0)}
            </div>
            <div className="font-body text-[11px] text-success">
              {data.stats.completed_orders ?? 0} completed orders
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Live Orders Table + Kitchen Status Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_290px] gap-5 items-start">
        <div className="bg-brand-white border border-brand-light rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 md:p-5 border-b border-brand-light/70 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-orange-tint text-brand-orange inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">bolt</span>
                </span>
                <h2 className="font-headline text-headline-sm font-bold text-brand-dark">Live Orders</h2>
              </div>

              <div className="relative w-full sm:w-64">
                <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3 top-1/2 -translate-y-1/2">
                  search
                </span>
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search orders..."
                  className="w-full rounded-full bg-surface-subtle border border-brand-light pl-9 pr-3.5 py-1.5 text-body-sm focus:border-brand-orange focus:ring-0"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 overflow-x-auto no-scrollbar border-b border-brand-light/50 -mb-4 md:-mb-5">
              {(
                [
                  { key: 'ALL', label: `All (${orders.length})` },
                  { key: 'NEW', label: `New (${newOrdersList.length})` },
                  { key: 'PREPARING', label: `Preparing (${preparingList.length})` },
                  { key: 'READY', label: `Ready (${readyList.length})` },
                  { key: 'COMPLETED', label: `Completed (${completedList.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setOrderTab(tab.key)}
                  className={`pb-3 font-label text-label-sm whitespace-nowrap border-b-2 transition-colors ${
                    orderTab === tab.key
                      ? 'border-brand-orange text-brand-orange font-bold'
                      : 'border-transparent text-muted-text hover:text-brand-dark'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-brand-light/70">
            {tabFilteredOrders.length === 0 ? (
              <div className="p-10 text-center font-body text-body-sm text-muted-text">
                No orders in this tab yet.
              </div>
            ) : (
              tabFilteredOrders.slice(0, 12).map((o) => (
                <div
                  key={o.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/60 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="min-w-[110px]">
                      <div className="font-mono text-mono-sm font-bold text-brand-dark">{o.order_number}</div>
                      <div className="font-body text-[11px] text-muted-text">
                        {new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>

                    <span className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold whitespace-nowrap ${statusPillClass(o.status)}`}>
                      {o.status.replace(/_/g, ' ')}
                    </span>

                    <div className="min-w-0 hidden md:block">
                      <div className="font-label text-label-md text-brand-dark truncate">
                        {o.customer_name || 'Customer'}
                      </div>
                      <div className="font-mono text-[11px] text-muted-text tabular-nums">
                        {formatMoney(o.total_minor)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="md:hidden font-mono text-label-sm font-bold text-brand-dark tabular-nums">
                      {formatMoney(o.total_minor)}
                    </span>
                    <OrderActionButtons order={o} onUpdated={load} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Kitchen Status Donut Card */}
        <aside className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-5">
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
              <span className="font-mono font-bold tabular-nums">{preparingList.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-brand-dark">
                <span className="w-2.5 h-2.5 rounded-full bg-success" />
                Ready for Pickup
              </span>
              <span className="font-mono font-bold tabular-nums">{readyList.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-brand-dark">
                <span className="w-2.5 h-2.5 rounded-full bg-error" />
                New / Pending
              </span>
              <span className="font-mono font-bold tabular-nums">{newOrdersList.length}</span>
            </div>
          </div>

          <div className="rounded-xl bg-orange-tint border border-brand-orange/15 p-3.5 flex items-center gap-3">
            <span className="w-9 h-9 rounded-full bg-brand-white text-brand-orange inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">schedule</span>
            </span>
            <div>
              <div className="font-body text-[11px] text-muted-text">Avg. Preparation Time</div>
              <div className="font-display text-[18px] font-bold text-brand-orange tabular-nums">
                {data.restaurant.estimated_prep_minutes || 20} min
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Restaurant Analytics & Visual Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-brand-white border border-brand-light rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Orders by Status</h2>
            <p className="font-body text-body-sm text-muted-text">Breakdown of all orders for {data.restaurant.name}</p>
          </div>
          {statusRows.length === 0 ? (
            <p className="text-body-sm text-muted-text">No order data yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {statusRows.map((s) => {
                const count = Number(s.count);
                const pct = Math.round((count / maxStatusCount) * 100);
                const color = s.status === 'DELIVERED' ? '#2E7D32' : s.status === 'CANCELLED' ? '#D32F2F' : '#EB3E00';
                return (
                  <div key={s.status} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-label text-label-sm text-brand-dark">{String(s.status).replace(/_/g, ' ')}</span>
                      <span className="font-mono text-mono-sm font-bold tabular-nums">{count}</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(pct, 4)}%`, backgroundColor: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Payment Methods</h2>
            <p className="font-body text-body-sm text-muted-text">Online vs Cash on Delivery split</p>
          </div>
          {paymentSegments.length === 0 ? (
            <p className="text-body-sm text-muted-text">No payment data yet.</p>
          ) : (
            <PartnerDonutChart
              segments={paymentSegments}
              centerLabel="Orders"
              centerValue={String(data.stats.total_orders ?? 0)}
            />
          )}
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Top Selling Recipes</h2>
            <p className="font-body text-body-sm text-muted-text">Most ordered dishes &amp; revenue</p>
          </div>
          {recipeRows.length === 0 ? (
            <p className="text-body-sm text-muted-text">No recipe sales data yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {recipeRows.map((r) => {
                const qty = Number(r.qty_sold);
                const pct = Math.round((qty / maxRecipeQty) * 100);
                return (
                  <div key={r.recipe_name} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-semibold text-brand-dark">{r.recipe_name}</span>
                      <span className="font-mono text-mono-sm tabular-nums">
                        {qty} sold · {formatMoney(Number(r.revenue_minor))}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full rounded-full bg-brand-orange" style={{ width: `${Math.max(pct, 6)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Categories &amp; 14-Day Order Trend</h2>
            <p className="font-body text-body-sm text-muted-text">Category revenue and recent daily order volume</p>
          </div>
          {categoryRows.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {categoryRows.map((c) => {
                const rev = Number(c.revenue_minor);
                const pct = Math.round((rev / maxCatRev) * 100);
                return (
                  <div key={c.category} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-semibold text-brand-dark">{c.category}</span>
                      <span className="font-mono text-mono-sm tabular-nums">{c.items_sold} items · {formatMoney(rev)}</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full rounded-full bg-brand-purple" style={{ width: `${Math.max(pct, 6)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {dailyRows.length > 0 && (
            <div className="flex items-end gap-2 h-28 pt-3 border-t border-brand-light">
              {dailyRows.map((d) => {
                const count = Number(d.orders);
                const hPct = Math.max(12, Math.round((count / maxDailyOrders) * 100));
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full gap-1 min-w-0">
                    <span className="font-mono text-[10px] font-bold text-brand-dark tabular-nums">{count}</span>
                    <div className="w-full max-w-[32px] rounded-t-md bg-brand-orange" style={{ height: `${hPct}%` }} title={`${d.day}: ${count} orders`} />
                    <span className="font-mono text-[10px] text-muted-text truncate w-full text-center">{String(d.day).slice(5)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {categoryRows.length === 0 && dailyRows.length === 0 && (
            <p className="text-body-sm text-muted-text">No category or daily trend data yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export const PartnerOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState('ALL');
  const load = async () => {
    const res = await apiClient.get<Order[]>('/api/v1/orders');
    setOrders(res.data ?? []);
  };
  useEffect(() => { void load(); }, []);
  const filtered = filter === 'ALL' ? orders : orders.filter((o) => o.status === filter);

  return (
    <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-headline text-headline-sm text-brand-dark">All Restaurant Orders</h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md">
          <option value="ALL">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PREPARING">Preparing</option>
          <option value="READY_FOR_PICKUP">Ready for Pickup</option>
          <option value="DELIVERED">Delivered</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-3">Order #</th><th className="p-3">Customer</th><th className="p-3">Address</th><th className="p-3">Total</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
          </thead>
          <tbody>
            {filtered.map((o) => (
              <tr key={o.id} className="border-b border-brand-light">
                <td className="p-3 font-mono text-mono-sm font-bold">{o.order_number}</td>
                <td className="p-3">{o.customer_name}</td>
                <td className="p-3 text-body-sm text-muted-text">{o.delivery_address_snapshot}</td>
                <td className="p-3 tabular-nums">{formatMoney(o.total_minor)}</td>
                <td className="p-3"><span className="px-2.5 py-0.5 rounded-full bg-orange-tint text-on-orange-tint font-label text-label-sm">{o.status.replace(/_/g, ' ')}</span></td>
                <td className="p-3"><OrderActionButtons order={o} onUpdated={load} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const PLATFORM_CATEGORIES = [
  'Biryani',
  'Fast Food',
  'Tiffins',
  'Chinese',
  'Rolls',
  'Thalis',
  'Kebabs',
  'Snacks',
  'Desserts',
  'Ice Cream',
  'Beverages',
  'Bakery',
  'Healthy',
  'Bowls',
  'Multi Cuisine',
] as const;

export const PartnerMenuPage: React.FC = () => {
  const { user } = useAuth();
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCatName, setItemCatName] = useState<string>(PLATFORM_CATEGORIES[0]);
  const [itemDesc, setItemDesc] = useState('');
  const [isVeg, setIsVeg] = useState(true);

  const [selectedCatFilter, setSelectedCatFilter] = useState<string>('ALL');
  const [menuErr, setMenuErr] = useState('');
  const [catErr, setCatErr] = useState('');

  // Inline menu item edit
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemCatName, setEditItemCatName] = useState('');
  const [editItemName, setEditItemName] = useState('');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemDesc, setEditItemDesc] = useState('');
  const [editItemVeg, setEditItemVeg] = useState(true);

  const load = async () => {
    if (!user?.restaurant_id) return;
    const res = await apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(`/api/v1/restaurants/${user.restaurant_id}/menu`);
    const cats = res.data?.categories ?? [];
    setCategories(cats);
    setItems(res.data?.items ?? []);
  };
  useEffect(() => { void load(); }, [user?.restaurant_id]);

  // Combine standardized platform categories with any legacy custom categories already on this restaurant
  const allCategoryNames = Array.from(
    new Set([
      ...PLATFORM_CATEGORIES,
      ...categories.map((c) => c.name.trim()).filter(Boolean),
    ])
  );

  const findCategoryByName = (name: string) =>
    categories.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());

  const resolveCategoryId = async (name: string): Promise<string> => {
    const existing = findCategoryByName(name);
    if (existing) return existing.id;
    const created = await apiClient.post<FoodCategory>('/api/v1/partner/categories', { name: name.trim() });
    if (created.data?.id) return created.data.id;
    // Fallback re-fetch in case backend returned empty body
    if (user?.restaurant_id) {
      const res = await apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(`/api/v1/restaurants/${user.restaurant_id}/menu`);
      const match = (res.data?.categories ?? []).find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
      if (match) return match.id;
    }
    throw new Error(`Unable to assign category "${name}".`);
  };

  const deleteCategory = async (cat: FoodCategory) => {
    setCatErr('');
    try {
      await apiClient.delete(`/api/v1/partner/categories/${cat.id}`);
      if (selectedCatFilter === cat.id) setSelectedCatFilter('ALL');
      await load();
    } catch (err) {
      setCatErr(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMenuErr('');
    try {
      const resolvedCatId = await resolveCategoryId(itemCatName);
      await apiClient.post('/api/v1/partner/menu-items', {
        category_id: resolvedCatId,
        name: itemName,
        description: itemDesc,
        price_minor: Math.round(parseFloat(itemPrice) * 100),
        is_veg: isVeg,
        is_available: true,
      });
      setItemName('');
      setItemPrice('');
      setItemDesc('');
      await load();
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to add menu item.');
    }
  };

  const startItemEdit = (item: MenuItem) => {
    setMenuErr('');
    setEditingItemId(item.id);
    const existingCat = categories.find((c) => c.id === item.category_id);
    setEditItemCatName(existingCat?.name || PLATFORM_CATEGORIES[0]);
    setEditItemName(item.name);
    setEditItemPrice((item.price_minor / 100).toFixed(2));
    setEditItemDesc(item.description || '');
    setEditItemVeg(item.is_veg);
  };

  const saveItemEdit = async (item: MenuItem) => {
    setMenuErr('');
    const parsedPrice = parseFloat(editItemPrice);
    if (!editItemName.trim() || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setMenuErr('Enter a valid item name and non-negative price.');
      return;
    }
    try {
      const resolvedCatId = await resolveCategoryId(editItemCatName || PLATFORM_CATEGORIES[0]);
      await apiClient.put(`/api/v1/partner/menu-items/${item.id}`, {
        category_id: resolvedCatId,
        name: editItemName.trim(),
        description: editItemDesc.trim(),
        price_minor: Math.round(parsedPrice * 100),
        is_veg: editItemVeg,
        is_available: item.is_available,
        prep_time_minutes: item.prep_time_minutes,
      });
      setEditingItemId(null);
      await load();
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to update menu item.');
    }
  };

  const deleteItem = async (item: MenuItem) => {
    setMenuErr('');
    try {
      await apiClient.delete(`/api/v1/partner/menu-items/${item.id}`);
      await load();
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to delete menu item.');
    }
  };

  const toggleAvailability = async (item: MenuItem) => {
    await apiClient.put(`/api/v1/partner/menu-items/${item.id}`, {
      category_id: item.category_id,
      name: item.name,
      description: item.description,
      price_minor: item.price_minor,
      is_veg: item.is_veg,
      is_available: !item.is_available,
      prep_time_minutes: item.prep_time_minutes,
    });
    await load();
  };

  const filteredItems =
    selectedCatFilter === 'ALL'
      ? items
      : items.filter((it) => it.category_id === selectedCatFilter);

  const legacyCategories = categories.filter(
    (c) => !PLATFORM_CATEGORIES.some((p) => p.toLowerCase() === c.name.trim().toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-start">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Platform Food Categories</h2>
            <p className="font-body text-body-sm text-muted-text mt-1">
              Standardized decuise categories synced with the customer site. Select one directly when adding a menu item.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {PLATFORM_CATEGORIES.map((name) => {
              const matched = findCategoryByName(name);
              const count = matched ? items.filter((it) => it.category_id === matched.id).length : 0;
              const active = matched ? selectedCatFilter === matched.id : false;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setItemCatName(name);
                    if (matched) setSelectedCatFilter(matched.id);
                    else setSelectedCatFilter('ALL');
                  }}
                  className={`px-3 py-1.5 rounded-full border font-label text-label-sm transition-colors ${
                    active || itemCatName === name
                      ? 'bg-orange-tint border-brand-orange text-on-orange-tint'
                      : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-brand-dark'
                  }`}
                >
                  {name} ({count})
                </button>
              );
            })}
          </div>

          {catErr && <p className="font-body text-body-sm text-error">{catErr}</p>}

          {legacyCategories.length > 0 && (
            <div className="border-t border-brand-light pt-3 flex flex-col gap-2">
              <div className="font-label text-label-sm text-muted-text uppercase">Existing Custom Categories ({legacyCategories.length})</div>
              <div className="flex flex-col gap-2 max-h-40 overflow-y-auto pr-1">
                {legacyCategories.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-DEFAULT bg-surface-subtle border border-brand-light">
                    <span className="font-body text-body-md font-medium text-brand-dark">{c.name}</span>
                    <button
                      type="button"
                      onClick={() => void deleteCategory(c)}
                      className="px-2.5 py-1 rounded-full bg-error/10 border border-error/30 font-label text-label-sm text-error hover:bg-error hover:text-white transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <form onSubmit={addItem} className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm text-brand-dark">Add Menu Item</h2>
          <select value={itemCatName} onChange={(e) => setItemCatName(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md">
            {allCategoryNames.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Item Name" value={itemName} onChange={(e) => setItemName(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
            <input type="number" step="0.01" placeholder="Price (₹ INR)" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
          </div>
          <input placeholder="Description" value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
          <label className="flex items-center gap-2 font-body text-body-sm">
            <input type="checkbox" checked={isVeg} onChange={(e) => setIsVeg(e.target.checked)} />
            Vegetarian Item
          </label>
          <button type="submit" className="self-start px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Add Menu Item</button>
        </form>
      </div>

      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-headline text-headline-sm text-brand-dark">Menu Items</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCatFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-DEFAULT border font-label text-label-sm transition-colors ${
                selectedCatFilter === 'ALL'
                  ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                  : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-dark'
              }`}
            >
              All ({items.length})
            </button>
            {categories.map((c) => {
              const count = items.filter((it) => it.category_id === c.id).length;
              const active = selectedCatFilter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCatFilter(c.id)}
                  className={`px-3.5 py-1.5 rounded-DEFAULT border font-label text-label-sm transition-colors ${
                    active
                      ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                      : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-dark'
                  }`}
                >
                  {c.name} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {menuErr && <p className="font-body text-body-sm text-error mb-3">{menuErr}</p>}

        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-body-md">
            <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
              <tr><th className="p-3">Item</th><th className="p-3">Price</th><th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
            </thead>
            <tbody>
              {filteredItems.map((it) => (
                <React.Fragment key={it.id}>
                  <tr className="border-b border-brand-light">
                    <td className="p-3 font-semibold">{it.name}</td>
                    <td className="p-3 tabular-nums">{formatMoney(it.price_minor, 'INR')}</td>
                    <td className="p-3">{it.is_veg ? 'Veg' : 'Non-Veg'}</td>
                    <td className="p-3">{it.is_available ? 'Available' : 'Paused'}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => void toggleAvailability(it)} className="px-3.5 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark">
                          {it.is_available ? 'Pause' : 'Enable'}
                        </button>
                        <button type="button" onClick={() => startItemEdit(it)} className="px-3.5 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark">
                          Edit
                        </button>
                        <button type="button" onClick={() => void deleteItem(it)} className="px-3.5 py-1 rounded-full bg-error/10 border border-error/30 font-label text-label-sm text-error hover:bg-error hover:text-white transition-colors">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                  {editingItemId === it.id && (
                    <tr className="border-b border-brand-light bg-surface-subtle/60">
                      <td colSpan={5} className="p-3">
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
                          <select
                            value={editItemCatName}
                            onChange={(e) => setEditItemCatName(e.target.value)}
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          >
                            {allCategoryNames.map((name) => <option key={name} value={name}>{name}</option>)}
                          </select>
                          <input
                            value={editItemName}
                            onChange={(e) => setEditItemName(e.target.value)}
                            placeholder="Item Name"
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={editItemPrice}
                            onChange={(e) => setEditItemPrice(e.target.value)}
                            placeholder="Price (₹)"
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          />
                          <input
                            value={editItemDesc}
                            onChange={(e) => setEditItemDesc(e.target.value)}
                            placeholder="Description"
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-1.5 font-body text-body-sm">
                              <input type="checkbox" checked={editItemVeg} onChange={(e) => setEditItemVeg(e.target.checked)} />
                              Veg
                            </label>
                            <button
                              type="button"
                              onClick={() => void saveItemEdit(it)}
                              className="px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="px-3 py-1.5 rounded-full bg-surface border border-brand-light font-label text-label-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-muted-text">No menu items in this category.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const PartnerSettingsPage: React.FC = () => {
  const [isOpen, setIsOpen] = useState(true);
  const [isDelivery, setIsDelivery] = useState(true);
  const [prepMins, setPrepMins] = useState(20);
  const [desc, setDesc] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    apiClient.get<{ restaurant: Restaurant }>('/api/v1/partner/dashboard').then((res) => {
      const r = res.data?.restaurant;
      if (r) {
        setIsOpen(r.is_open);
        setIsDelivery(r.is_delivery_enabled);
        setPrepMins(r.estimated_prep_minutes);
        setDesc(r.description || '');
      }
    });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.put('/api/v1/partner/profile', {
      is_open: isOpen,
      is_delivery_enabled: isDelivery,
      estimated_prep_minutes: prepMins,
      description: desc,
    });
    setSaved('Restaurant profile and operating settings saved.');
  };

  return (
    <form onSubmit={save} className="max-w-xl bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
      <h2 className="font-headline text-headline-sm text-brand-dark">Restaurant Profile &amp; Availability</h2>
      <label className="flex items-center gap-2 font-body text-body-md">
        <input type="checkbox" checked={isOpen} onChange={(e) => setIsOpen(e.target.checked)} />
        Accepting Orders (Open)
      </label>
      <label className="flex items-center gap-2 font-body text-body-md">
        <input type="checkbox" checked={isDelivery} onChange={(e) => setIsDelivery(e.target.checked)} />
        Delivery Enabled
      </label>
      <div>
        <label className="block font-label text-label-md mb-1">Estimated Prep Time (min)</label>
        <input type="number" value={prepMins} onChange={(e) => setPrepMins(Number(e.target.value))} className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
      </div>
      <div>
        <label className="block font-label text-label-md mb-1">Description</label>
        <textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
      </div>
      {saved && <p className="font-label text-label-md text-success">{saved}</p>}
      <button type="submit" className="self-start px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Save Changes</button>
    </form>
  );
};

export const PartnerFinancePage: React.FC = () => {
  const [settlements, setSettlements] = useState<RestaurantSettlement[]>([]);
  useEffect(() => {
    apiClient.get<RestaurantSettlement[]>('/api/v1/partner/settlements').then((r) => setSettlements(r.data ?? []));
  }, []);

  return (
    <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
      <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Settlements &amp; Commission History</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-3">ID</th><th className="p-3">Gross Sales</th><th className="p-3">Commission</th><th className="p-3">Net Payout</th><th className="p-3">Status</th></tr>
          </thead>
          <tbody>
            {settlements.map((s) => (
              <tr key={s.id} className="border-b border-brand-light">
                <td className="p-3 font-mono text-mono-sm">{s.id}</td>
                <td className="p-3 tabular-nums">{formatMoney(s.gross_sales_minor)}</td>
                <td className="p-3 tabular-nums">{formatMoney(s.commission_minor)}</td>
                <td className="p-3 font-bold tabular-nums">{formatMoney(s.net_payout_minor)}</td>
                <td className="p-3">{s.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const PartnerNotificationsPage: React.FC = () => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  useEffect(() => {
    apiClient.get<NotificationItem[]>('/api/v1/notifications').then((r) => setItems(r.data ?? []));
  }, []);
  return (
    <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
      <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Partner Notifications</h2>
      {items.length === 0 ? <p className="text-muted-text">No notifications.</p> : items.map((n) => (
        <div key={n.id} className="py-3 border-b border-brand-light">
          <div className="font-label text-label-md">{n.title}</div>
          <div className="font-body text-body-sm text-muted-text">{n.body}</div>
        </div>
      ))}
    </div>
  );
};

export const PartnerSupportPage: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const load = () => apiClient.get<SupportTicket[]>('/api/v1/support/tickets').then((r) => setTickets(r.data ?? []));
  useEffect(() => { void load(); }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Partner Support Tickets</h2>
        {tickets.map((t) => (
          <div key={t.id} className="py-2 border-b border-brand-light">
            <div className="font-label text-label-md">{t.subject} ({t.status})</div>
            <div className="font-body text-body-sm text-muted-text">{t.message}</div>
          </div>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiClient.post('/api/v1/support/tickets', { subject, message });
          setSubject('');
          setMessage('');
          await load();
        }}
        className="bg-surface-subtle border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3"
      >
        <h2 className="font-headline text-headline-sm text-brand-dark">Contact Partner Support</h2>
        <input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
        <textarea rows={3} placeholder="Message" value={message} onChange={(e) => setMessage(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
        <button type="submit" className="self-start px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Send</button>
      </form>
    </div>
  );
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const PartnerOperatingHoursPage: React.FC = () => {
  const [hours, setHours] = useState(
    DAYS.map((_, idx) => ({ day_of_week: idx, open_time: '09:00', close_time: '22:00', is_closed: false }))
  );
  const [saved, setSaved] = useState('');

  useEffect(() => {
    apiClient.get<Array<{ day_of_week: number; open_time: string; close_time: string; is_closed: number | boolean }>>('/api/v1/partner/hours').then((res) => {
      if (res.data && res.data.length > 0) {
        setHours((prev) =>
          prev.map((d) => {
            const match = res.data?.find((x) => Number(x.day_of_week) === d.day_of_week);
            return match
              ? { day_of_week: d.day_of_week, open_time: match.open_time, close_time: match.close_time, is_closed: Boolean(match.is_closed) }
              : d;
          })
        );
      }
    }).catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved('');
    await apiClient.put('/api/v1/partner/hours', hours);
    setSaved('Operating hours saved.');
  };

  return (
    <form onSubmit={save} className="bg-surface border border-brand-light rounded-xl p-gutter-lg max-w-3xl flex flex-col gap-4">
      <h2 className="font-headline text-headline-sm text-brand-dark">Weekly Operating Hours</h2>
      <div className="flex flex-col gap-2">
        {hours.map((h, i) => (
          <div key={h.day_of_week} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center py-2 border-b border-brand-light">
            <span className="font-label text-label-md text-brand-dark">{DAYS[h.day_of_week]}</span>
            <input
              type="time"
              value={h.open_time}
              disabled={h.is_closed}
              onChange={(e) => setHours((p) => p.map((x, idx) => (idx === i ? { ...x, open_time: e.target.value } : x)))}
              className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-1.5 text-body-sm"
            />
            <input
              type="time"
              value={h.close_time}
              disabled={h.is_closed}
              onChange={(e) => setHours((p) => p.map((x, idx) => (idx === i ? { ...x, close_time: e.target.value } : x)))}
              className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-1.5 text-body-sm"
            />
            <label className="flex items-center gap-2 font-body text-body-sm">
              <input
                type="checkbox"
                checked={h.is_closed}
                onChange={(e) => setHours((p) => p.map((x, idx) => (idx === i ? { ...x, is_closed: e.target.checked } : x)))}
              />
              Closed
            </label>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">
          Save Operating Hours
        </button>
        {saved && <span className="font-label text-label-sm text-success">{saved}</span>}
      </div>
    </form>
  );
};

interface PartnerCommissionPayload {
  enabled: boolean;
  restaurant_name?: string;
  tiers?: Array<{ tier: string; label: string; range: string; rate_percent: number }>;
  recipes?: Array<{ id: string; recipe_name: string; price_minor: number; live_orders: number; tier: string; rate_percent: number }>;
  transactions?: Array<{
    id: string;
    order_number: string;
    payment_method: string;
    payment_status: string;
    rider_payment_confirmed: boolean;
    order_status: string;
    gross_sales_minor: number;
    commission_minor: number;
    restaurant_share_minor: number;
    created_at: string;
    items: Array<{
      recipe_name: string;
      quantity: number;
      line_total_minor: number;
      live_orders: number;
      tier: string;
      rate_percent: number;
      commission_minor: number;
      restaurant_share_minor: number;
    }>;
  }>;
  summary?: {
    overall: { orders: number; gross_sales_minor: number; commission_to_decuise_minor: number; net_to_restaurant_minor: number };
    online: { orders: number; confirmed_by_rider: number; gross_sales_minor: number; commission_to_decuise_minor: number; net_to_restaurant_minor: number };
    cod: { orders: number; confirmed_by_rider: number; gross_sales_minor: number; commission_to_decuise_minor: number; net_to_restaurant_minor: number };
  };
}

export const PartnerCommissionPage: React.FC = () => {
  const [data, setData] = useState<PartnerCommissionPayload | null>(null);

  const load = () =>
    apiClient.get<PartnerCommissionPayload>('/api/v1/partner/commission-summary').then((r) => setData(r.data ?? null));

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 10000);
    return () => clearInterval(t);
  }, []);

  if (!data) return <div className="p-8 text-muted-text">Loading live commission &amp; payouts...</div>;
  if (!data.enabled || !data.summary) {
    return (
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg max-w-2xl">
        <h2 className="font-headline text-headline-sm text-brand-dark">Recipe-Tier Commission Not Enabled</h2>
        <p className="font-body text-body-md text-muted-text mt-2">
          This live commission &amp; per-order payout breakdown is available only when your restaurant is selected by the decuIse Admin.
        </p>
      </div>
    );
  }

  const { overall, online, cod } = data.summary;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <span className="font-label text-label-sm uppercase text-muted-text">Overall ({overall.orders} Orders)</span>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">You Receive (Net)</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(overall.net_to_restaurant_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Commission to decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(overall.commission_to_decuise_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between pt-2 border-t border-brand-light text-body-sm">
            <span className="text-muted-text">Gross Order Sales</span>
            <span className="font-semibold text-brand-dark">{formatMoney(overall.gross_sales_minor)}</span>
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase text-muted-text">Online Payments ({online.orders})</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">
              Rider Confirmed: {online.confirmed_by_rider}/{online.orders}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">You Receive</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(online.net_to_restaurant_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">To decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(online.commission_to_decuise_minor)}</span>
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase text-muted-text">Cash on Delivery ({cod.orders})</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">
              Rider Confirmed: {cod.confirmed_by_rider}/{cod.orders}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">You Receive</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(cod.net_to_restaurant_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">To decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(cod.commission_to_decuise_minor)}</span>
          </div>
        </div>
      </div>

      {/* Live Per-Recipe Rates */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-headline text-headline-sm text-brand-dark">Live Recipe Commission Rates (Calculated Per Recipe)</h2>
          <button type="button" onClick={() => void load()} className="px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
            Refresh
          </button>
        </div>
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-3">Recipe</th><th className="p-3">Menu Price</th><th className="p-3">Live Orders</th><th className="p-3">Tier</th><th className="p-3">Commission Rate</th></tr>
          </thead>
          <tbody>
            {(data.recipes ?? []).map((r) => (
              <tr key={r.id} className="border-b border-brand-light">
                <td className="p-3 font-semibold">{r.recipe_name}</td>
                <td className="p-3 tabular-nums">{formatMoney(r.price_minor)}</td>
                <td className="p-3 tabular-nums font-bold">{r.live_orders}</td>
                <td className="p-3"><span className="px-2.5 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">{r.tier}</span></td>
                <td className="p-3 tabular-nums font-bold">{r.rate_percent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detailed Transaction-by-Transaction Breakdown */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Detailed Order Transactions</h2>
        <div className="flex flex-col gap-4">
          {(data.transactions ?? []).map((tx) => (
            <div key={tx.id} className="border border-brand-light rounded-lg p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-brand-light">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-mono-sm font-bold text-brand-dark">{tx.order_number}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">
                    {tx.payment_method === 'CASH_ON_DELIVERY' ? 'COD' : 'ONLINE'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${tx.rider_payment_confirmed ? 'bg-success/15 text-success' : 'bg-surface-subtle text-muted-text'}`}>
                    {tx.rider_payment_confirmed ? 'Rider Confirmed' : 'Pending Rider Confirm'}
                  </span>
                </div>
                <div className="flex items-center gap-4 tabular-nums text-body-sm">
                  <span>Gross: <strong>{formatMoney(tx.gross_sales_minor)}</strong></span>
                  <span className="text-brand-orange">To decuIse: <strong>{formatMoney(tx.commission_minor)}</strong></span>
                  <span className="text-success">You Get: <strong>{formatMoney(tx.restaurant_share_minor)}</strong></span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                {tx.items.map((it, idx) => (
                  <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-body-sm bg-surface-subtle/60 px-3 py-1.5 rounded-DEFAULT">
                    <span>
                      <strong>{it.recipe_name}</strong> × {it.quantity}{' '}
                      <span className="text-muted-text">({it.live_orders} live orders · {it.tier} {it.rate_percent}%)</span>
                    </span>
                    <span className="tabular-nums flex items-center gap-3">
                      <span>Item: {formatMoney(it.line_total_minor)}</span>
                      <span className="text-brand-orange">decuIse: {formatMoney(it.commission_minor)}</span>
                      <span className="text-success font-semibold">You: {formatMoney(it.restaurant_share_minor)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
