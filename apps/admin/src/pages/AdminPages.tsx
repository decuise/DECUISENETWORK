import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AuditLog,
  Coupon,
  Order,
  PlatformSettings,
  Restaurant,
  RestaurantSettlement,
  RiderPayout,
  SupportTicket,
} from '@decuise/shared-types';
import { formatMoney, isValidEmail } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useAuth } from '../context/AuthContext';
import { HomeBannerCanvasEditor, HomeBannerConfig } from '../components/HomeBannerCanvasEditor';

export const AdminLoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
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
    <div className="bg-surface-subtle min-h-screen flex items-center justify-center p-gutter-md font-body">
      <main className="w-full max-w-md bg-surface border border-brand-light rounded-xl p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center gap-2">
          <img src="/decuise-logo.png" alt="decuIse" className="w-10 h-10 rounded-full object-cover shrink-0" />
          <span className="font-headline text-headline-sm text-brand-dark">decuIse</span>
          <span className="px-2 py-0.5 rounded-full bg-brand-dark text-brand-white font-label text-label-sm">Admin</span>
        </div>
        <div>
          <h1 className="font-headline text-headline-lg-mobile text-brand-dark">Admin Console Sign In</h1>
          <p className="font-body text-body-md text-muted-text mt-1">Authorized decuIse platform operators only.</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-gutter-md">
          <input type="email" placeholder="Admin Email" value={email} onChange={(e) => setEmail(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
          <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
          {error && <p className="font-body text-body-sm text-error">{error}</p>}
          <button type="submit" disabled={loading} className="py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </main>
    </div>
  );
};

interface DashboardPayload {
  total_customers: number;
  active_customers: number;
  total_restaurants: number;
  active_restaurants: number;
  total_riders: number;
  active_riders: number;
  total_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  gross_order_value_minor: number;
  platform_revenue_minor: number;
  restaurant_commissions_minor: number;
  restaurant_settlements_minor: number;
  rider_payouts_minor: number;
  pending_support_tickets: number;
  orders_by_status?: Array<{ status: string; count: number }>;
  orders_by_payment?: Array<{ method: string; count: number; total_minor: number }>;
  daily_orders?: Array<{ day: string; orders: number; gmv_minor: number }>;
  category_sales?: Array<{ category: string; items_sold: number; revenue_minor: number }>;
}

const DonutChart: React.FC<{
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

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardPayload | null>(null);
  useEffect(() => {
    apiClient.get<DashboardPayload>('/api/v1/admin/dashboard').then((r) => setStats(r.data ?? null));
  }, []);
  if (!stats) return <div className="p-8 text-muted-text">Loading platform metrics...</div>;

  const kpis = [
    { label: 'Total Customers', value: stats.total_customers, sub: `${stats.active_customers} active` },
    { label: 'Restaurants', value: stats.total_restaurants, sub: `${stats.active_restaurants} active` },
    { label: 'Riders', value: stats.total_riders, sub: `${stats.active_riders} active` },
    { label: 'Total Orders', value: stats.total_orders, sub: `${stats.completed_orders} delivered • ${stats.cancelled_orders} cancelled` },
    { label: 'Gross Order Value', value: formatMoney(stats.gross_order_value_minor), sub: 'Completed GMV' },
    { label: 'Net Platform Revenue', value: formatMoney(stats.platform_revenue_minor), sub: 'Commissions + fees' },
    { label: 'Restaurant Settlements', value: formatMoney(stats.restaurant_settlements_minor), sub: 'Partner payouts' },
    { label: 'Pending Support Tickets', value: stats.pending_support_tickets, sub: 'Open & in progress' },
  ];

  const ecosystemBars = [
    { label: 'Customers', total: stats.total_customers, active: stats.active_customers, color: '#5E00EB' },
    { label: 'Restaurants', total: stats.total_restaurants, active: stats.active_restaurants, color: '#EB3E00' },
    { label: 'Riders', total: stats.total_riders, active: stats.active_riders, color: '#2E7D32' },
    { label: 'Orders', total: stats.total_orders, active: stats.completed_orders, color: '#1F1E00' },
  ];
  const maxEco = Math.max(1, ...ecosystemBars.map((b) => b.total));

  const otherFeesMinor = Math.max(
    0,
    stats.gross_order_value_minor - stats.restaurant_settlements_minor - stats.platform_revenue_minor
  );
  const financeSegments = [
    {
      label: 'Restaurant Settlements',
      value: stats.restaurant_settlements_minor,
      color: '#2E7D32',
      display: formatMoney(stats.restaurant_settlements_minor),
    },
    {
      label: 'Net Platform Revenue',
      value: stats.platform_revenue_minor,
      color: '#EB3E00',
      display: formatMoney(stats.platform_revenue_minor),
    },
    {
      label: 'Delivery / Other Fees',
      value: otherFeesMinor,
      color: '#5E00EB',
      display: formatMoney(otherFeesMinor),
    },
  ];

  const statusRows = stats.orders_by_status ?? [];
  const maxStatusCount = Math.max(1, ...statusRows.map((s) => Number(s.count)));

  const paymentRows = stats.orders_by_payment ?? [];
  const paymentColors = ['#EB3E00', '#5E00EB', '#1F1E00'];
  const paymentSegments = paymentRows.map((p, idx) => ({
    label: String(p.method).replace(/_/g, ' '),
    value: Number(p.count),
    color: paymentColors[idx % paymentColors.length],
    display: `${p.count} (${formatMoney(Number(p.total_minor))})`,
  }));

  const categoryRows = stats.category_sales ?? [];
  const maxCatRev = Math.max(1, ...categoryRows.map((c) => Number(c.revenue_minor)));

  const dailyRows = stats.daily_orders ?? [];
  const maxDailyOrders = Math.max(1, ...dailyRows.map((d) => Number(d.orders)));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {kpis.map((k) => (
          <div key={k.label} className="bg-surface border border-brand-light rounded-xl p-gutter-md">
            <div className="font-label text-label-sm text-muted-text uppercase">{k.label}</div>
            <div className="font-display text-headline-lg text-brand-dark mt-1 tabular-nums">{k.value}</div>
            <div className="font-body text-body-sm text-muted-text mt-1">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* Visual Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Ecosystem Entities Bar Chart */}
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Platform Entities &amp; Activity</h2>
            <p className="font-body text-body-sm text-muted-text">Total vs Active/Delivered across all platform categories</p>
          </div>
          <div className="flex flex-col gap-3">
            {ecosystemBars.map((b) => {
              const totalPct = Math.round((b.total / maxEco) * 100);
              const activePct = b.total > 0 ? Math.round((b.active / b.total) * 100) : 0;
              return (
                <div key={b.label} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="font-semibold text-brand-dark">{b.label}</span>
                    <span className="font-mono text-mono-sm tabular-nums text-muted-text">
                      {b.active} / {b.total} ({activePct}%)
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-surface-subtle overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.max(totalPct, b.total > 0 ? 6 : 0)}%`, backgroundColor: b.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Financial Revenue Split Donut Chart */}
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Revenue &amp; Settlement Split</h2>
            <p className="font-body text-body-sm text-muted-text">Distribution of Completed Gross Merchandise Value</p>
          </div>
          <DonutChart
            segments={financeSegments}
            centerLabel="Total GMV"
            centerValue={formatMoney(stats.gross_order_value_minor)}
          />
        </div>

        {/* 3. Orders by Status */}
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Orders by Lifecycle Status</h2>
            <p className="font-body text-body-sm text-muted-text">Real-time breakdown of all platform orders</p>
          </div>
          {statusRows.length === 0 ? (
            <p className="text-body-sm text-muted-text">No order data yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {statusRows.map((s) => {
                const count = Number(s.count);
                const pct = Math.round((count / maxStatusCount) * 100);
                const color =
                  s.status === 'DELIVERED'
                    ? '#2E7D32'
                    : s.status === 'CANCELLED'
                    ? '#D32F2F'
                    : '#EB3E00';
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

        {/* 4. Payment Methods Breakdown */}
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Payment Methods Distribution</h2>
            <p className="font-body text-body-sm text-muted-text">Online vs Cash on Delivery volume</p>
          </div>
          {paymentSegments.length === 0 ? (
            <p className="text-body-sm text-muted-text">No payment data yet.</p>
          ) : (
            <DonutChart
              segments={paymentSegments}
              centerLabel="Orders"
              centerValue={String(stats.total_orders)}
            />
          )}
        </div>

        {/* 5. Top Food Categories */}
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Food Categories Performance</h2>
            <p className="font-body text-body-sm text-muted-text">Sales revenue and items sold by menu category</p>
          </div>
          {categoryRows.length === 0 ? (
            <p className="text-body-sm text-muted-text">No category sales data yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {categoryRows.map((c) => {
                const rev = Number(c.revenue_minor);
                const pct = Math.round((rev / maxCatRev) * 100);
                return (
                  <div key={c.category} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-semibold text-brand-dark">{c.category}</span>
                      <span className="font-mono text-mono-sm tabular-nums">
                        {c.items_sold} items · {formatMoney(rev)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full rounded-full bg-brand-purple" style={{ width: `${Math.max(pct, 6)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 6. 14-Day Daily Order Trend (SVG Column Chart) */}
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">14-Day Order Trend</h2>
            <p className="font-body text-body-sm text-muted-text">Daily order volume across the last 14 days</p>
          </div>
          {dailyRows.length === 0 ? (
            <p className="text-body-sm text-muted-text">No recent daily order data yet.</p>
          ) : (
            <div className="flex items-end gap-2 h-40 pt-4 border-b border-brand-light">
              {dailyRows.map((d) => {
                const count = Number(d.orders);
                const hPct = Math.max(10, Math.round((count / maxDailyOrders) * 100));
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full gap-1 min-w-0">
                    <span className="font-mono text-[11px] font-bold text-brand-dark tabular-nums">{count}</span>
                    <div
                      className="w-full max-w-[36px] rounded-t-md bg-brand-orange"
                      style={{ height: `${hPct}%` }}
                      title={`${d.day}: ${count} orders (${formatMoney(Number(d.gmv_minor))})`}
                    />
                    <span className="font-mono text-[10px] text-muted-text truncate w-full text-center">
                      {String(d.day).slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const AdminRestaurantsPage: React.FC = () => {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [restTab, setRestTab] = useState<'ACTIVE' | 'APPLICATIONS'>('ACTIVE');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'APPROVED' | 'NOT_APPROVED' | 'SUSPENDED'>('ALL');
  const [selectedRest, setSelectedRest] = useState<Restaurant | null>(null);
  const [name, setName] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [email, setEmail] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [agreementStatus, setAgreementStatus] = useState<'APPROVED' | 'NOT_APPROVED'>('APPROVED');
  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [tableMsg, setTableMsg] = useState('');
  const [tableErr, setTableErr] = useState('');
  const [revealedCodes, setRevealedCodes] = useState<Record<string, boolean>>({});
  const [resetTarget, setResetTarget] = useState<Restaurant | null>(null);
  const [resetCodeValue, setResetCodeValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Restaurant | null>(null);
  const [viewAgreementRest, setViewAgreementRest] = useState<Restaurant | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sendingAgreementId, setSendingAgreementId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const sendAgreement = async (r: Restaurant) => {
    setTableMsg('');
    setTableErr('');
    setSendingAgreementId(r.id);
    try {
      const res = await apiClient.post<{ email?: string; agreement_url?: string }>(
        `/api/v1/admin/restaurants/${r.id}/send-agreement`,
        {}
      );
      setSelectedRest(null);
      setTableMsg(
        `Agreement email sent to ${res.data?.email || r.partner_email || r.email} for "${r.name}".`
      );
    } catch (err) {
      setTableErr(err instanceof Error ? err.message : 'Unable to send agreement email.');
    } finally {
      setSendingAgreementId(null);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const r = await apiClient.get<Restaurant[]>('/api/v1/admin/restaurants');
      setRestaurants(r.data ?? []);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const generateSecureCode = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return `DEC-${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')}`;
  };

  const generateLoginCode = () => {
    setLoginCode(generateSecureCode());
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErrMsg('');
    setTableMsg('');
    setTableErr('');
    if (loginCode.trim().length < 4) {
      setErrMsg('Restaurant login code must be at least 4 characters.');
      return;
    }
    setCreating(true);
    try {
      await apiClient.post('/api/v1/admin/restaurants', {
        name: name.trim(),
        partner_full_name: partnerName.trim(),
        email: email.trim(),
        login_code: loginCode.trim(),
        commission_tier: 'ZERO_TIER',
        agreement_status: agreementStatus,
      });
      const createdName = name.trim();
      setName('');
      setPartnerName('');
      setEmail('');
      setLoginCode('');
      setShowAddForm(false);
      setTableMsg(
        agreementStatus === 'APPROVED'
          ? `Restaurant "${createdName}" created and activated.`
          : `Restaurant "${createdName}" saved as Not Approved.`
      );
      await load();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create restaurant.');
    } finally {
      setCreating(false);
    }
  };

  const toggleAgreement = async (r: Restaurant) => {
    setTableMsg('');
    setTableErr('');
    setBusyId(r.id);
    try {
      const nextAgreement = r.agreement_status === 'APPROVED' ? 'NOT_APPROVED' : 'APPROVED';
      await apiClient.put(`/api/v1/admin/restaurants/${r.id}`, { agreement_status: nextAgreement });
      setTableMsg(
        nextAgreement === 'APPROVED'
          ? `Approved & activated "${r.name}".`
          : `Revoked agreement for "${r.name}".`
      );
      await load();
    } catch (err) {
      setTableErr(err instanceof Error ? err.message : 'Unable to update agreement status.');
    } finally {
      setBusyId(null);
    }
  };

  const submitResetCode = async () => {
    if (!resetTarget) return;
    setTableMsg('');
    setTableErr('');
    if (resetCodeValue.trim().length < 4) {
      setTableErr('Login code must be at least 4 characters.');
      return;
    }
    const restId = resetTarget.id;
    const restName = resetTarget.name;
    setBusyId(restId);
    try {
      const res = await apiClient.post<{ restaurant_id: string; login_code: string }>(
        `/api/v1/admin/restaurants/${restId}/reset-code`,
        { login_code: resetCodeValue.trim() }
      );
      setResetTarget(null);
      setRevealedCodes((prev) => ({ ...prev, [restId]: true }));
      setTableMsg(`Login code for "${restName}" updated to ${res.data?.login_code || resetCodeValue.trim()}.`);
      await load();
    } catch (err) {
      setTableErr(err instanceof Error ? err.message : 'Unable to reset login code.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRestaurant = async () => {
    if (!deleteTarget) return;
    const r = deleteTarget;
    setTableMsg('');
    setTableErr('');
    setBusyId(r.id);
    try {
      await apiClient.delete(`/api/v1/admin/restaurants/${r.id}`);
      setDeleteTarget(null);
      if (selectedRest?.id === r.id) setSelectedRest(null);
      setTableMsg(`Permanently removed "${r.name}".`);
      await load();
    } catch (err) {
      setTableErr(err instanceof Error ? err.message : 'Unable to delete restaurant.');
    } finally {
      setBusyId(null);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const activeCount = restaurants.filter((r) => String(r.status).toUpperCase() === 'ACTIVE').length;
  const approvedCount = restaurants.filter((r) => r.agreement_status === 'APPROVED').length;
  const pendingOrRevokedCount = restaurants.length - approvedCount;
  const suspendedCount = restaurants.filter((r) => String(r.status).toUpperCase() === 'SUSPENDED').length;

  const applicationRestaurants = restaurants.filter((r) => {
    const status = String(r.status || '').toUpperCase();
    return status === 'PENDING' || r.agreement_status !== 'APPROVED';
  });
  const confirmedRestaurants = restaurants.filter((r) => {
    const status = String(r.status || '').toUpperCase();
    return status !== 'PENDING' && r.agreement_status === 'APPROVED';
  });
  const tabSource = restTab === 'APPLICATIONS' ? applicationRestaurants : confirmedRestaurants;

  const q = query.trim().toLowerCase();
  const filtered = tabSource.filter((r) => {
    const status = String(r.status || '').toUpperCase();
    const isApproved = r.agreement_status === 'APPROVED';
    if (restTab === 'ACTIVE') {
      if (filter === 'ACTIVE' && status !== 'ACTIVE') return false;
      if (filter === 'APPROVED' && !isApproved) return false;
      if (filter === 'NOT_APPROVED' && isApproved) return false;
      if (filter === 'SUSPENDED' && status !== 'SUSPENDED') return false;
    }
    if (!q) return true;
    return (
      String(r.name || '').toLowerCase().includes(q) ||
      String(r.partner_name || '').toLowerCase().includes(q) ||
      String(r.partner_email || r.email || '').toLowerCase().includes(q) ||
      String(r.city || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Top Switch Tabs: Active vs Applications */}
      <div className="inline-flex items-center gap-1.5 bg-surface border border-brand-light rounded-2xl p-1.5 w-fit shadow-sm">
        <button
          type="button"
          onClick={() => {
            setRestTab('ACTIVE');
            setFilter('ALL');
          }}
          className={`px-4 py-2 rounded-xl font-label text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            restTab === 'ACTIVE'
              ? 'bg-brand-orange text-on-brand-orange shadow-sm'
              : 'text-brand-dark hover:bg-surface-subtle'
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">storefront</span>
          <span>Active ({confirmedRestaurants.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setRestTab('APPLICATIONS');
            setFilter('ALL');
          }}
          className={`px-4 py-2 rounded-xl font-label text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            restTab === 'APPLICATIONS'
              ? 'bg-brand-orange text-on-brand-orange shadow-sm'
              : 'text-brand-dark hover:bg-surface-subtle'
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">assignment_add</span>
          <span>Applications ({applicationRestaurants.length})</span>
        </button>
      </div>

      {/* Alerts */}
      {tableMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{tableMsg}</span>
          <button type="button" onClick={() => setTableMsg('')} className="text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}
      {tableErr && (
        <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{tableErr}</span>
          <button type="button" onClick={() => setTableErr('')} className="text-red-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Total Restaurants</span>
            <span className="material-symbols-outlined text-[18px] text-brand-orange">storefront</span>
          </div>
          <div className="font-headline text-2xl font-bold text-brand-dark tabular-nums mt-1.5">
            {restaurants.length}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Registered partners</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Active</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <div className="font-headline text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {activeCount}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Live on marketplace</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Approved Agreements</span>
            <span className="material-symbols-outlined text-[18px] text-emerald-600">verified</span>
          </div>
          <div className="font-headline text-2xl font-bold text-brand-dark tabular-nums mt-1.5">
            {approvedCount}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Signed &amp; verified</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Pending / Revoked</span>
            <span className="material-symbols-outlined text-[18px] text-amber-600">pending_actions</span>
          </div>
          <div className="font-headline text-2xl font-bold text-amber-700 tabular-nums mt-1.5">
            {pendingOrRevokedCount}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Awaiting approval</div>
        </div>
      </div>

      {/* Collapsible Add Restaurant Form */}
      {showAddForm && (
        <form
          onSubmit={create}
          className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="md:col-span-2 flex items-center justify-between gap-2 pb-2 border-b border-brand-light">
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">
                Add Restaurant &amp; Provision Partner
              </h2>
              <p className="text-xs text-muted-text mt-0.5">
                Create a restaurant profile and generate login credentials for the partner portal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="w-8 h-8 rounded-full bg-surface-subtle border border-brand-light inline-flex items-center justify-center text-brand-dark hover:border-brand-orange"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <div>
            <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
              Restaurant Name *
            </label>
            <input
              placeholder="e.g. Royal Biryani House"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
            />
          </div>

          <div>
            <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
              Partner Full Name *
            </label>
            <input
              placeholder="Owner or manager name"
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              required
              className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
            />
          </div>

          <div>
            <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
              Partner Email *
            </label>
            <input
              type="email"
              placeholder="partner@restaurant.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
            />
          </div>

          <div>
            <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
              Partner Login Code *
            </label>
            <div className="flex gap-2">
              <input
                placeholder="DEC-XXXXXXXX"
                value={loginCode}
                onChange={(e) => setLoginCode(e.target.value)}
                required
                className="flex-1 rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:border-brand-orange"
              />
              <button
                type="button"
                onClick={generateLoginCode}
                className="px-4 py-2 rounded-xl bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark hover:border-brand-orange"
              >
                Generate
              </button>
            </div>
          </div>

          <div>
            <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
              Agreement Status
            </label>
            <select
              value={agreementStatus}
              onChange={(e) => setAgreementStatus(e.target.value as 'APPROVED' | 'NOT_APPROVED')}
              className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
            >
              <option value="APPROVED">Approved (Activate Account)</option>
              <option value="NOT_APPROVED">Not Approved (Do Not Activate)</option>
            </select>
          </div>

          <div className="md:col-span-2 flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={creating}
              className="px-6 py-2.5 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60"
            >
              {creating ? 'Creating...' : 'Create Restaurant & Partner'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2.5 rounded-full bg-surface border border-brand-light font-label text-xs font-semibold text-brand-dark"
            >
              Cancel
            </button>
            {msg && <span className="font-label text-xs text-emerald-700 font-semibold">{msg}</span>}
            {errMsg && <span className="font-label text-xs text-red-700 font-semibold">{errMsg}</span>}
          </div>
        </form>
      )}

      {/* Main Directory Table */}
      <section className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">
              {restTab === 'APPLICATIONS'
                ? `Restaurant Applications (${filtered.length})`
                : `Active Restaurants (${filtered.length})`}
            </h2>
            <p className="text-xs text-muted-text mt-0.5">
              {restTab === 'APPLICATIONS'
                ? 'Review new restaurant partner applications and approve to activate them.'
                : 'Manage confirmed partner accounts, agreements, and live store status.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, partner or email..."
              className="rounded-full bg-surface-subtle border border-brand-light px-3.5 py-1.5 text-xs text-brand-dark w-56 focus:outline-none focus:border-brand-orange"
            />
            <button
              type="button"
              onClick={() => void load()}
              className="px-3.5 py-1.5 rounded-full border border-brand-light text-xs font-label font-semibold text-brand-dark hover:bg-surface-subtle"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setMsg('');
                setErrMsg('');
                if (!loginCode) setLoginCode(generateSecureCode());
              }}
              className="px-4 py-1.5 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-sm hover:opacity-95 inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">add_business</span>
              <span>Add Restaurant</span>
            </button>
          </div>
        </div>

        {/* Filter Pills (Active tab only) */}
        {restTab === 'ACTIVE' && (
          <div className="flex flex-wrap gap-2 mb-4">
            {([
              { k: 'ALL', label: `All (${confirmedRestaurants.length})` },
              { k: 'ACTIVE', label: `Active (${activeCount})` },
              { k: 'APPROVED', label: `Approved (${approvedCount})` },
              { k: 'SUSPENDED', label: `Suspended (${suspendedCount})` },
            ] as const).map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setFilter(t.k)}
                className={`px-3.5 py-1.5 rounded-full font-label text-xs border transition-colors ${
                  filter === t.k
                    ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                    : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-orange/60'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-sm">
            <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
              <tr>
                <th className="py-3 px-3">Restaurant &amp; Partner</th>
                <th className="py-3 px-3">Credentials</th>
                <th className="py-3 px-3">Agreement</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-light/70">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-muted-text">
                    Loading restaurants...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-muted-text">
                    No restaurants match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const isRevealed = Boolean(revealedCodes[r.id]);
                  const code = r.allotted_login_code || null;
                  const partnerEmail = r.partner_email || r.email;
                  const initials =
                    String(r.name || 'R')
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || '')
                      .join('') || 'R';
                  const isApproved = r.agreement_status === 'APPROVED';
                  const status = String(r.status || 'ACTIVE').toUpperCase();

                  return (
                    <tr key={r.id} className="hover:bg-surface-subtle/60 transition-colors">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-xl bg-brand-orange/10 text-brand-orange font-label text-xs font-bold inline-flex items-center justify-center shrink-0">
                            {initials}
                          </span>
                          <div>
                            <div className="font-label text-sm font-bold text-brand-dark">{r.name}</div>
                            <div className="text-[11px] text-muted-text">
                              Partner: {r.partner_name || '—'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-col gap-1">
                          <div className="inline-flex items-center gap-1.5 text-xs">
                            <span className="text-brand-dark font-medium">{partnerEmail}</span>
                            <button
                              type="button"
                              onClick={() => void copyText(`email:${r.id}`, partnerEmail)}
                              className="text-muted-text hover:text-brand-orange inline-flex items-center"
                              title="Copy email"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                {copiedKey === `email:${r.id}` ? 'check' : 'content_copy'}
                              </span>
                            </button>
                          </div>
                          {code && (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-[10px] font-label text-muted-text uppercase">Code:</span>
                              <code className="px-2 py-0.5 rounded-md bg-surface-subtle border border-brand-light font-mono text-[11px] font-bold text-brand-dark">
                                {isRevealed ? code : '••••••••'}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedCodes((prev) => ({ ...prev, [r.id]: !prev[r.id] }))
                                }
                                className="font-label text-[10px] font-semibold text-brand-orange hover:underline"
                              >
                                {isRevealed ? 'Hide' : 'Show'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyText(`code:${r.id}`, code)}
                                className="text-muted-text hover:text-brand-orange inline-flex items-center"
                                title="Copy login code"
                              >
                                <span className="material-symbols-outlined text-[13px]">
                                  {copiedKey === `code:${r.id}` ? 'check' : 'content_copy'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-bold uppercase ${
                            isApproved
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {isApproved ? 'Approved' : 'Not Approved'}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-bold uppercase ${
                            status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {status}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedRest(r)}
                            className="px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] font-semibold text-brand-dark hover:border-brand-orange"
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => void toggleAgreement(r)}
                            className={`px-3 py-1 rounded-full border font-label text-[11px] font-bold transition-colors disabled:opacity-50 ${
                              isApproved
                                ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-600 hover:text-white'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-600 hover:text-white'
                            }`}
                          >
                            {isApproved ? 'Revoke' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            className="px-3 py-1 rounded-full bg-red-600/10 text-red-700 border border-red-200 font-label text-[11px] font-bold hover:bg-red-600 hover:text-white transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Restaurant Details Modal */}
      {selectedRest && (() => {
        const sr = selectedRest;
        const isApproved = sr.agreement_status === 'APPROVED';
        const isActive = String(sr.status || '').toUpperCase() === 'ACTIVE';
        const partnerEmail = sr.partner_email || sr.email;
        const code = sr.allotted_login_code || null;
        const initials =
          String(sr.name || 'R')
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() || '')
            .join('') || 'R';
        const fullAddr = [sr.address_line1, sr.city].filter(Boolean).join(', ');
        const hasCoords =
          typeof sr.latitude === 'number' &&
          typeof sr.longitude === 'number' &&
          (sr.latitude !== 0 || sr.longitude !== 0);
        const mapsUrl = hasCoords
          ? `https://www.google.com/maps?q=${sr.latitude},${sr.longitude}`
          : '';

        return (
          <div
            className="fixed inset-0 z-[1000] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setSelectedRest(null)}
          >
            <div
              className="bg-surface w-full max-w-xl max-h-[90vh] rounded-3xl border border-brand-light shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-6 py-5 border-b border-brand-light bg-surface flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-brand-orange text-white font-headline text-lg font-bold inline-flex items-center justify-center shrink-0 shadow-sm">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-headline text-lg font-bold text-brand-dark truncate">
                        {sr.name}
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-label text-[10px] font-bold uppercase ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {sr.status}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(`id:${sr.id}`, sr.id)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-muted-text hover:text-brand-dark transition-colors"
                      title="Copy Restaurant ID"
                    >
                      <span className="truncate">{sr.id}</span>
                      <span className="material-symbols-outlined text-[13px]">
                        {copiedKey === `id:${sr.id}` ? 'check' : 'content_copy'}
                      </span>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRest(null)}
                  className="w-8 h-8 rounded-full bg-surface-subtle border border-brand-light inline-flex items-center justify-center text-brand-dark hover:border-brand-orange shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="p-6 overflow-y-auto flex flex-col gap-5 text-xs">
                {/* Agreement Verification Bar */}
                {isApproved ? (
                  <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[19px]">verified</span>
                      </span>
                      <div className="min-w-0">
                        <div className="font-headline text-xs font-bold text-emerald-900">
                          Partner Agreement Accepted
                        </div>
                        <p className="text-[11px] text-emerald-700 mt-0.5 leading-snug">
                          Reviewed, details confirmed, and digitally accepted by the restaurant partner.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewAgreementRest(sr)}
                      className="px-3.5 py-1.5 rounded-full bg-white border border-emerald-300 text-emerald-800 font-label text-[11px] font-bold hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors inline-flex items-center gap-1.5 shrink-0"
                    >
                      <span className="material-symbols-outlined text-[15px]">description</span>
                      <span>View Agreement</span>
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-amber-500 text-white inline-flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[19px]">pending_actions</span>
                      </span>
                      <div>
                        <div className="font-headline text-xs font-bold text-amber-900">
                          Agreement Pending Acceptance
                        </div>
                        <p className="text-[11px] text-amber-700 mt-0.5">
                          Send the agreement link so the partner can verify &amp; activate their store.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Section: Partner Contact */}
                <div>
                  <div className="text-[10px] font-label font-bold uppercase tracking-wider text-muted-text mb-2">
                    Partner &amp; Contact
                  </div>
                  <div className="rounded-2xl border border-brand-light bg-surface-subtle/50 divide-y divide-brand-light/70">
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-muted-text shrink-0">Authorized Partner</span>
                      <span className="font-semibold text-brand-dark text-right">
                        {sr.partner_name || '—'}
                      </span>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-muted-text shrink-0">Email Address</span>
                      <div className="inline-flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-brand-dark break-all text-right">
                          {partnerEmail}
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyText(`modal-email:${sr.id}`, partnerEmail)}
                          className="text-muted-text hover:text-brand-orange shrink-0"
                          title="Copy email"
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {copiedKey === `modal-email:${sr.id}` ? 'check' : 'content_copy'}
                          </span>
                        </button>
                      </div>
                    </div>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <span className="text-muted-text shrink-0">Phone Number</span>
                      <span className="font-mono font-semibold text-brand-dark">
                        {sr.phone ? (
                          <a href={`tel:${String(sr.phone).replace(/[^\d+]/g, '')}`} className="hover:text-brand-orange">
                            {sr.phone}
                          </a>
                        ) : (
                          'Not provided'
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Section: Store Location */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[10px] font-label font-bold uppercase tracking-wider text-muted-text">
                      Store Location
                    </span>
                    {hasCoords && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-label font-semibold text-brand-orange hover:underline"
                      >
                        <span>Open in Maps</span>
                        <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                      </a>
                    )}
                  </div>
                  <div className="rounded-2xl border border-brand-light bg-surface-subtle/50 divide-y divide-brand-light/70">
                    <div className="px-4 py-3 flex items-start justify-between gap-3">
                      <span className="text-muted-text shrink-0">Address</span>
                      <span className="font-semibold text-brand-dark text-right leading-relaxed break-words">
                        {fullAddr || 'Not provided'}
                      </span>
                    </div>
                    {hasCoords && (
                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-muted-text shrink-0">GPS Coordinates</span>
                        <span className="font-mono text-[11px] text-brand-dark">
                          {Number(sr.latitude).toFixed(5)}, {Number(sr.longitude).toFixed(5)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Optional Legacy Code */}
                {code && (
                  <div className="rounded-2xl border border-brand-light bg-surface-subtle/50 px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-label uppercase text-muted-text">Legacy Login Code</div>
                      <div className="font-mono font-bold text-brand-dark mt-0.5">
                        {revealedCodes[sr.id] ? code : '••••••••'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRevealedCodes((p) => ({ ...p, [sr.id]: !p[sr.id] }))}
                        className="px-3 py-1 rounded-full bg-surface border border-brand-light font-label text-[11px] font-semibold text-brand-orange"
                      >
                        {revealedCodes[sr.id] ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyText(`modal:${sr.id}`, code)}
                        className="px-3 py-1 rounded-full bg-surface border border-brand-light font-label text-[11px] font-semibold text-brand-dark"
                      >
                        {copiedKey === `modal:${sr.id}` ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="px-6 py-4 border-t border-brand-light bg-surface-subtle/40 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedRest(null)}
                  className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark hover:border-brand-dark/30"
                >
                  Close
                </button>
                <div className="flex items-center gap-2">
                  {!isApproved && (
                    <button
                      type="button"
                      disabled={sendingAgreementId === sr.id}
                      onClick={() => void sendAgreement(sr)}
                      className="px-4 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5 shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[15px]">mail</span>
                      <span>{sendingAgreementId === sr.id ? 'Sending...' : 'Send Agreement'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === sr.id}
                    onClick={async () => {
                      await toggleAgreement(sr);
                      setSelectedRest(null);
                    }}
                    className={`px-4 py-2 rounded-full border font-label text-xs font-bold transition-colors disabled:opacity-50 ${
                      isApproved
                        ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-600 hover:text-white'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-600 hover:text-white'
                    }`}
                  >
                    {isApproved ? 'Revoke Access' : 'Approve & Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRest(null);
                      setDeleteTarget(sr);
                    }}
                    className="px-4 py-2 rounded-full bg-red-600 text-white font-label text-xs font-bold hover:bg-red-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* View Accepted Agreement Modal */}
      {viewAgreementRest && (() => {
        const ar = viewAgreementRest;
        const arEmail = ar.partner_email || ar.email;
        const arAddr = [ar.address_line1, ar.city].filter(Boolean).join(', ') || 'Not provided';
        const arHasCoords =
          typeof ar.latitude === 'number' &&
          typeof ar.longitude === 'number' &&
          (ar.latitude !== 0 || ar.longitude !== 0);
        return (
          <div
            className="fixed inset-0 z-[1150] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setViewAgreementRest(null)}
          >
            <div
              className="bg-surface w-full max-w-2xl max-h-[90vh] rounded-3xl border border-brand-light shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-brand-light bg-surface flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">verified</span>
                  </span>
                  <div>
                    <h3 className="font-headline text-base font-bold text-brand-dark">
                      DECuise Restaurant Partner Agreement
                    </h3>
                    <div className="text-[11px] text-emerald-700 font-semibold">
                      Accepted &amp; Digitally Signed · {ar.name}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewAgreementRest(null)}
                  className="w-8 h-8 rounded-full bg-surface-subtle border border-brand-light inline-flex items-center justify-center text-brand-dark hover:border-brand-orange"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex flex-col gap-4 text-xs leading-relaxed text-brand-dark">
                <div className="rounded-2xl bg-surface-subtle border border-brand-light p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="text-[10px] font-label uppercase text-muted-text">Restaurant Name</div>
                    <div className="font-bold mt-0.5">{ar.name}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-label uppercase text-muted-text">Authorized Partner</div>
                    <div className="font-bold mt-0.5">{ar.partner_name || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-label uppercase text-muted-text">Email</div>
                    <div className="font-semibold break-all mt-0.5">{arEmail}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-label uppercase text-muted-text">Phone</div>
                    <div className="font-mono font-semibold mt-0.5">{ar.phone || 'Not provided'}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-[10px] font-label uppercase text-muted-text">Confirmed Registered Address</div>
                    <div className="font-semibold mt-0.5">{arAddr}</div>
                  </div>
                  {arHasCoords && (
                    <div className="sm:col-span-2">
                      <div className="text-[10px] font-label uppercase text-muted-text">Pinned GPS Coordinates</div>
                      <div className="font-mono mt-0.5">
                        {Number(ar.latitude).toFixed(5)}, {Number(ar.longitude).toFixed(5)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 text-brand-dark/90">
                  <h4 className="font-headline font-bold text-xs text-brand-dark">
                    1. Partnership &amp; Platform Scope
                  </h4>
                  <p>
                    DECuise provides a digital food ordering, discovery, and delivery-dispatch platform connecting
                    customers with registered restaurants. By accepting this agreement, the Partner authorizes DECuise
                    to list the restaurant, display its menu, and accept customer orders on its behalf.
                  </p>
                  <h4 className="font-headline font-bold text-xs text-brand-dark">
                    2. Food Quality, Safety &amp; Fulfillment
                  </h4>
                  <p>
                    The Partner agrees to maintain valid food safety compliance, keep menu items and prices accurate,
                    accept or reject incoming orders promptly, and prepare confirmed orders hygienically within the
                    estimated preparation time.
                  </p>
                  <h4 className="font-headline font-bold text-xs text-brand-dark">
                    3. Pricing, Fees &amp; Settlements
                  </h4>
                  <p>
                    Order payouts are settled according to the commission tier configured in the DECuise Partner
                    Dashboard. Applicable taxes, refunds for partner-caused issues, and platform charges will be
                    itemized clearly in the Sales &amp; Settlements section.
                  </p>
                  <h4 className="font-headline font-bold text-xs text-brand-dark">
                    4. Account Security &amp; Term
                  </h4>
                  <p>
                    The Partner is responsible for safeguarding their login credentials. Either party may terminate
                    this partnership by providing written notice through DECuise Support, subject to settlement of
                    pending orders and balances.
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center gap-2 text-[11px] font-semibold text-emerald-800">
                  <span className="material-symbols-outlined text-[16px]">task_alt</span>
                  <span>
                    Status: <strong>APPROVED</strong> · Accepted by <strong>{ar.partner_name || arEmail}</strong> ({arEmail})
                  </span>
                </div>
              </div>

              <div className="px-6 py-3.5 border-t border-brand-light bg-surface-subtle/50 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewAgreementRest(null)}
                  className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold hover:opacity-95 inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[15px]">print</span>
                  <span>Print / Save PDF</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Reset Login Code Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-[1100] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            className="bg-surface w-full max-w-md rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-headline text-base font-bold text-brand-dark">Reset Partner Login Code</h3>
              <p className="text-xs text-muted-text mt-0.5">
                Assign a new login code for <strong className="text-brand-dark">{resetTarget.name}</strong>.
                Previous sessions will be revoked automatically.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                value={resetCodeValue}
                onChange={(e) => setResetCodeValue(e.target.value)}
                placeholder="DEC-XXXXXXXX"
                className="flex-1 rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:border-brand-orange"
              />
              <button
                type="button"
                onClick={() => setResetCodeValue(generateSecureCode())}
                className="px-3.5 py-2 rounded-xl bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark hover:border-brand-orange"
              >
                Generate
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === resetTarget.id}
                onClick={() => void submitResetCode()}
                className="px-5 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold hover:opacity-95 disabled:opacity-60"
              >
                {busyId === resetTarget.id ? 'Saving...' : 'Save New Code'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Restaurant Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[1100] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="bg-surface w-full max-w-md rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 border border-red-200 inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">delete_forever</span>
              </span>
              <div>
                <h3 className="font-headline text-base font-bold text-brand-dark">Delete Restaurant?</h3>
                <p className="text-xs text-muted-text mt-1 leading-relaxed">
                  You are about to permanently remove{' '}
                  <strong className="text-brand-dark">{deleteTarget.name}</strong> and revoke its partner
                  portal access.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => void handleDeleteRestaurant()}
                className="px-5 py-2 rounded-full bg-red-600 text-white font-label text-xs font-bold hover:bg-red-700 disabled:opacity-60"
              >
                {busyId === deleteTarget.id ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


export const AdminRidersPage: React.FC = () => {
  const [riders, setRiders] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [riderTab, setRiderTab] = useState<'ACTIVE' | 'NEW_APPLICATIONS'>('ACTIVE');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE' | 'PENDING' | 'SUSPENDED'>('ALL');
  const [selectedRider, setSelectedRider] = useState<Record<string, unknown> | null>(null);
  const [riderToDelete, setRiderToDelete] = useState<Record<string, unknown> | null>(null);
  const [deletingRider, setDeletingRider] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');
  const [supaDocs, setSupaDocs] = useState<Array<{ doc_type: string; doc_number?: string; public_url: string }>>([]);

  useEffect(() => {
    setSupaDocs([]);
    if (!selectedRider) return;
    const phoneDigits = String(selectedRider.phone || '').replace(/\D/g, '').slice(-10);
    if (phoneDigits.length < 10) return;
    const supaUrl = 'https://fyyilfwujicikshqfcul.supabase.co';
    const supaKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ5eWlsZnd1amljaWtzaHFmY3VsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI4NTI5NDgsImV4cCI6MjA4ODQyODk0OH0.tBOFhir3vOME-Lc_O2KDqmS-w6ksamIviIXYKBZgev4';
    fetch(
      `${supaUrl}/rest/v1/rider_documents?rider_phone=eq.${phoneDigits}&order=created_at.desc`,
      { headers: { apikey: supaKey, Authorization: `Bearer ${supaKey}` } }
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: Array<{ doc_type: string; doc_number?: string; public_url: string }>) => {
        if (Array.isArray(rows)) setSupaDocs(rows);
      })
      .catch(() => {});
  }, [selectedRider]);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [riderCode, setRiderCode] = useState('');
  const [vehicleType, setVehicleType] = useState('SCOOTER');
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const confirmDeleteRider = async () => {
    if (!riderToDelete) return;
    const id = String(riderToDelete.id);
    const name = String(riderToDelete.full_name || 'Rider');
    setDeleteErr('');
    setError('');
    setMessage('');
    setDeletingRider(true);
    try {
      const res = await apiClient.delete<{ deleted?: boolean; firebase_deleted?: boolean }>(
        `/api/v1/admin/riders/${id}`
      );
      const fbNote = res.data?.firebase_deleted
        ? ' (also removed from Firebase Auth)'
        : '';
      setMessage(`Rider "${name}" deleted successfully${fbNote}.`);
      setRiderToDelete(null);
      if (selectedRider && String(selectedRider.id) === id) setSelectedRider(null);
      await load();
    } catch (err) {
      setDeleteErr(err instanceof Error ? err.message : 'Failed to delete rider.');
    } finally {
      setDeletingRider(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const r = await apiClient.get<Array<Record<string, unknown>>>('/api/v1/admin/riders');
      const visible = (r.data ?? []).filter((row) => {
        const email = String(row.email || '').toLowerCase();
        const name = String(row.full_name || '').trim().toLowerCase();
        return !email.endsWith('@deleted.invalid') && name !== 'deleted rider';
      });
      setRiders(visible);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const generateCode = () => {
    const num = Math.floor(1000 + Math.random() * 9000);
    setRiderCode(String(num));
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setCreating(true);
    try {
      await apiClient.post('/api/v1/admin/riders', {
        full_name: fullName.trim(),
        phone: phone.trim(),
        rider_code: riderCode.trim(),
        vehicle_type: vehicleType,
      });
      setMessage(`Rider "${fullName.trim()}" provisioned & activated with code ${riderCode.trim()}.`);
      setFullName('');
      setPhone('');
      setRiderCode('');
      setShowAddForm(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision rider');
    } finally {
      setCreating(false);
    }
  };

  const bulkAction = async (action: 'APPROVE_ALL' | 'REJECT_ALL') => {
    setError('');
    setMessage('');
    await apiClient.post('/api/v1/admin/riders/bulk-approval', { action, source: 'ALL' });
    setMessage(
      action === 'APPROVE_ALL'
        ? 'All pending rider applications approved.'
        : 'All pending rider applications rejected.'
    );
    await load();
  };

  const pendingRiders = riders.filter((r) => String(r.approval_status) === 'PENDING');
  const activeTabRiders = riders.filter((r) => String(r.approval_status) !== 'PENDING');
  const onlineRiders = activeTabRiders.filter((r) => String(r.availability).toUpperCase() === 'ONLINE');
  const totalDeliveries = riders.reduce((sum, r) => sum + (Number(r.total_deliveries) || 0), 0);

  const q = query.trim().toLowerCase();
  const filteredRiders = activeTabRiders.filter((r) => {
    const avail = String(r.availability || '').toUpperCase();
    const status = String(r.status || '').toUpperCase();

    if (filter === 'ONLINE' && avail !== 'ONLINE') return false;
    if (filter === 'OFFLINE' && avail === 'ONLINE') return false;
    if (filter === 'SUSPENDED' && status !== 'SUSPENDED') return false;

    if (!q) return true;
    return (
      String(r.full_name || '').toLowerCase().includes(q) ||
      String(r.phone || '').toLowerCase().includes(q) ||
      String(r.login_code || '').toLowerCase().includes(q)
    );
  });

  const availBadge = (val: string) => {
    const u = val.toUpperCase();
    if (u === 'ONLINE') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          ONLINE
        </span>
      );
    }
    if (u === 'ON_DELIVERY' || u === 'BUSY') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-label text-[10px] font-bold">
          <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
          {u.replace(/_/g, ' ')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-subtle text-muted-text border border-brand-light font-label text-[10px] font-bold">
        OFFLINE
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Switch Tabs: Active Riders vs New Applications */}
      <div className="inline-flex items-center gap-1.5 bg-surface border border-brand-light rounded-2xl p-1.5 w-fit shadow-sm">
        <button
          type="button"
          onClick={() => setRiderTab('ACTIVE')}
          className={`px-4 py-2 rounded-xl font-label text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            riderTab === 'ACTIVE'
              ? 'bg-brand-orange text-on-brand-orange shadow-sm'
              : 'text-brand-dark hover:bg-surface-subtle'
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">two_wheeler</span>
          <span>Active Riders ({activeTabRiders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setRiderTab('NEW_APPLICATIONS')}
          className={`px-4 py-2 rounded-xl font-label text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
            riderTab === 'NEW_APPLICATIONS'
              ? 'bg-brand-orange text-on-brand-orange shadow-sm'
              : 'text-brand-dark hover:bg-surface-subtle'
          }`}
        >
          <span className="material-symbols-outlined text-[17px]">person_add</span>
          <span>New Applications ({pendingRiders.length})</span>
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Total Riders</span>
            <span className="material-symbols-outlined text-[18px] text-brand-orange">two_wheeler</span>
          </div>
          <div className="font-headline text-2xl font-bold text-brand-dark tabular-nums mt-1.5">
            {riders.length}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Registered partners</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Online Now</span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <div className="font-headline text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {onlineRiders.length}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Ready for dispatch</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Pending Approvals</span>
            <span className="material-symbols-outlined text-[18px] text-amber-600">pending_actions</span>
          </div>
          <div className="font-headline text-2xl font-bold text-amber-700 tabular-nums mt-1.5">
            {pendingRiders.length}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Awaiting review</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
            <span>Total Deliveries</span>
            <span className="material-symbols-outlined text-[18px] text-brand-orange">local_shipping</span>
          </div>
          <div className="font-headline text-2xl font-bold text-brand-dark tabular-nums mt-1.5">
            {totalDeliveries}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">Completed trips</div>
        </div>
      </div>

      {/* Feedback Banners */}
      {message && (
        <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-label text-xs font-semibold">
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-label text-xs font-semibold">
          <span className="material-symbols-outlined text-[16px]">error</span>
          <span>{error}</span>
        </div>
      )}

      {/* Collapsible Add & Activate Rider Form */}
      {showAddForm && (
        <form
          onSubmit={create}
          className="bg-surface border border-brand-orange/30 rounded-2xl p-5 md:p-6 shadow-sm flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-brand-light pb-3">
            <div>
              <h2 className="font-headline text-base font-bold text-brand-dark">Provision &amp; Activate New Rider</h2>
              <p className="text-xs text-muted-text mt-0.5">
                Creates an immediately approved delivery partner login using name, phone &amp; rider code.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="w-8 h-8 rounded-full bg-surface-subtle border border-brand-light inline-flex items-center justify-center text-brand-dark"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">Rider Full Name *</label>
              <input
                placeholder="e.g. Ravi Kumar"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">Phone Number *</label>
              <input
                placeholder="10-digit mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-label text-xs font-semibold text-brand-dark">Rider Code (min 4) *</label>
                <button
                  type="button"
                  onClick={generateCode}
                  className="text-[11px] font-label font-bold text-brand-orange hover:underline"
                >
                  Generate
                </button>
              </div>
              <input
                placeholder="e.g. 4821"
                value={riderCode}
                onChange={(e) => setRiderCode(e.target.value)}
                minLength={4}
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">Vehicle Type *</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
              >
                <option value="SCOOTER">Scooter</option>
                <option value="MOTORCYCLE">Motorcycle</option>
                <option value="BICYCLE">Bicycle</option>
                <option value="CAR">Car</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={creating}
              className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60"
            >
              {creating ? 'Provisioning...' : 'Provision & Activate Rider'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* NEW APPLICATIONS TAB */}
      {riderTab === 'NEW_APPLICATIONS' && (
        <section className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">
                New Applications ({pendingRiders.length})
              </h2>
              <p className="text-xs text-muted-text mt-0.5">
                Delivery partners who signed up externally and await admin approval.
              </p>
            </div>
            {pendingRiders.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void bulkAction('APPROVE_ALL')}
                  className="px-4 py-1.5 rounded-full bg-emerald-600 text-white font-label text-xs font-bold hover:brightness-110"
                >
                  Approve All
                </button>
                <button
                  type="button"
                  onClick={() => void bulkAction('REJECT_ALL')}
                  className="px-4 py-1.5 rounded-full bg-red-600 text-white font-label text-xs font-bold hover:brightness-110"
                >
                  Reject All
                </button>
              </div>
            )}
          </div>

          {pendingRiders.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center gap-2">
              <span className="w-12 h-12 rounded-full bg-surface-subtle text-muted-text inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">how_to_reg</span>
              </span>
              <div className="font-headline text-sm font-bold text-brand-dark mt-1">
                No pending rider applications
              </div>
              <p className="text-xs text-muted-text">
                New rider signups will appear here for review and approval.
              </p>
            </div>
          ) : (
            <table className="w-full text-left font-body text-sm">
              <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
                <tr>
                  <th className="py-3 px-3">Rider</th>
                  <th className="py-3 px-3">Phone</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-light/70">
                {pendingRiders.map((r) => (
                  <tr key={String(r.id)} className="hover:bg-surface-subtle/60 transition-colors">
                    <td className="py-3 px-3 font-semibold text-brand-dark">{String(r.full_name)}</td>
                    <td className="py-3 px-3 font-mono text-xs">{String(r.phone || '—')}</td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-label text-[10px] font-bold">
                        {String(r.source) === 'SELF_SIGNUP' ? 'External Join' : String(r.source || 'ADMIN')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedRider(r)}
                          className="px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] font-semibold text-brand-dark hover:border-brand-orange"
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          onClick={() => void apiClient.put(`/api/v1/admin/riders/${String(r.id)}`, { approval_status: 'APPROVED' }).then(load)}
                          className="px-3.5 py-1 rounded-full bg-emerald-600 text-white font-label text-xs font-bold"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void apiClient.put(`/api/v1/admin/riders/${String(r.id)}`, { approval_status: 'REJECTED' }).then(load)}
                          className="px-3.5 py-1 rounded-full bg-red-600 text-white font-label text-xs font-bold"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteErr('');
                            setRiderToDelete(r);
                          }}
                          className="px-3 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 font-label text-[11px] font-bold hover:bg-red-600 hover:text-white transition-colors"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {/* ACTIVE RIDERS TAB */}
      {riderTab === 'ACTIVE' && (
      <section className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">
              Active Riders ({activeTabRiders.length})
            </h2>
            <p className="text-xs text-muted-text mt-0.5">
              Monitor live rider availability, completed trips, login codes, and account status.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone or code..."
              className="rounded-full bg-surface-subtle border border-brand-light px-3.5 py-1.5 text-xs text-brand-dark w-52 focus:outline-none focus:border-brand-orange"
            />
            <button
              type="button"
              onClick={() => void load()}
              className="px-3.5 py-1.5 rounded-full border border-brand-light text-xs font-label font-semibold text-brand-dark hover:bg-surface-subtle"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setError('');
                setMessage('');
              }}
              className="px-4 py-1.5 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-sm hover:opacity-95 inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">person_add</span>
              <span>Add Rider</span>
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-2 mb-4">
          {([
            { k: 'ALL', label: `All (${activeTabRiders.length})` },
            { k: 'ONLINE', label: `Online (${onlineRiders.length})` },
            { k: 'OFFLINE', label: `Offline (${activeTabRiders.length - onlineRiders.length})` },
            { k: 'SUSPENDED', label: `Suspended (${activeTabRiders.filter((r) => String(r.status).toUpperCase() === 'SUSPENDED').length})` },
          ] as const).map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setFilter(t.k)}
              className={`px-3.5 py-1.5 rounded-full font-label text-xs border transition-colors ${
                filter === t.k
                  ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                  : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-orange/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-sm">
            <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
              <tr>
                <th className="py-3 px-3">Rider</th>
                <th className="py-3 px-3">Phone</th>
                <th className="py-3 px-3">Availability</th>
                <th className="py-3 px-3 text-center">Deliveries</th>
                <th className="py-3 px-3">Approval</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-light/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-muted-text">
                    Loading riders...
                  </td>
                </tr>
              ) : filteredRiders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-muted-text">
                    No riders match this filter.
                  </td>
                </tr>
              ) : (
                filteredRiders.map((r) => {
                  const id = String(r.id);
                  const name = String(r.full_name || 'Rider');
                  const initials =
                    name
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || '')
                      .join('') || 'R';
                  const ph = String(r.phone || '').trim();
                  const appr = String(r.approval_status || 'APPROVED').toUpperCase();
                  const status = String(r.status || 'ACTIVE').toUpperCase();

                  return (
                    <tr key={id} className="hover:bg-surface-subtle/60 transition-colors">
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-full bg-brand-orange/10 text-brand-orange font-label text-xs font-bold inline-flex items-center justify-center shrink-0">
                            {initials}
                          </span>
                          <div>
                            <div className="font-label text-sm font-bold text-brand-dark">{name}</div>
                            <div className="text-[10px] text-muted-text uppercase">
                              {String(r.vehicle_type || 'SCOOTER')}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {ph ? (
                          <a
                            href={`tel:${ph.replace(/[^\d+]/g, '')}`}
                            className="font-mono text-xs text-brand-dark hover:text-brand-orange"
                          >
                            {ph}
                          </a>
                        ) : (
                          <span className="text-xs text-muted-text">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">{availBadge(String(r.availability || 'OFFLINE'))}</td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-bold text-brand-dark tabular-nums">
                          {String(r.total_deliveries ?? 0)}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-bold uppercase ${
                            appr === 'APPROVED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : appr === 'PENDING'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {appr}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-bold uppercase ${
                            status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedRider(r)}
                            className="px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] font-semibold text-brand-dark hover:border-brand-orange"
                          >
                            Details
                          </button>
                          {appr === 'PENDING' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void apiClient.put(`/api/v1/admin/riders/${id}`, { approval_status: 'APPROVED' }).then(load)}
                                className="px-3 py-1 rounded-full bg-emerald-600 text-white font-label text-[11px] font-bold"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => void apiClient.put(`/api/v1/admin/riders/${id}`, { approval_status: 'REJECTED' }).then(load)}
                                className="px-3 py-1 rounded-full bg-red-600 text-white font-label text-[11px] font-bold"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void apiClient
                                  .put(`/api/v1/admin/riders/${id}`, {
                                    status: status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                                  })
                                  .then(load)
                              }
                              className={`px-3 py-1 rounded-full border font-label text-[11px] font-bold ${
                                status === 'ACTIVE'
                                  ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-600 hover:text-white'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-600 hover:text-white'
                              }`}
                            >
                              {status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteErr('');
                              setRiderToDelete(r);
                            }}
                            className="px-3 py-1 rounded-full bg-red-600/10 text-red-700 border border-red-200 font-label text-[11px] font-bold hover:bg-red-600 hover:text-white transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {/* Rider Details & Uploaded KYC Documents Modal */}
      {selectedRider && (() => {
        const sr = selectedRider;
        const isPending = String(sr.approval_status || '').toUpperCase() === 'PENDING';
        const isActive = String(sr.status || '').toUpperCase() === 'ACTIVE';
        const rawEmail = String(sr.email || '').trim();
        const displayEmail = rawEmail && !rawEmail.endsWith('@decuise.rider') ? rawEmail : '—';
        const findSupaDoc = (type: string) => supaDocs.find((d) => d.doc_type?.toLowerCase() === type);
        const kycDocs = [
          {
            title: 'Driving License (DL)',
            icon: 'badge',
            number: String(sr.dl_number || findSupaDoc('dl')?.doc_number || '').trim(),
            url: String(sr.dl_image_url || findSupaDoc('dl')?.public_url || '').trim(),
          },
          {
            title: 'Vehicle RC',
            icon: 'description',
            number: String(sr.rc_number || findSupaDoc('rc')?.doc_number || '').trim(),
            url: String(sr.rc_image_url || findSupaDoc('rc')?.public_url || '').trim(),
          },
          {
            title: 'PAN Card',
            icon: 'credit_card',
            number: String(sr.pan_number || findSupaDoc('pan')?.doc_number || '').trim(),
            url: String(sr.pan_image_url || findSupaDoc('pan')?.public_url || '').trim(),
          },
          {
            title: 'Aadhaar Card',
            icon: 'fingerprint',
            number: String(sr.aadhaar_number || findSupaDoc('aadhaar')?.doc_number || '').trim(),
            url: String(sr.aadhaar_image_url || findSupaDoc('aadhaar')?.public_url || '').trim(),
          },
        ];

        return (
          <div
            className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
            onClick={() => setSelectedRider(null)}
          >
            <div
              className="bg-surface w-full max-w-2xl max-h-[90vh] rounded-3xl border border-brand-light shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-brand-light bg-surface-subtle/60 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <div className="font-headline text-lg font-bold text-brand-dark">
                    {String(sr.full_name || 'Rider Details')}
                  </div>
                  <div className="text-[11px] text-muted-text font-mono mt-0.5">{String(sr.id)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRider(null)}
                  className="w-8 h-8 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              <div className="p-6 overflow-y-auto flex flex-col gap-5 text-xs">
                {/* Identity & Contact */}
                <div>
                  <div className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text mb-2">
                    Identity &amp; Contact
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                      <div className="text-[10px] font-label uppercase text-muted-text">Full Name</div>
                      <div className="font-semibold text-brand-dark mt-0.5">{String(sr.full_name || '—')}</div>
                    </div>
                    <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                      <div className="text-[10px] font-label uppercase text-muted-text">Phone Number</div>
                      <div className="font-mono font-bold text-brand-dark mt-0.5">
                        {sr.phone ? (
                          <a href={`tel:${String(sr.phone).replace(/[^\d+]/g, '')}`} className="hover:text-brand-orange">
                            {String(sr.phone)}
                          </a>
                        ) : (
                          '—'
                        )}
                      </div>
                    </div>
                    <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                      <div className="text-[10px] font-label uppercase text-muted-text">Email</div>
                      <div className="font-semibold text-brand-dark truncate mt-0.5">{displayEmail}</div>
                    </div>
                  </div>
                </div>

                {/* Vehicle & Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                    <div className="text-[10px] font-label uppercase text-muted-text">Vehicle Type</div>
                    <div className="font-semibold text-brand-dark mt-0.5">{String(sr.vehicle_type || '—')}</div>
                  </div>
                  <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                    <div className="text-[10px] font-label uppercase text-muted-text">Make / Plate</div>
                    <div className="font-semibold text-brand-dark mt-0.5">
                      {[sr.make_model, sr.plate_number].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                    <div className="text-[10px] font-label uppercase text-muted-text">Deliveries</div>
                    <div className="font-headline text-sm font-bold text-brand-dark mt-0.5">
                      {String(sr.total_deliveries ?? 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                    <div className="text-[10px] font-label uppercase text-muted-text">Availability</div>
                    <div className="mt-1">{availBadge(String(sr.availability || 'OFFLINE'))}</div>
                  </div>
                </div>

                {/* Payout Account */}
                <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                  <div className="text-[10px] font-label uppercase text-muted-text">Payout Account</div>
                  <div className="font-semibold text-brand-dark break-all mt-0.5">
                    {String(sr.payout_account_summary || 'Not added yet')}
                  </div>
                </div>

                {/* Official Uploaded KYC Documents */}
                <div>
                  <div className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text mb-2">
                    Uploaded Official Documents
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {kycDocs.map((doc) => (
                      <div
                        key={doc.title}
                        className="rounded-2xl bg-surface-subtle border border-brand-light p-3.5 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center">
                              <span className="material-symbols-outlined text-[16px]">{doc.icon}</span>
                            </span>
                            <span className="font-headline text-xs font-bold text-brand-dark">{doc.title}</span>
                          </div>
                          {doc.url ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-bold">
                              Uploaded
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-surface text-muted-text border border-brand-light font-label text-[10px]">
                              Missing
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] text-muted-text">
                          Number:{' '}
                          <span className="font-mono font-bold text-brand-dark">
                            {doc.number || 'Not provided'}
                          </span>
                        </div>

                        {doc.url ? (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group relative block rounded-xl overflow-hidden border border-brand-light bg-white"
                          >
                            <img
                              src={doc.url}
                              alt={doc.title}
                              className="w-full h-36 object-cover group-hover:scale-[1.02] transition-transform"
                            />
                            <span className="absolute bottom-2 right-2 px-2.5 py-1 rounded-full bg-brand-dark/85 text-white font-label text-[10px] font-bold shadow">
                              Open Full Size ↗
                            </span>
                          </a>
                        ) : (
                          <div className="h-24 rounded-xl border border-dashed border-brand-light bg-surface flex items-center justify-center text-[11px] text-muted-text">
                            No document image uploaded
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-6 py-3.5 border-t border-brand-light bg-surface-subtle/50 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedRider(null)}
                  className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark"
                >
                  Close
                </button>
                <div className="flex items-center gap-2">
                  {isPending ? (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiClient.put(`/api/v1/admin/riders/${String(sr.id)}`, {
                            approval_status: 'REJECTED',
                          });
                          setSelectedRider(null);
                          await load();
                        }}
                        className="px-4 py-2 rounded-full bg-red-600 text-white font-label text-xs font-bold"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiClient.put(`/api/v1/admin/riders/${String(sr.id)}`, {
                            approval_status: 'APPROVED',
                          });
                          setSelectedRider(null);
                          await load();
                        }}
                        className="px-5 py-2 rounded-full bg-emerald-600 text-white font-label text-xs font-bold"
                      >
                        Approve Rider
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.put(`/api/v1/admin/riders/${String(sr.id)}`, {
                          status: isActive ? 'SUSPENDED' : 'ACTIVE',
                        });
                        setSelectedRider(null);
                        await load();
                      }}
                      className={`px-5 py-2 rounded-full font-label text-xs font-bold text-white ${
                        isActive ? 'bg-red-600' : 'bg-emerald-600'
                      }`}
                    >
                      {isActive ? 'Suspend Rider' : 'Activate Rider'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteErr('');
                      setRiderToDelete(sr);
                    }}
                    className="px-4 py-2 rounded-full bg-red-50 text-red-700 border border-red-200 font-label text-xs font-bold hover:bg-red-600 hover:text-white transition-colors"
                  >
                    Delete Account
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Rider Confirmation Modal */}
      {riderToDelete && (
        <div
          className="fixed inset-0 z-[1100] bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingRider) setRiderToDelete(null);
          }}
        >
          <div
            className="bg-surface w-full max-w-md rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 border border-red-200 inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">delete_forever</span>
              </span>
              <div>
                <h3 className="font-headline text-base font-bold text-brand-dark">
                  Delete Rider Account?
                </h3>
                <p className="text-xs text-muted-text mt-1 leading-relaxed">
                  You are about to permanently delete{' '}
                  <strong className="text-brand-dark">
                    {String(riderToDelete.full_name || 'this rider')}
                  </strong>{' '}
                  ({String(riderToDelete.phone || 'no phone')}). This removes their account,
                  vehicles, KYC records, device tokens, and{' '}
                  <strong className="text-brand-dark">Firebase Authentication</strong> user.
                </p>
              </div>
            </div>

            {deleteErr && (
              <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">
                {deleteErr}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingRider}
                onClick={() => setRiderToDelete(null)}
                className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingRider}
                onClick={() => void confirmDeleteRider()}
                className="px-5 py-2 rounded-full bg-red-600 text-white font-label text-xs font-bold hover:bg-red-700 disabled:opacity-60"
              >
                {deletingRider ? 'Deleting...' : 'Yes, Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


type AdminOrderDetail = Order & {
  customer_phone?: string;
  customer_email?: string;
  restaurant_phone?: string;
  restaurant_address?: string;
  rider_name?: string;
  rider_phone?: string;
  rider_email?: string;
};

export const AdminOrdersAndCustomersPage: React.FC = () => {
  const [orders, setOrders] = useState<AdminOrderDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DELIVERED' | 'CANCELLED'>('ALL');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AdminOrderDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await apiClient.get<AdminOrderDetail[]>('/api/v1/orders');
      setOrders(r.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openOrder = async (o: AdminOrderDetail) => {
    setSelected(o);
    setLoadingDetail(true);
    try {
      const res = await apiClient.get<AdminOrderDetail>(`/api/v1/orders/${o.id}`);
      if (res.data) setSelected(res.data);
    } finally {
      setLoadingDetail(false);
    }
  };

  const isActiveStatus = (st: string) =>
    ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(st);

  const activeCount = orders.filter((o) => isActiveStatus(o.status)).length;
  const deliveredCount = orders.filter((o) => o.status === 'DELIVERED').length;
  const cancelledCount = orders.filter((o) => o.status === 'CANCELLED').length;
  const paidRevenueMinor = orders
    .filter((o) => o.payment_status === 'PAID')
    .reduce((sum, o) => sum + (o.total_minor || 0), 0);

  const displayPaymentStatus = (o: Order) =>
    o.status === 'CANCELLED' && o.payment_status === 'PENDING' ? 'CANCELLED' : o.payment_status;

  const q = query.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    if (statusFilter === 'ACTIVE' && !isActiveStatus(o.status)) return false;
    if (statusFilter === 'DELIVERED' && o.status !== 'DELIVERED') return false;
    if (statusFilter === 'CANCELLED' && o.status !== 'CANCELLED') return false;
    if (!q) return true;
    return (
      (o.order_number || '').toLowerCase().includes(q) ||
      (o.customer_name || '').toLowerCase().includes(q) ||
      (o.restaurant_name || '').toLowerCase().includes(q) ||
      (o.status || '').toLowerCase().includes(q)
    );
  });

  const orderStatusBadge = (st: string) => {
    if (st === 'DELIVERED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (st === 'CANCELLED') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-brand-orange/10 text-brand-orange border-brand-orange/25';
  };

  const paymentBadge = (st: string) => {
    if (st === 'PAID') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (st === 'CANCELLED') return 'bg-slate-100 text-slate-600 border-slate-200';
    if (st === 'FAILED') return 'bg-rose-50 text-rose-700 border-rose-200';
    if (st === 'REFUNDED' || st === 'PARTIALLY_REFUNDED') return 'bg-purple-50 text-purple-700 border-purple-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-surface border border-brand-light rounded-2xl p-4">
          <div className="text-[11px] font-label text-muted-text uppercase">Total Orders</div>
          <div className="font-headline text-2xl font-bold text-brand-dark mt-1">{loading ? '—' : orders.length}</div>
        </div>
        <div className="bg-surface border border-brand-light rounded-2xl p-4">
          <div className="text-[11px] font-label text-muted-text uppercase">Active</div>
          <div className="font-headline text-2xl font-bold text-brand-orange mt-1">{loading ? '—' : activeCount}</div>
        </div>
        <div className="bg-surface border border-brand-light rounded-2xl p-4">
          <div className="text-[11px] font-label text-muted-text uppercase">Delivered</div>
          <div className="font-headline text-2xl font-bold text-emerald-700 mt-1">{loading ? '—' : deliveredCount}</div>
        </div>
        <div className="bg-surface border border-brand-light rounded-2xl p-4">
          <div className="text-[11px] font-label text-muted-text uppercase">Cancelled</div>
          <div className="font-headline text-2xl font-bold text-rose-700 mt-1">{loading ? '—' : cancelledCount}</div>
        </div>
        <div className="bg-surface border border-brand-light rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="text-[11px] font-label text-muted-text uppercase">Paid Revenue</div>
          <div className="font-headline text-2xl font-bold text-brand-dark tabular-nums mt-1">
            {loading ? '—' : formatMoney(paidRevenueMinor)}
          </div>
        </div>
      </div>

      {/* Orders Table Card */}
      <div className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">All Platform Orders</h2>
            <p className="text-xs text-muted-text mt-0.5">Search, filter, and inspect every order across DECuise.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order #, customer, restaurant..."
              className="rounded-full bg-surface-subtle border border-brand-light px-3.5 py-1.5 text-xs text-brand-dark w-60 focus:outline-none focus:border-brand-orange"
            />
            <button
              type="button"
              onClick={() => void load()}
              className="px-3 py-1.5 rounded-full border border-brand-light text-xs font-label text-brand-dark hover:bg-surface-subtle"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-2 mb-4">
          {([
            { k: 'ALL', label: `All (${orders.length})` },
            { k: 'ACTIVE', label: `Active (${activeCount})` },
            { k: 'DELIVERED', label: `Delivered (${deliveredCount})` },
            { k: 'CANCELLED', label: `Cancelled (${cancelledCount})` },
          ] as const).map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setStatusFilter(t.k)}
              className={`px-3.5 py-1.5 rounded-full font-label text-xs border transition-colors ${
                statusFilter === t.k
                  ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                  : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-orange/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-sm">
            <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
              <tr>
                <th className="py-3 px-3">Order #</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Restaurant</th>
                <th className="py-3 px-3">Date</th>
                <th className="py-3 px-3">Total</th>
                <th className="py-3 px-3">Order Status</th>
                <th className="py-3 px-3">Payment</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-light/70">
              {filtered.map((o) => {
                const payStatus = displayPaymentStatus(o);
                const dateStr = o.created_at
                  ? new Date(o.created_at).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : '—';
                return (
                  <tr key={o.id} className="hover:bg-surface-subtle/60 transition-colors">
                    <td className="py-3 px-3 font-mono text-xs font-bold text-brand-dark whitespace-nowrap">
                      {o.order_number}
                    </td>
                    <td className="py-3 px-3 text-xs text-brand-dark whitespace-nowrap">
                      {o.customer_name || o.customer_id}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-brand-dark whitespace-nowrap">
                      {o.restaurant_name || o.restaurant_id}
                    </td>
                    <td className="py-3 px-3 text-xs text-muted-text whitespace-nowrap">{dateStr}</td>
                    <td className="py-3 px-3 text-xs font-bold text-brand-dark tabular-nums whitespace-nowrap">
                      {formatMoney(o.total_minor)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${orderStatusBadge(
                          o.status
                        )}`}
                      >
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${paymentBadge(
                          payStatus
                        )}`}
                      >
                        {payStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void openOrder(o)}
                        className="px-3 py-1 rounded-full border border-brand-light bg-surface-subtle text-brand-dark font-label text-xs hover:border-brand-orange hover:text-brand-orange transition-colors"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted-text text-sm">
                    No orders match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-brand-dark/45 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-xl bg-brand-white rounded-2xl border border-brand-light shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-brand-light flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-mono text-base font-bold text-brand-dark">{selected.order_number}</h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${orderStatusBadge(
                      selected.status
                    )}`}
                  >
                    {selected.status.replace(/_/g, ' ')}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${paymentBadge(
                      displayPaymentStatus(selected)
                    )}`}
                  >
                    {displayPaymentStatus(selected).replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-xs text-muted-text mt-1">
                  {selected.created_at ? new Date(selected.created_at).toLocaleString() : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close order details"
                className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-brand-light bg-surface-subtle p-3.5 flex flex-col gap-1">
                  <div className="text-[10px] font-label uppercase text-muted-text flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px] text-brand-orange">person</span>
                    <span>Customer</span>
                  </div>
                  <div className="font-label text-sm font-bold text-brand-dark">
                    {selected.customer_name || selected.customer_id}
                  </div>
                  {selected.customer_phone ? (
                    <a href={`tel:${selected.customer_phone}`} className="text-brand-orange hover:underline font-medium">
                      {selected.customer_phone}
                    </a>
                  ) : (
                    <span className="text-muted-text">No phone</span>
                  )}
                  {selected.customer_email && (
                    <div className="text-muted-text break-all text-[11px]">{selected.customer_email}</div>
                  )}
                </div>

                <div className="rounded-xl border border-brand-light bg-surface-subtle p-3.5 flex flex-col gap-1">
                  <div className="text-[10px] font-label uppercase text-muted-text flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px] text-brand-orange">storefront</span>
                    <span>Restaurant</span>
                  </div>
                  <div className="font-label text-sm font-bold text-brand-dark">
                    {selected.restaurant_name || selected.restaurant_id}
                  </div>
                  {selected.restaurant_phone ? (
                    <a href={`tel:${selected.restaurant_phone}`} className="text-brand-orange hover:underline font-medium">
                      {selected.restaurant_phone}
                    </a>
                  ) : (
                    <span className="text-muted-text">No phone</span>
                  )}
                  {selected.restaurant_address && (
                    <div className="text-muted-text text-[11px] line-clamp-2">{selected.restaurant_address}</div>
                  )}
                </div>

                <div className="rounded-xl border border-brand-light bg-surface-subtle p-3.5 flex flex-col gap-1">
                  <div className="text-[10px] font-label uppercase text-muted-text flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px] text-brand-orange">two_wheeler</span>
                    <span>Rider</span>
                  </div>
                  {selected.rider_name || selected.rider_id ? (
                    <>
                      <div className="font-label text-sm font-bold text-brand-dark">
                        {selected.rider_name || selected.rider_id}
                      </div>
                      {selected.rider_phone ? (
                        <a href={`tel:${selected.rider_phone}`} className="text-brand-orange hover:underline font-medium">
                          {selected.rider_phone}
                        </a>
                      ) : (
                        <span className="text-muted-text">No phone</span>
                      )}
                      {selected.rider_email && (
                        <div className="text-muted-text break-all text-[11px]">{selected.rider_email}</div>
                      )}
                    </>
                  ) : (
                    <span className="text-muted-text mt-1">Not assigned yet</span>
                  )}
                </div>
              </div>

              {selected.delivery_address_snapshot && (
                <div className="rounded-xl border border-brand-light bg-surface-subtle p-3.5 text-xs">
                  <div className="text-[10px] font-label uppercase text-muted-text mb-1">Delivery Address</div>
                  <div className="text-brand-dark">{selected.delivery_address_snapshot}</div>
                </div>
              )}

              <div className="rounded-xl border border-brand-light p-4">
                <div className="text-[11px] font-label uppercase text-muted-text mb-2">Order Items</div>
                {loadingDetail ? (
                  <div className="text-xs text-muted-text py-2">Loading items...</div>
                ) : (selected.items ?? []).length === 0 ? (
                  <div className="text-xs text-muted-text py-2">No item details available.</div>
                ) : (
                  <div className="divide-y divide-brand-light/70">
                    {(selected.items ?? []).map((it) => (
                      <div key={it.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-brand-dark">
                          <strong>{it.quantity}×</strong> {it.item_name}
                        </span>
                        <span className="font-label tabular-nums text-brand-dark">
                          {formatMoney(it.total_price_minor)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-brand-light bg-surface-subtle p-4 flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-text">Subtotal</span>
                  <span className="tabular-nums">{formatMoney(selected.subtotal_minor)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-text">Delivery Fee</span>
                  <span className="tabular-nums">{formatMoney(selected.delivery_fee_minor)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-text">Platform Fee</span>
                  <span className="tabular-nums">{formatMoney(selected.platform_fee_minor)}</span>
                </div>
                {selected.discount_minor > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatMoney(selected.discount_minor)}</span>
                  </div>
                )}
                <div className="flex justify-between font-headline text-sm font-bold text-brand-dark pt-2 border-t border-brand-light mt-1">
                  <span>Total</span>
                  <span className="tabular-nums">{formatMoney(selected.total_minor)}</span>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-brand-light bg-surface-subtle flex justify-end">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-full border border-brand-light bg-brand-white text-brand-dark font-label text-xs hover:bg-surface-subtle"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


const DEFAULT_HOME_BANNER: HomeBannerConfig = {
  enabled: true,
  headline: 'Craving something fresh? Order in minutes.',
  subtitle: '',
  badge_text: '',
  cta_label: 'Explore Kitchens',
  cta_target: '#featured',
  bg_color: '#181512',
  text_color: '#FAF7F2',
  accent_color: '#E63E0E',
  image_url: '',
  canvas: null,
};

export const AdminFinanceAndConfigPage: React.FC<{ mode?: 'finance' | 'config' | 'all' }> = ({ mode = 'all' }) => {
  const [settlements, setSettlements] = useState<RestaurantSettlement[]>([]);
  const [payouts, setPayouts] = useState<RiderPayout[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [settleFilter, setSettleFilter] = useState<'ALL' | 'PENDING' | 'SETTLED'>('ALL');
  const [settleQuery, setSettleQuery] = useState('');
  const [payoutFilter, setPayoutFilter] = useState<'ALL' | 'PENDING' | 'PAID'>('ALL');
  const [financeTab, setFinanceTab] = useState<'RESTAURANTS' | 'RIDERS'>('RESTAURANTS');
  const [configTab, setConfigTab] = useState<'PAYMENTS' | 'FEES' | 'COUPONS' | 'HOME_BANNER'>('PAYMENTS');
  const [homeBanner, setHomeBanner] = useState<HomeBannerConfig>(DEFAULT_HOME_BANNER);
  const [bannerSaving, setBannerSaving] = useState(false);
  const [bannerMsg, setBannerMsg] = useState('');
  const [bannerErr, setBannerErr] = useState('');
  const [settlingRestId, setSettlingRestId] = useState<string | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [code, setCode] = useState('');
  const [desc, setDesc] = useState('');
  const [couponType, setCouponType] = useState<'FIXED_MINOR' | 'PERCENTAGE'>('FIXED_MINOR');
  const [couponValue, setCouponValue] = useState('50');
  const [couponMinOrder, setCouponMinOrder] = useState('200');
  const [couponMaxDiscount, setCouponMaxDiscount] = useState('');
  const [couponSaving, setCouponSaving] = useState(false);
  const [couponMsg, setCouponMsg] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [savingFees, setSavingFees] = useState(false);
  const [saved, setSaved] = useState('');
  const [paySaved, setPaySaved] = useState('');
  const [payTestMsg, setPayTestMsg] = useState('');
  const [payTestErr, setPayTestErr] = useState('');

  const load = async () => {
    const [finRes, setRes, coupRes, bannerRes] = await Promise.all([
      apiClient.get<{ settlements: RestaurantSettlement[]; payouts: RiderPayout[] }>('/api/v1/admin/finance'),
      apiClient.get<PlatformSettings>('/api/v1/admin/settings'),
      apiClient.get<Coupon[]>('/api/v1/admin/coupons'),
      apiClient.get<HomeBannerConfig>('/api/v1/admin/home-banner').catch(() => ({ data: undefined })),
    ]);
    setSettlements(finRes.data?.settlements ?? []);
    setPayouts(finRes.data?.payouts ?? []);
    setSettings(setRes.data ?? null);
    setCoupons(coupRes.data ?? []);
    if (bannerRes.data) {
      setHomeBanner({
        ...DEFAULT_HOME_BANNER,
        ...bannerRes.data,
        subtitle: bannerRes.data.subtitle ?? '',
        badge_text: bannerRes.data.badge_text ?? '',
        image_url: bannerRes.data.image_url ?? '',
      });
    }
  };
  useEffect(() => { void load(); }, []);

  const testOwnPay = async () => {
    setPayTestMsg('');
    setPayTestErr('');
    if (settings) {
      await apiClient.put('/api/v1/admin/settings', settings);
    }
    try {
      const res = await apiClient.post<{ connected: boolean; status_code: number }>('/api/v1/admin/payments/test-ownpay');
      setPayTestMsg(`Connected to OwnPay (HTTP ${res.data?.status_code || 200}).`);
    } catch (err) {
      setPayTestErr(err instanceof Error ? err.message : 'Unable to reach OwnPay server.');
    }
  };

  const togglePaymentMethod = async (field: 'cod_enabled' | 'upi_enabled') => {
    if (!settings) return;
    setPaySaved('');
    setPayTestErr('');
    const nextValue = !(settings[field] ?? true);
    const nextSettings = { ...settings, [field]: nextValue };
    setSettings(nextSettings);
    try {
      const res = await apiClient.put<PlatformSettings>('/api/v1/admin/settings', nextSettings);
      if (res.data) setSettings(res.data);
      const label = field === 'upi_enabled' ? 'Direct UPI QR' : 'Cash on Delivery';
      setPaySaved(`${label} is now ${nextValue ? 'ENABLED (accepting payments)' : 'DISABLED (stopped)'}.`);
    } catch (err) {
      setSettings(settings);
      setPayTestErr(err instanceof Error ? err.message : 'Failed to update payment status.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {mode !== 'finance' && settings && (() => {
        const upiOn = settings.upi_enabled ?? true;
        const codOn = settings.cod_enabled ?? true;
        const delivFeePerKmRs = (settings.delivery_fee_per_km_minor ?? settings.default_delivery_fee_minor ?? 0) / 100;
        const packingChargesRs = (settings.packing_charges_minor ?? 0) / 100;
        const platPct = (settings.platform_fee_bps ?? 0) / 100;
        const taxPct = (settings.tax_bps ?? 0) / 100;
        const commPct = (settings.default_commission_bps ?? 0) / 100;
        const activeCouponsCount = coupons.filter((c) => c.is_active !== false).length;

        const exItems = 500;
        const exKm = 2;
        const exDeliv = exKm * delivFeePerKmRs;
        const exPlat = exItems * (platPct / 100);
        const exTax = exItems * (taxPct / 100);
        const exTotal = exItems + packingChargesRs + exDeliv + exPlat + exTax;

        return (
          <div className="flex flex-col gap-5">
            {/* Official Config Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
                  <span>Direct UPI QR</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      upiOn ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {upiOn ? 'LIVE' : 'STOPPED'}
                  </span>
                </div>
                <div className="font-headline text-base font-bold text-brand-dark truncate mt-2">
                  {settings.upi_payee_name || 'DECuise'}
                </div>
                <div className="text-[11px] text-muted-text truncate mt-0.5">
                  {settings.upi_id || 'No UPI ID configured'}
                </div>
              </div>

              <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
                  <span>Cash on Delivery</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      codOn ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {codOn ? 'LIVE' : 'STOPPED'}
                  </span>
                </div>
                <div className="font-headline text-base font-bold text-brand-dark tabular-nums mt-2">
                  Max {formatMoney(settings.cod_max_order_minor ?? 500000)}
                </div>
                <div className="text-[11px] text-muted-text mt-0.5">Order ceiling per COD</div>
              </div>

              <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
                  <span>Fees &amp; Taxes</span>
                  <span className="material-symbols-outlined text-[18px] text-brand-orange">percent</span>
                </div>
                <div className="font-headline text-base font-bold text-brand-dark tabular-nums mt-2">
                  ₹{delivFeePerKmRs}/km · {taxPct}% GST
                </div>
                <div className="text-[11px] text-muted-text mt-0.5">
                  Platform {platPct}% · Comm. {commPct}%
                </div>
              </div>

              <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between text-[11px] font-label text-muted-text uppercase">
                  <span>Coupons</span>
                  <span className="material-symbols-outlined text-[18px] text-emerald-600">local_offer</span>
                </div>
                <div className="font-headline text-base font-bold text-brand-dark tabular-nums mt-2">
                  {activeCouponsCount} Active
                </div>
                <div className="text-[11px] text-muted-text mt-0.5">{coupons.length} total created</div>
              </div>
            </div>

            {/* Segmented Config Tabs */}
            <div className="inline-flex flex-wrap items-center gap-1.5 bg-surface border border-brand-light rounded-2xl p-1.5 w-fit shadow-sm">
              {([
                { k: 'PAYMENTS', label: 'Payments & Gateways', icon: 'payments' },
                { k: 'FEES', label: 'Fees & Taxes', icon: 'calculate' },
                { k: 'COUPONS', label: `Coupons (${coupons.length})`, icon: 'local_offer' },
                { k: 'HOME_BANNER', label: 'Home Banner', icon: 'campaign' },
              ] as const).map((t) => (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => setConfigTab(t.k)}
                  className={`px-4 py-2 rounded-xl font-label text-xs inline-flex items-center gap-2 transition-colors ${
                    configTab === t.k
                      ? 'bg-brand-orange text-on-brand-orange shadow-sm'
                      : 'text-brand-dark hover:bg-surface-subtle'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]">{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {/* TAB 1: PAYMENTS & GATEWAYS */}
            {configTab === 'PAYMENTS' && (
              <div className="flex flex-col gap-5">
                {/* Live Instant Controls */}
                <section className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h2 className="font-headline text-headline-sm text-brand-dark">Live Payment Gateway Controls</h2>
                      <p className="text-xs text-muted-text mt-0.5">
                        Instantly enable or pause payment methods shown on customer checkout.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(
                      [
                        {
                          key: 'upi_enabled' as const,
                          icon: 'qr_code_2',
                          title: 'Direct UPI QR',
                          desc: 'Built-in zero-fee QR code & UPI app intent (GPay, PhonePe, Paytm).',
                          enabled: upiOn,
                        },
                        {
                          key: 'cod_enabled' as const,
                          icon: 'payments',
                          title: 'Cash on Delivery (COD)',
                          desc: 'Customers pay cash directly to the delivery rider upon arrival.',
                          enabled: codOn,
                        },
                      ]
                    ).map((item) => (
                      <div
                        key={item.key}
                        className={`p-4 rounded-2xl border flex items-start justify-between gap-4 transition-colors ${
                          item.enabled
                            ? 'bg-surface border-brand-light'
                            : 'bg-surface-subtle/70 border-brand-light/70'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 ${
                              item.enabled ? 'bg-brand-orange/10 text-brand-orange' : 'bg-surface-subtle text-muted-text'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-headline text-sm font-bold text-brand-dark">{item.title}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold ${
                                  item.enabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                                }`}
                              >
                                {item.enabled ? 'ENABLED' : 'STOPPED'}
                              </span>
                            </div>
                            <p className="text-xs text-muted-text mt-1 leading-relaxed">{item.desc}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          onClick={() => void togglePaymentMethod(item.key)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                            item.enabled ? 'bg-emerald-500' : 'bg-gray-300'
                          }`}
                          title={item.enabled ? `Pause ${item.title}` : `Enable ${item.title}`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                              item.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Detailed Payment Settings Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPaySaved('');
                    setPayTestErr('');
                    setSavingPay(true);
                    try {
                      await apiClient.put('/api/v1/admin/settings', settings);
                      setPaySaved('Payment configuration saved successfully.');
                    } catch (err) {
                      setPayTestErr(err instanceof Error ? err.message : 'Failed to save payment settings.');
                    } finally {
                      setSavingPay(false);
                    }
                  }}
                  className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm flex flex-col gap-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-light pb-4">
                    <div>
                      <h2 className="font-headline text-headline-sm text-brand-dark">Merchant UPI &amp; COD Configuration</h2>
                      <p className="text-xs text-muted-text mt-0.5">
                        Configure receiving UPI details, maximum COD order limit, and optional external OwnPay server.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void testOwnPay()}
                      className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-xs text-brand-dark hover:border-brand-orange/60 inline-flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]">wifi_tethering</span>
                      <span>Test OwnPay Connection</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-surface-subtle border border-brand-light flex flex-col gap-3">
                      <div className="font-headline text-xs font-bold uppercase tracking-wide text-muted-text">
                        Cash on Delivery Rules
                      </div>
                      <div>
                        <label className="block font-label text-xs text-brand-dark mb-1.5">
                          Maximum COD Order Limit (₹)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-label text-sm text-muted-text">₹</span>
                          <input
                            type="number"
                            min={0}
                            step="10"
                            value={Math.round((settings.cod_max_order_minor ?? 500000) / 100)}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                cod_max_order_minor: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)),
                              })
                            }
                            className="w-full rounded-xl bg-surface border border-brand-light pl-8 pr-3.5 py-2.5 text-sm font-semibold text-brand-dark tabular-nums focus:outline-none focus:border-brand-orange"
                          />
                        </div>
                        <p className="text-[11px] text-muted-text mt-1.5">
                          Orders above {formatMoney(settings.cod_max_order_minor ?? 500000)} will require online UPI payment.
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-surface-subtle border border-brand-light flex flex-col gap-3">
                      <div className="font-headline text-xs font-bold uppercase tracking-wide text-muted-text">
                        Direct UPI Receiving Account
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-label text-xs text-brand-dark mb-1.5">Merchant UPI ID</label>
                          <input
                            placeholder="e.g. merchant@ybl"
                            value={settings.upi_id ?? ''}
                            onChange={(e) => setSettings({ ...settings, upi_id: e.target.value })}
                            className="w-full rounded-xl bg-surface border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                          />
                        </div>
                        <div>
                          <label className="block font-label text-xs text-brand-dark mb-1.5">Merchant Payee Name</label>
                          <input
                            placeholder="e.g. DECuise"
                            value={settings.upi_payee_name ?? 'DECuise'}
                            onChange={(e) => setSettings({ ...settings, upi_payee_name: e.target.value })}
                            className="w-full rounded-xl bg-surface border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-text">
                        UPI ID is used to generate secure payment intents and is kept private in checkout UI.
                      </p>
                    </div>
                  </div>

                  <details className="p-4 rounded-2xl bg-surface-subtle border border-brand-light">
                    <summary className="cursor-pointer font-label text-xs font-bold text-brand-dark select-none">
                      External OwnPay Server Connector (Optional — self-hosted PHP/MySQL gateway)
                    </summary>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-4 pt-3 border-t border-brand-light/70">
                      <label className="md:col-span-2 flex items-center gap-2 font-label text-xs text-brand-dark">
                        <input
                          type="checkbox"
                          checked={settings.ownpay_enabled ?? false}
                          onChange={(e) => setSettings({ ...settings, ownpay_enabled: e.target.checked })}
                        />
                        Enable Self-Hosted OwnPay Gateway
                      </label>
                      <div>
                        <label className="block font-label text-[11px] text-muted-text mb-1">Server Base URL</label>
                        <input
                          placeholder="https://pay.yourdomain.com"
                          value={settings.ownpay_base_url ?? ''}
                          onChange={(e) => setSettings({ ...settings, ownpay_base_url: e.target.value })}
                          className="w-full rounded-xl bg-surface border border-brand-light px-3.5 py-2 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                        />
                      </div>
                      <div>
                        <label className="block font-label text-[11px] text-muted-text mb-1">API Key (Bearer Token)</label>
                        <input
                          type="password"
                          placeholder="••••••••••••"
                          value={settings.ownpay_api_key ?? ''}
                          onChange={(e) => setSettings({ ...settings, ownpay_api_key: e.target.value })}
                          className="w-full rounded-xl bg-surface border border-brand-light px-3.5 py-2 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                        />
                      </div>
                      <div>
                        <label className="block font-label text-[11px] text-muted-text mb-1">Default Gateway Slug</label>
                        <input
                          placeholder="Optional slug"
                          value={settings.ownpay_gateway ?? ''}
                          onChange={(e) => setSettings({ ...settings, ownpay_gateway: e.target.value })}
                          className="w-full rounded-xl bg-surface border border-brand-light px-3.5 py-2 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                        />
                      </div>
                      <div>
                        <label className="block font-label text-[11px] text-muted-text mb-1">Webhook Secret</label>
                        <input
                          type="password"
                          placeholder="••••••••••••"
                          value={settings.ownpay_webhook_secret ?? ''}
                          onChange={(e) => setSettings({ ...settings, ownpay_webhook_secret: e.target.value })}
                          className="w-full rounded-xl bg-surface border border-brand-light px-3.5 py-2 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                        />
                      </div>
                    </div>
                  </details>

                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-brand-light">
                    <button
                      type="submit"
                      disabled={savingPay}
                      className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60"
                    >
                      {savingPay ? 'Saving...' : 'Save Payment Settings'}
                    </button>
                    {paySaved && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-label text-emerald-700">
                        <span className="material-symbols-outlined text-[15px]">check_circle</span>
                        {paySaved}
                      </span>
                    )}
                    {payTestMsg && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-label text-emerald-700">
                        <span className="material-symbols-outlined text-[15px]">check_circle</span>
                        {payTestMsg}
                      </span>
                    )}
                    {payTestErr && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-xs font-label text-red-700">
                        <span className="material-symbols-outlined text-[15px]">error</span>
                        {payTestErr}
                      </span>
                    )}
                  </div>
                </form>
              </div>
            )}

            {/* TAB 2: FEES & TAXES */}
            {configTab === 'FEES' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSaved('');
                  setSavingFees(true);
                  try {
                    await apiClient.put('/api/v1/admin/settings', settings);
                    setSaved('Platform fee, delivery & tax settings saved.');
                  } finally {
                    setSavingFees(false);
                  }
                }}
                className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm flex flex-col gap-5"
              >
                <div className="border-b border-brand-light pb-4">
                  <h2 className="font-headline text-headline-sm text-brand-dark">Platform Fee, Delivery &amp; Tax Settings</h2>
                  <p className="text-xs text-muted-text mt-0.5">
                    Changes apply immediately to customer cart billing, checkout totals, and new order settlements.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="p-4 rounded-2xl bg-surface-subtle border border-brand-light">
                    <label className="block font-label text-xs text-brand-dark mb-2">Delivery Fee (per km)</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-label text-sm text-muted-text">₹</span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={delivFeePerKmRs}
                        onChange={(e) => {
                          const paise = Math.max(0, Math.round((Number(e.target.value) || 0) * 100));
                          setSettings({
                            ...settings,
                            delivery_fee_per_km_minor: paise,
                            default_delivery_fee_minor: paise,
                          });
                        }}
                        className="w-full rounded-xl bg-surface border border-brand-light pl-8 pr-3 py-2.5 text-sm font-bold text-brand-dark tabular-nums focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                    <span className="text-[11px] text-muted-text mt-1.5 block">Charged proportionally per km</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-subtle border border-brand-light">
                    <label className="block font-label text-xs text-brand-dark mb-2">Packing Charges</label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-label text-sm text-muted-text">₹</span>
                      <input
                        type="number"
                        step="1"
                        min={0}
                        value={packingChargesRs}
                        onChange={(e) => {
                          const paise = Math.max(0, Math.round((Number(e.target.value) || 0) * 100));
                          setSettings({
                            ...settings,
                            packing_charges_minor: paise,
                          });
                        }}
                        className="w-full rounded-xl bg-surface border border-brand-light pl-8 pr-3 py-2.5 text-sm font-bold text-brand-dark tabular-nums focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                    <span className="text-[11px] text-muted-text mt-1.5 block">Flat charge per order</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-subtle border border-brand-light">
                    <label className="block font-label text-xs text-brand-dark mb-2">Platform Fee</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={100}
                        value={platPct}
                        onChange={(e) => {
                          const bps = Math.max(0, Math.min(10000, Math.round((Number(e.target.value) || 0) * 100)));
                          setSettings({
                            ...settings,
                            platform_fee_bps: bps,
                            platform_fee_minor: 0,
                          });
                        }}
                        className="w-full rounded-xl bg-surface border border-brand-light pl-3.5 pr-8 py-2.5 text-sm font-bold text-brand-dark tabular-nums focus:outline-none focus:border-brand-orange"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-label text-sm text-muted-text">%</span>
                    </div>
                    <span className="text-[11px] text-muted-text mt-1.5 block">Percentage of item subtotal</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-subtle border border-brand-light">
                    <label className="block font-label text-xs text-brand-dark mb-2">Taxes / GST</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.05"
                        min={0}
                        max={100}
                        value={taxPct}
                        onChange={(e) => {
                          const bps = Math.max(0, Math.min(10000, Math.round((Number(e.target.value) || 0) * 100)));
                          setSettings({ ...settings, tax_bps: bps });
                        }}
                        className="w-full rounded-xl bg-surface border border-brand-light pl-3.5 pr-8 py-2.5 text-sm font-bold text-brand-dark tabular-nums focus:outline-none focus:border-brand-orange"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-label text-sm text-muted-text">%</span>
                    </div>
                    <span className="text-[11px] text-muted-text mt-1.5 block">Percentage of item subtotal</span>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-subtle border border-brand-light">
                    <label className="block font-label text-xs text-brand-dark mb-2">Default Commission</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={100}
                        value={commPct}
                        onChange={(e) => {
                          const bps = Math.max(0, Math.min(10000, Math.round((Number(e.target.value) || 0) * 100)));
                          setSettings({ ...settings, default_commission_bps: bps });
                        }}
                        className="w-full rounded-xl bg-surface border border-brand-light pl-3.5 pr-8 py-2.5 text-sm font-bold text-brand-dark tabular-nums focus:outline-none focus:border-brand-orange"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-label text-sm text-muted-text">%</span>
                    </div>
                    <span className="text-[11px] text-muted-text mt-1.5 block">Default restaurant commission</span>
                  </div>
                </div>

                {/* Live Billing Example Preview */}
                <div className="rounded-2xl bg-surface-subtle border border-brand-light p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-label text-[11px] uppercase text-muted-text">Live Checkout Preview</div>
                    <div className="text-xs text-brand-dark mt-0.5">
                      For a <strong>₹500.00</strong> order delivered <strong>2 km</strong> away:
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                    <span>Items: <strong>₹{exItems.toFixed(2)}</strong></span>
                    <span>Packing: <strong>₹{packingChargesRs.toFixed(2)}</strong></span>
                    <span>Delivery: <strong>₹{exDeliv.toFixed(2)}</strong></span>
                    <span>Platform: <strong>₹{exPlat.toFixed(2)}</strong></span>
                    <span>GST: <strong>₹{exTax.toFixed(2)}</strong></span>
                    <span className="px-3 py-1 rounded-full bg-brand-orange/10 text-brand-orange font-bold">
                      Total: ₹{exTotal.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-brand-light">
                  <button
                    type="submit"
                    disabled={savingFees}
                    className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60"
                  >
                    {savingFees ? 'Saving...' : 'Save Fee & Tax Settings'}
                  </button>
                  {saved && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-label text-emerald-700">
                      <span className="material-symbols-outlined text-[15px]">check_circle</span>
                      {saved}
                    </span>
                  )}
                </div>
              </form>
            )}

            {/* TAB 3: COUPONS & PROMOTIONS */}
            {configTab === 'COUPONS' && (
              <div className="flex flex-col gap-5">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setCouponMsg('');
                    setCouponSaving(true);
                    try {
                      const val = Number(couponValue) || 0;
                      const minOrderMinor = Math.max(0, Math.round((Number(couponMinOrder) || 0) * 100));
                      const maxDiscMinor = couponMaxDiscount.trim()
                        ? Math.max(0, Math.round((Number(couponMaxDiscount) || 0) * 100))
                        : undefined;
                      await apiClient.post('/api/v1/admin/coupons', {
                        code: code.trim().toUpperCase(),
                        description: desc.trim(),
                        discount_type: couponType,
                        discount_value: couponType === 'FIXED_MINOR' ? Math.round(val * 100) : Math.round(val),
                        min_order_minor: minOrderMinor,
                        max_discount_minor: maxDiscMinor,
                      });
                      setCode('');
                      setDesc('');
                      setCouponMsg('Coupon created successfully.');
                      await load();
                    } finally {
                      setCouponSaving(false);
                    }
                  }}
                  className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm flex flex-col gap-4"
                >
                  <div className="border-b border-brand-light pb-3">
                    <h2 className="font-headline text-headline-sm text-brand-dark">Create Promotional Coupon</h2>
                    <p className="text-xs text-muted-text mt-0.5">
                      Create fixed rupee (₹) or percentage (%) discount codes usable at customer checkout.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-label text-xs text-brand-dark mb-1">Coupon Code</label>
                      <input
                        placeholder="e.g. WELCOME50"
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        required
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2 text-sm font-mono uppercase focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block font-label text-xs text-brand-dark mb-1">Description</label>
                      <input
                        placeholder="e.g. Flat ₹50 off on orders above ₹200"
                        value={desc}
                        onChange={(e) => setDesc(e.target.value)}
                        required
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2 text-sm focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-xs text-brand-dark mb-1">Discount Type</label>
                      <select
                        value={couponType}
                        onChange={(e) => setCouponType(e.target.value as 'FIXED_MINOR' | 'PERCENTAGE')}
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2 text-sm focus:outline-none focus:border-brand-orange"
                      >
                        <option value="FIXED_MINOR">Fixed Amount (₹)</option>
                        <option value="PERCENTAGE">Percentage (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-label text-xs text-brand-dark mb-1">
                        Discount Value ({couponType === 'FIXED_MINOR' ? '₹' : '%'})
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={couponValue}
                        onChange={(e) => setCouponValue(e.target.value)}
                        required
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2 text-sm tabular-nums focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-xs text-brand-dark mb-1">Min Order Amount (₹)</label>
                      <input
                        type="number"
                        min={0}
                        step="10"
                        value={couponMinOrder}
                        onChange={(e) => setCouponMinOrder(e.target.value)}
                        required
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2 text-sm tabular-nums focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                    {couponType === 'PERCENTAGE' && (
                      <div>
                        <label className="block font-label text-xs text-brand-dark mb-1">Max Discount Cap (₹, optional)</label>
                        <input
                          type="number"
                          min={0}
                          step="10"
                          placeholder="e.g. 100"
                          value={couponMaxDiscount}
                          onChange={(e) => setCouponMaxDiscount(e.target.value)}
                          className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2 text-sm tabular-nums focus:outline-none focus:border-brand-orange"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-brand-light">
                    <button
                      type="submit"
                      disabled={couponSaving}
                      className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60"
                    >
                      {couponSaving ? 'Creating...' : 'Create Coupon'}
                    </button>
                    {couponMsg && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-label text-emerald-700">
                        <span className="material-symbols-outlined text-[15px]">check_circle</span>
                        {couponMsg}
                      </span>
                    )}
                  </div>
                </form>

                <section className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm">
                  <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Active Coupons ({coupons.length})</h2>
                  {coupons.length === 0 ? (
                    <div className="py-8 text-center text-xs text-muted-text">No coupons created yet.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left font-body text-sm">
                        <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
                          <tr>
                            <th className="py-3 px-3">Code</th>
                            <th className="py-3 px-3">Description</th>
                            <th className="py-3 px-3">Discount</th>
                            <th className="py-3 px-3 text-right">Min Order</th>
                            <th className="py-3 px-3 text-center">Used</th>
                            <th className="py-3 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-light/70">
                          {coupons.map((c) => (
                            <tr key={c.id} className="hover:bg-surface-subtle/60 transition-colors">
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className="px-2.5 py-1 rounded-lg bg-brand-orange/10 text-brand-orange font-mono text-xs font-bold">
                                  {c.code}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-xs text-brand-dark">{c.description}</td>
                              <td className="py-3 px-3 text-xs font-bold text-brand-dark whitespace-nowrap">
                                {c.discount_type === 'FIXED_MINOR'
                                  ? formatMoney(c.discount_value)
                                  : `${c.discount_value}%`}
                              </td>
                              <td className="py-3 px-3 text-xs tabular-nums text-right text-muted-text whitespace-nowrap">
                                {formatMoney(c.min_order_minor)}
                              </td>
                              <td className="py-3 px-3 text-xs tabular-nums text-center text-brand-dark whitespace-nowrap">
                                {c.used_count ?? 0}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    c.is_active !== false
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-gray-100 text-muted-text border border-brand-light'
                                  }`}
                                >
                                  {c.is_active !== false ? 'ACTIVE' : 'INACTIVE'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 4: CUSTOMER HOME BANNER (CANVA-STYLE STUDIO) */}
            {configTab === 'HOME_BANNER' && (
              <HomeBannerCanvasEditor
                banner={homeBanner}
                saving={bannerSaving}
                message={bannerMsg}
                error={bannerErr}
                onSave={async (next) => {
                  setBannerMsg('');
                  setBannerErr('');
                  setBannerSaving(true);
                  try {
                    const res = await apiClient.put<HomeBannerConfig>('/api/v1/admin/home-banner', next);
                    if (res.data) {
                      setHomeBanner({
                        ...DEFAULT_HOME_BANNER,
                        ...res.data,
                        subtitle: res.data.subtitle ?? '',
                        badge_text: res.data.badge_text ?? '',
                        image_url: res.data.image_url ?? '',
                      });
                    }
                    setBannerMsg('Canvas saved! Customers will see your live banner on the Home Screen.');
                  } catch (err) {
                    setBannerErr(err instanceof Error ? err.message : 'Failed to save home banner.');
                  } finally {
                    setBannerSaving(false);
                  }
                }}
              />
            )}
          </div>
        );
      })()}

      {mode !== 'config' && (() => {
        const isSettledStatus = (st: string) => ['SETTLED', 'PAID', 'COMPLETED'].includes((st || '').toUpperCase());
        const isPaidPayout = (st: string) => ['PAID', 'COMPLETED', 'SETTLED'].includes((st || '').toUpperCase());

        const totalGross = settlements.reduce((sum, s) => sum + (s.gross_sales_minor || 0), 0);
        const totalCommission = settlements.reduce((sum, s) => sum + (s.commission_minor || 0), 0);
        const pendingSettleRows = settlements.filter((s) => !isSettledStatus(s.status));
        const settledRows = settlements.filter((s) => isSettledStatus(s.status));
        const pendingSettleMinor = pendingSettleRows.reduce((sum, s) => sum + (s.net_payout_minor || 0), 0);
        const settledMinor = settledRows.reduce((sum, s) => sum + (s.net_payout_minor || 0), 0);

        const uniqueRestKey = (s: RestaurantSettlement) => s.restaurant_id || s.restaurant_name || s.id;
        const uniqueAllRestaurantsCount = new Set(settlements.map(uniqueRestKey)).size;
        const uniquePendingRestaurantsCount = new Set(pendingSettleRows.map(uniqueRestKey)).size;
        const uniqueSettledRestaurantsCount = new Set(
          settlements
            .map(uniqueRestKey)
            .filter((k) => !pendingSettleRows.some((ps) => uniqueRestKey(ps) === k))
        ).size;

        const pendingPayoutRows = payouts.filter((p) => !isPaidPayout(p.status));
        const paidPayoutRows = payouts.filter((p) => isPaidPayout(p.status));
        const pendingPayoutMinor = pendingPayoutRows.reduce((sum, p) => sum + (p.amount_minor || 0), 0);
        const paidPayoutMinor = paidPayoutRows.reduce((sum, p) => sum + (p.amount_minor || 0), 0);
        const totalPayoutMinor = payouts.reduce((sum, p) => sum + (p.amount_minor || 0), 0);
        const commPct = totalGross > 0 ? Math.round((totalCommission / totalGross) * 100) : 0;

        const sq = settleQuery.trim().toLowerCase();
        const filteredSettlements = settlements.filter((s) => {
          if (settleFilter === 'PENDING' && isSettledStatus(s.status)) return false;
          if (settleFilter === 'SETTLED' && !isSettledStatus(s.status)) return false;
          if (!sq) return true;
          return (
            (s.restaurant_name || '').toLowerCase().includes(sq) ||
            (s.id || '').toLowerCase().includes(sq) ||
            (s.status || '').toLowerCase().includes(sq)
          );
        });

        const filteredPayouts = payouts.filter((p) => {
          if (payoutFilter === 'PENDING' && isPaidPayout(p.status)) return false;
          if (payoutFilter === 'PAID' && !isPaidPayout(p.status)) return false;
          return true;
        });

        const shortId = (id: string) => (id && id.length > 10 ? `#${id.slice(-8).toUpperCase()}` : id || '—');

        return (
          <div className="flex flex-col gap-5">
            {/* Top Switch Tabs: Restaurants vs Riders */}
            <div className="inline-flex items-center gap-1.5 bg-surface border border-brand-light rounded-2xl p-1.5 w-fit shadow-sm">
              <button
                type="button"
                onClick={() => setFinanceTab('RESTAURANTS')}
                className={`px-4 py-2 rounded-xl font-label text-xs inline-flex items-center gap-2 transition-colors ${
                  financeTab === 'RESTAURANTS'
                    ? 'bg-brand-orange text-on-brand-orange shadow-sm'
                    : 'text-brand-dark hover:bg-surface-subtle'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">storefront</span>
                <span>Restaurants ({uniqueAllRestaurantsCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setFinanceTab('RIDERS')}
                className={`px-4 py-2 rounded-xl font-label text-xs inline-flex items-center gap-2 transition-colors ${
                  financeTab === 'RIDERS'
                    ? 'bg-brand-orange text-on-brand-orange shadow-sm'
                    : 'text-brand-dark hover:bg-surface-subtle'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]">two_wheeler</span>
                <span>Riders ({payouts.length})</span>
              </button>
            </div>

            {financeTab === 'RESTAURANTS' && (
              <>
                {/* Restaurant KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                    <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
                      <span>Gross Sales</span>
                      <span className="material-symbols-outlined text-[18px] text-brand-orange">trending_up</span>
                    </div>
                    <div className="font-headline text-xl font-bold text-brand-dark tabular-nums mt-1.5">
                      {formatMoney(totalGross)}
                    </div>
                    <div className="text-[11px] text-muted-text mt-0.5">
                      {uniqueAllRestaurantsCount} {uniqueAllRestaurantsCount === 1 ? 'restaurant' : 'restaurants'}
                    </div>
                  </div>

                  <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                    <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
                      <span>Commission</span>
                      <span className="material-symbols-outlined text-[18px] text-muted-text">percent</span>
                    </div>
                    <div className="font-headline text-xl font-bold text-brand-dark tabular-nums mt-1.5">
                      {formatMoney(totalCommission)}
                    </div>
                    <div className="text-[11px] text-muted-text mt-0.5">{commPct}% effective rate</div>
                  </div>

                  <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                    <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
                      <span>Pending Payout</span>
                      <span className="material-symbols-outlined text-[18px] text-amber-600">schedule</span>
                    </div>
                    <div className="font-headline text-xl font-bold text-amber-700 tabular-nums mt-1.5">
                      {formatMoney(pendingSettleMinor)}
                    </div>
                    <div className="text-[11px] text-muted-text mt-0.5">
                      {uniquePendingRestaurantsCount} {uniquePendingRestaurantsCount === 1 ? 'restaurant' : 'restaurants'} awaiting
                    </div>
                  </div>

                  <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                    <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
                      <span>Settled Paid</span>
                      <span className="material-symbols-outlined text-[18px] text-emerald-600">verified</span>
                    </div>
                    <div className="font-headline text-xl font-bold text-emerald-700 tabular-nums mt-1.5">
                      {formatMoney(settledMinor)}
                    </div>
                    <div className="text-[11px] text-muted-text mt-0.5">
                      {uniqueSettledRestaurantsCount} {uniqueSettledRestaurantsCount === 1 ? 'restaurant' : 'restaurants'} settled
                    </div>
                  </div>
                </div>

                {/* Restaurant Settlements */}
                <section className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-headline text-headline-sm text-brand-dark">Restaurant Settlements</h2>
                  <p className="text-xs text-muted-text mt-0.5">
                    Review gross sales, platform commissions, and mark partner payouts as settled.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={settleQuery}
                    onChange={(e) => setSettleQuery(e.target.value)}
                    placeholder="Search restaurant or ref..."
                    className="rounded-full bg-surface-subtle border border-brand-light px-3.5 py-1.5 text-xs text-brand-dark w-52 focus:outline-none focus:border-brand-orange"
                  />
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="px-3.5 py-1.5 rounded-full border border-brand-light text-xs font-label text-brand-dark hover:bg-surface-subtle"
                  >
                    Refresh
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mb-4">
                {([
                  { k: 'ALL', label: `All (${uniqueAllRestaurantsCount})` },
                  { k: 'PENDING', label: `Pending (${uniquePendingRestaurantsCount})` },
                  { k: 'SETTLED', label: `Settled (${uniqueSettledRestaurantsCount})` },
                ] as const).map((t) => (
                  <button
                    key={t.k}
                    type="button"
                    onClick={() => setSettleFilter(t.k)}
                    className={`px-3.5 py-1.5 rounded-full font-label text-xs border transition-colors ${
                      settleFilter === t.k
                        ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                        : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-orange/60'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left font-body text-sm">
                  <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
                    <tr>
                      <th className="py-3 px-3">Restaurant</th>
                      <th className="py-3 px-3 text-center">Orders</th>
                      <th className="py-3 px-3 text-right">Total Gross</th>
                      <th className="py-3 px-3 text-right">Total Commission</th>
                      <th className="py-3 px-3 text-right">Total Net Payout</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-light/70">
                    {(() => {
                      const groupedMap = new Map<
                        string,
                        {
                          restaurantId: string;
                          restaurantName: string;
                          count: number;
                          gross: number;
                          commission: number;
                          net: number;
                          pendingIds: string[];
                          pendingNet: number;
                        }
                      >();
                      for (const s of filteredSettlements) {
                        const key = s.restaurant_id || s.restaurant_name || s.id;
                        const existing = groupedMap.get(key) || {
                          restaurantId: key,
                          restaurantName: s.restaurant_name || s.restaurant_id,
                          count: 0,
                          gross: 0,
                          commission: 0,
                          net: 0,
                          pendingIds: [],
                          pendingNet: 0,
                        };
                        existing.count += 1;
                        existing.gross += s.gross_sales_minor || 0;
                        existing.commission += s.commission_minor || 0;
                        existing.net += s.net_payout_minor || 0;
                        if (!isSettledStatus(s.status)) {
                          existing.pendingIds.push(s.id);
                          existing.pendingNet += s.net_payout_minor || 0;
                        }
                        groupedMap.set(key, existing);
                      }
                      const groupedRows = Array.from(groupedMap.values());
                      if (groupedRows.length === 0) {
                        return (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-sm text-muted-text">
                              No restaurant settlements match this filter.
                            </td>
                          </tr>
                        );
                      }
                      return groupedRows.map((g) => {
                        const hasPending = g.pendingIds.length > 0;
                        const isBusy = settlingRestId === g.restaurantId;
                        return (
                          <tr key={g.restaurantId} className="hover:bg-surface-subtle/60 transition-colors">
                            <td className="py-3.5 px-3 font-label text-sm font-bold text-brand-dark whitespace-nowrap">
                              {g.restaurantName}
                            </td>
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs text-brand-dark">
                                {g.count} {g.count === 1 ? 'order' : 'orders'}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-xs tabular-nums text-right text-brand-dark whitespace-nowrap">
                              {formatMoney(g.gross)}
                            </td>
                            <td className="py-3.5 px-3 text-xs tabular-nums text-right text-muted-text whitespace-nowrap">
                              {formatMoney(g.commission)}
                            </td>
                            <td className="py-3.5 px-3 text-sm font-bold tabular-nums text-right text-emerald-700 whitespace-nowrap">
                              {formatMoney(g.net)}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${
                                  hasPending
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {hasPending ? `PENDING (${g.pendingIds.length})` : 'SETTLED'}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              {hasPending ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={async () => {
                                    setSettlingRestId(g.restaurantId);
                                    try {
                                      await Promise.all(
                                        g.pendingIds.map((sid) =>
                                          apiClient.post(`/api/v1/admin/settlements/${sid}/complete`)
                                        )
                                      );
                                      await load();
                                    } finally {
                                      setSettlingRestId(null);
                                    }
                                  }}
                                  className="px-4 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs hover:opacity-95 disabled:opacity-50"
                                >
                                  {isBusy ? 'Settling...' : `Settle All (${formatMoney(g.pendingNet)})`}
                                </button>
                              ) : (
                                <span className="text-[11px] text-emerald-700 font-label">All Paid</span>
                              )}
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </section>
              </>
            )}

            {financeTab === 'RIDERS' && (
              <>
                {/* Rider KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                    <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
                      <span>Total Requests</span>
                      <span className="material-symbols-outlined text-[18px] text-brand-orange">two_wheeler</span>
                    </div>
                    <div className="font-headline text-xl font-bold text-brand-dark tabular-nums mt-1.5">
                      {formatMoney(totalPayoutMinor)}
                    </div>
                    <div className="text-[11px] text-muted-text mt-0.5">{payouts.length} payout requests</div>
                  </div>

                  <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                    <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
                      <span>Pending Payout</span>
                      <span className="material-symbols-outlined text-[18px] text-amber-600">schedule</span>
                    </div>
                    <div className="font-headline text-xl font-bold text-amber-700 tabular-nums mt-1.5">
                      {formatMoney(pendingPayoutMinor)}
                    </div>
                    <div className="text-[11px] text-muted-text mt-0.5">{pendingPayoutRows.length} awaiting</div>
                  </div>

                  <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
                    <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
                      <span>Completed Paid</span>
                      <span className="material-symbols-outlined text-[18px] text-emerald-600">verified</span>
                    </div>
                    <div className="font-headline text-xl font-bold text-emerald-700 tabular-nums mt-1.5">
                      {formatMoney(paidPayoutMinor)}
                    </div>
                    <div className="text-[11px] text-muted-text mt-0.5">{paidPayoutRows.length} completed</div>
                  </div>
                </div>

                {/* Rider Payout Requests */}
                <section className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-headline text-headline-sm text-brand-dark">Rider Payout Requests</h2>
                  <p className="text-xs text-muted-text mt-0.5">
                    Approve and complete withdrawal requests submitted by delivery partners.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {([
                    { k: 'ALL', label: `All (${payouts.length})` },
                    { k: 'PENDING', label: `Pending (${pendingPayoutRows.length})` },
                    { k: 'PAID', label: `Completed (${payouts.length - pendingPayoutRows.length})` },
                  ] as const).map((t) => (
                    <button
                      key={t.k}
                      type="button"
                      onClick={() => setPayoutFilter(t.k)}
                      className={`px-3.5 py-1.5 rounded-full font-label text-xs border transition-colors ${
                        payoutFilter === t.k
                          ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                          : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-orange/60'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredPayouts.length === 0 ? (
                <div className="py-10 text-center flex flex-col items-center gap-2">
                  <span className="w-11 h-11 rounded-full bg-surface-subtle text-muted-text inline-flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">two_wheeler</span>
                  </span>
                  <div className="font-headline text-sm font-bold text-brand-dark mt-1">
                    No rider payout requests
                  </div>
                  <p className="text-xs text-muted-text">
                    When a rider requests a payout, it will appear here for review and settlement.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-body text-sm">
                    <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
                      <tr>
                        <th className="py-3 px-3">Rider</th>
                        <th className="py-3 px-3">Ref</th>
                        <th className="py-3 px-3 text-right">Amount</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-light/70">
                      {filteredPayouts.map((p) => {
                        const paid = isPaidPayout(p.status);
                        return (
                          <tr key={p.id} className="hover:bg-surface-subtle/60 transition-colors">
                            <td className="py-3 px-3 font-label text-xs font-bold text-brand-dark whitespace-nowrap">
                              {p.rider_name || p.rider_id}
                            </td>
                            <td className="py-3 px-3 font-mono text-xs text-muted-text whitespace-nowrap">
                              {shortId(p.id)}
                            </td>
                            <td className="py-3 px-3 text-xs font-bold tabular-nums text-right text-brand-dark whitespace-nowrap">
                              {formatMoney(p.amount_minor)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${
                                  paid
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {!paid ? (
                                <button
                                  type="button"
                                  onClick={() => void apiClient.post(`/api/v1/admin/payouts/${p.id}/complete`).then(load)}
                                  className="px-3.5 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs hover:opacity-95"
                                >
                                  Mark Paid
                                </button>
                              ) : (
                                <span className="text-[11px] text-emerald-700 font-label">Completed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
              </>
            )}
          </div>
        );
      })()}

    </div>
  );
};

export const AdminFinancePage: React.FC = () => <AdminFinanceAndConfigPage mode="finance" />;
export const AdminConfigPage: React.FC = () => <AdminFinanceAndConfigPage mode="config" />;

type AdminSupportTicketRow = SupportTicket & {
  user_full_name?: string;
  user_email?: string;
  user_phone?: string;
  order_number?: string;
  order_status?: string;
  order_total_minor?: number;
  restaurant_name?: string;
};

export const AdminSupportTicketsPage: React.FC = () => {
  const [tickets, setTickets] = useState<AdminSupportTicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL');
  const [selected, setSelected] = useState<AdminSupportTicketRow | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [updating, setUpdating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const tRes = await apiClient.get<AdminSupportTicketRow[]>('/api/v1/admin/support');
      setTickets(tRes.data ?? []);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const updateTicketStatus = async (ticketId: string, status: 'IN_PROGRESS' | 'RESOLVED') => {
    setUpdating(true);
    try {
      await apiClient.put(`/api/v1/admin/support/${ticketId}`, {
        status,
        resolution_note: resolutionNote.trim() || (status === 'RESOLVED' ? 'Resolved by Admin' : 'Under review'),
      });
      await load();
      setSelected(null);
      setResolutionNote('');
    } finally {
      setUpdating(false);
    }
  };

  const filtered = tickets.filter((t) => {
    if (filter === 'ALL') return true;
    if (filter === 'RESOLVED') return t.status === 'RESOLVED' || t.status === 'CLOSED';
    return t.status !== 'RESOLVED' && t.status !== 'CLOSED';
  });

  return (
    <div className="bg-surface border border-brand-light rounded-2xl p-gutter-lg overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="font-headline text-headline-sm text-brand-dark">Support Tickets</h2>
          <p className="text-xs text-muted-text mt-0.5">Review and resolve customer, partner, and rider support requests.</p>
        </div>
        <div className="flex items-center gap-2">
          {(['ALL', 'OPEN', 'RESOLVED'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-full font-label text-xs border transition-colors ${
                filter === k
                  ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                  : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-orange/60'
              }`}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-full border border-brand-light text-xs font-label text-brand-dark hover:bg-surface-subtle"
          >
            Refresh
          </button>
        </div>
      </div>
      <table className="w-full text-left font-body text-body-sm">
        <thead>
          <tr className="border-b border-brand-light text-xs font-label text-muted-text uppercase">
            <th className="py-2.5 pr-4">Subject &amp; Message</th>
            <th className="py-2.5 pr-4">Role</th>
            <th className="py-2.5 pr-4">Status</th>
            <th className="py-2.5">Action</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((t) => (
            <tr key={t.id} className="border-b border-brand-light/70 last:border-b-0">
              <td className="py-3 pr-4">
                <strong className="text-brand-dark">{t.subject}</strong>
                <div className="text-xs text-muted-text mt-0.5 line-clamp-1">{t.message}</div>
              </td>
              <td className="py-3 pr-4 text-xs">{t.user_role}</td>
              <td className="py-3 pr-4">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-label border ${
                    t.status === 'RESOLVED' || t.status === 'CLOSED'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-brand-orange/10 text-brand-orange border-brand-orange/25'
                  }`}
                >
                  {t.status}
                </span>
              </td>
              <td className="py-3">
                <div className="flex items-center gap-2">
                  {t.status !== 'RESOLVED' && t.status !== 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() =>
                        void apiClient
                          .put(`/api/v1/admin/support/${t.id}`, { status: 'RESOLVED', resolution_note: 'Resolved by Admin' })
                          .then(load)
                      }
                      className="px-3 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm hover:opacity-95"
                    >
                      Resolve
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(t);
                      setResolutionNote(t.resolution_note || '');
                    }}
                    className="px-3 py-1 rounded-full border border-brand-light bg-surface-subtle text-brand-dark font-label text-label-sm hover:border-brand-orange hover:text-brand-orange transition-colors"
                  >
                    Open
                  </button>
                </div>
              </td>
            </tr>
          ))}
          {!loading && filtered.length === 0 && (
            <tr>
              <td colSpan={4} className="py-8 text-center text-muted-text">
                No support tickets found.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Ticket Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-brand-dark/45 flex items-center justify-center p-4"
          onClick={() => setSelected(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-xl bg-brand-white rounded-2xl border border-brand-light shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-brand-light flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-headline text-lg font-bold text-brand-dark">{selected.subject}</h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-label border ${
                      selected.status === 'RESOLVED' || selected.status === 'CLOSED'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-brand-orange/10 text-brand-orange border-brand-orange/25'
                    }`}
                  >
                    {selected.status}
                  </span>
                </div>
                <div className="text-xs text-muted-text mt-1">
                  Ticket #{selected.id.slice(-8).toUpperCase()} · {new Date(selected.created_at).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close ticket details"
                className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex flex-col gap-5">
              {/* Customer Info */}
              <div className="rounded-xl border border-brand-light bg-surface-subtle p-4">
                <div className="text-[11px] font-label uppercase tracking-wider text-muted-text mb-2">Customer Info</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-muted-text block">Name</span>
                    <strong className="text-brand-dark text-sm">{selected.user_full_name || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-muted-text block">Role</span>
                    <strong className="text-brand-dark">{selected.user_role}</strong>
                  </div>
                  <div>
                    <span className="text-muted-text block">Email</span>
                    <strong className="text-brand-dark break-all">{selected.user_email || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-muted-text block">Phone</span>
                    <strong className="text-brand-dark">{selected.user_phone || 'Not provided'}</strong>
                  </div>
                </div>
              </div>

              {/* Linked Order Info */}
              {selected.order_id && (
                <div className="rounded-xl border border-brand-light bg-surface-subtle p-4">
                  <div className="text-[11px] font-label uppercase tracking-wider text-muted-text mb-2">Linked Order</div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-muted-text block">Order Number</span>
                      <strong className="font-mono text-brand-dark">
                        {selected.order_number || selected.order_id.slice(-8).toUpperCase()}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-text block">Restaurant</span>
                      <strong className="text-brand-dark">{selected.restaurant_name || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-muted-text block">Amount</span>
                      <strong className="text-brand-dark tabular-nums">
                        {typeof selected.order_total_minor === 'number' ? formatMoney(selected.order_total_minor) : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-muted-text block">Order Status</span>
                      <strong className="text-brand-dark">{selected.order_status || '—'}</strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Full Issue Details */}
              <div>
                <div className="text-[11px] font-label uppercase tracking-wider text-muted-text mb-1.5">Full Issue Details</div>
                <div className="rounded-xl border border-brand-light bg-brand-white p-4 text-sm text-brand-dark whitespace-pre-wrap leading-relaxed">
                  {selected.message}
                </div>
              </div>

              {/* Resolution Note */}
              <div>
                <label className="block text-[11px] font-label uppercase tracking-wider text-muted-text mb-1.5">
                  Admin Resolution Note
                </label>
                <textarea
                  rows={2}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="Write a resolution note..."
                  className="w-full rounded-xl border border-brand-light bg-surface-subtle px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-brand-light bg-surface-subtle flex items-center justify-end gap-2.5">
              {selected.status !== 'RESOLVED' && selected.status !== 'CLOSED' && (
                <>
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void updateTicketStatus(selected.id, 'IN_PROGRESS')}
                    className="px-4 py-2 rounded-full border border-brand-light bg-brand-white text-brand-dark font-label text-xs hover:bg-surface-subtle disabled:opacity-50"
                  >
                    Mark In Progress
                  </button>
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void updateTicketStatus(selected.id, 'RESOLVED')}
                    className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs hover:opacity-95 disabled:opacity-50"
                  >
                    {updating ? 'Saving...' : 'Resolve Ticket'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-full border border-brand-light bg-brand-white text-brand-dark font-label text-xs hover:bg-surface-subtle"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminAuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const lRes = await apiClient.get<AuditLog[]>('/api/v1/admin/audit-logs');
      setLogs(lRes.data ?? []);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? logs.filter(
        (l) =>
          l.action.toLowerCase().includes(q) ||
          l.entity_type.toLowerCase().includes(q) ||
          l.entity_id.toLowerCase().includes(q) ||
          l.actor_role.toLowerCase().includes(q)
      )
    : logs;

  return (
    <div className="bg-surface border border-brand-light rounded-2xl p-gutter-lg overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="font-headline text-headline-sm text-brand-dark">Audit Logs</h2>
          <p className="text-xs text-muted-text mt-0.5">Complete security and admin action history across DECuise.</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter action, entity, role..."
            className="rounded-full bg-surface-subtle border border-brand-light px-3.5 py-1.5 text-xs text-brand-dark focus:outline-none focus:border-brand-orange"
          />
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1.5 rounded-full border border-brand-light text-xs font-label text-brand-dark hover:bg-surface-subtle"
          >
            Refresh
          </button>
        </div>
      </div>
      <table className="w-full text-left font-body text-body-sm">
        <thead>
          <tr className="border-b border-brand-light text-xs font-label text-muted-text uppercase">
            <th className="py-2.5 pr-4">Action</th>
            <th className="py-2.5 pr-4">Entity</th>
            <th className="py-2.5 pr-4">Actor Role</th>
            <th className="py-2.5">Timestamp</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((l) => (
            <tr key={l.id} className="border-b border-brand-light/70 last:border-b-0">
              <td className="py-3 pr-4 font-mono text-xs text-brand-dark">{l.action}</td>
              <td className="py-3 pr-4 text-xs">
                {l.entity_type} ({l.entity_id})
              </td>
              <td className="py-3 pr-4 text-xs">{l.actor_role}</td>
              <td className="py-3 text-xs text-muted-text whitespace-nowrap">
                {new Date(l.created_at).toLocaleString()}
              </td>
            </tr>
          ))}
          {!loading && filtered.length === 0 && (
            <tr>
              <td colSpan={4} className="py-8 text-center text-muted-text">
                No audit logs found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

interface AdminCustomerRow {
  id: string;
  email: string;
  phone?: string | null;
  full_name: string;
  status: string;
  email_verified?: number | boolean;
  created_at?: string;
}

type CustomerFilterTab = 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'VERIFIED' | 'UNVERIFIED';
type CustomerSortKey = 'NEWEST' | 'SPEND' | 'ORDERS' | 'NAME';

export const AdminCustomersPage: React.FC = () => {
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<CustomerFilterTab>('ALL');
  const [sortBy, setSortBy] = useState<CustomerSortKey>('NEWEST');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ customer: AdminCustomerRow; nextStatus: 'ACTIVE' | 'SUSPENDED' } | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const showToast = (tone: 'success' | 'error', text: string) => {
    setToast({ tone, text });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3500);
  };

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const [cRes, oRes, tRes] = await Promise.allSettled([
        apiClient.get<AdminCustomerRow[]>('/api/v1/admin/customers'),
        apiClient.get<Order[]>('/api/v1/orders'),
        apiClient.get<SupportTicket[]>('/api/v1/admin/support'),
      ]);

      if (cRes.status === 'rejected') {
        throw cRes.reason;
      }

      setCustomers(cRes.value.data ?? []);
      if (oRes.status === 'fulfilled') setOrders(oRes.value.data ?? []);
      if (tRes.status === 'fulfilled') setTickets(tRes.value.data ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load customer accounts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const metricsByCustomer = useMemo(() => {
    const map = new Map<
      string,
      {
        orders: Order[];
        deliveredCount: number;
        cancelledCount: number;
        spendMinor: number;
        lastOrderAt: string | null;
        tickets: SupportTicket[];
        openTickets: number;
      }
    >();

    const ensure = (uid: string) => {
      let entry = map.get(uid);
      if (!entry) {
        entry = {
          orders: [],
          deliveredCount: 0,
          cancelledCount: 0,
          spendMinor: 0,
          lastOrderAt: null,
          tickets: [],
          openTickets: 0,
        };
        map.set(uid, entry);
      }
      return entry;
    };

    for (const o of orders) {
      if (!o.customer_id) continue;
      const e = ensure(o.customer_id);
      e.orders.push(o);
      if (o.status === 'DELIVERED') e.deliveredCount += 1;
      if (o.status === 'CANCELLED') e.cancelledCount += 1;
      if (o.status !== 'CANCELLED') e.spendMinor += Number(o.total_minor || 0);
      if (!e.lastOrderAt || (o.created_at && o.created_at > e.lastOrderAt)) {
        e.lastOrderAt = o.created_at || e.lastOrderAt;
      }
    }

    for (const t of tickets) {
      if (!t.user_id) continue;
      const e = ensure(t.user_id);
      e.tickets.push(t);
      if (t.status === 'OPEN' || t.status === 'IN_PROGRESS') e.openTickets += 1;
    }

    return map;
  }, [orders, tickets]);

  const isVerified = (c: AdminCustomerRow) =>
    c.email_verified === true || c.email_verified === 1 || String(c.email_verified) === '1';

  const summary = useMemo(() => {
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    let active = 0;
    let suspended = 0;
    let verified = 0;
    let newLast7d = 0;
    let totalSpendMinor = 0;
    let orderingCustomers = 0;

    for (const c of customers) {
      const st = String(c.status || 'ACTIVE').toUpperCase();
      if (st === 'ACTIVE') active += 1;
      if (st === 'SUSPENDED') suspended += 1;
      if (isVerified(c)) verified += 1;
      if (c.created_at) {
        const ts = Date.parse(c.created_at);
        if (!Number.isNaN(ts) && nowMs - ts <= sevenDaysMs) newLast7d += 1;
      }
      const m = metricsByCustomer.get(c.id);
      if (m && m.orders.length > 0) {
        orderingCustomers += 1;
        totalSpendMinor += m.spendMinor;
      }
    }

    return {
      total: customers.length,
      active,
      suspended,
      verified,
      unverified: Math.max(0, customers.length - verified),
      newLast7d,
      totalSpendMinor,
      orderingCustomers,
    };
  }, [customers, metricsByCustomer]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = customers.filter((c) => {
      const st = String(c.status || 'ACTIVE').toUpperCase();
      if (filterTab === 'ACTIVE' && st !== 'ACTIVE') return false;
      if (filterTab === 'SUSPENDED' && st !== 'SUSPENDED') return false;
      if (filterTab === 'VERIFIED' && !isVerified(c)) return false;
      if (filterTab === 'UNVERIFIED' && isVerified(c)) return false;
      if (!q) return true;
      return (
        (c.full_name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.id || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'NAME') {
        return (a.full_name || '').localeCompare(b.full_name || '');
      }
      if (sortBy === 'SPEND') {
        const sa = metricsByCustomer.get(a.id)?.spendMinor ?? 0;
        const sb = metricsByCustomer.get(b.id)?.spendMinor ?? 0;
        return sb - sa;
      }
      if (sortBy === 'ORDERS') {
        const oa = metricsByCustomer.get(a.id)?.orders.length ?? 0;
        const ob = metricsByCustomer.get(b.id)?.orders.length ?? 0;
        return ob - oa;
      }
      return (b.created_at || '').localeCompare(a.created_at || '');
    });
  }, [customers, filterTab, searchQuery, sortBy, metricsByCustomer]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) ?? null,
    [customers, selectedId]
  );

  const executeStatusChange = async () => {
    if (!confirmTarget) return;
    const { customer, nextStatus } = confirmTarget;
    setUpdatingId(customer.id);
    try {
      await apiClient.put(`/api/v1/admin/customers/${customer.id}`, { status: nextStatus });
      setCustomers((prev) =>
        prev.map((c) => (c.id === customer.id ? { ...c, status: nextStatus } : c))
      );
      setConfirmTarget(null);
      showToast(
        'success',
        nextStatus === 'SUSPENDED'
          ? `${customer.full_name || customer.email} has been suspended.`
          : `${customer.full_name || customer.email} has been reactivated.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to update customer status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => showToast('success', `${label} copied to clipboard.`),
      () => {}
    );
  };

  const exportCsv = () => {
    const header = ['Customer ID', 'Full Name', 'Email', 'Phone', 'Status', 'Email Verified', 'Orders', 'Delivered', 'Lifetime Spend (INR)', 'Joined'];
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = filteredCustomers.map((c) => {
      const m = metricsByCustomer.get(c.id);
      const spendInr = ((m?.spendMinor ?? 0) / 100).toFixed(2);
      return [
        c.id,
        c.full_name || '',
        c.email || '',
        c.phone || '',
        String(c.status || 'ACTIVE').toUpperCase(),
        isVerified(c) ? 'Yes' : 'No',
        m?.orders.length ?? 0,
        m?.deliveredCount ?? 0,
        spendInr,
        c.created_at || '',
      ]
        .map(escape)
        .join(',');
    });
    const csv = [header.map(escape).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `decuise-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', `Exported ${filteredCustomers.length} customer record${filteredCustomers.length === 1 ? '' : 's'}.`);
  };

  const getInitials = (name?: string, email?: string) => {
    const source = (name || email || 'C').trim();
    const parts = source.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return source.slice(0, 2).toUpperCase();
  };

  const formatJoinedDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const formatRelativeDays = (iso?: string) => {
    if (!iso) return '';
    const ts = Date.parse(iso);
    if (Number.isNaN(ts)) return '';
    const diffDays = Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000));
    if (diffDays <= 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 30) return `${diffDays}d ago`;
    return `${Math.floor(diffDays / 30)}mo ago`;
  };

  const statusPillClass = (status: string) => {
    switch (status.toUpperCase()) {
      case 'ACTIVE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'SUSPENDED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'PENDING':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200';
    }
  };

  const filterTabs: Array<{ key: CustomerFilterTab; label: string; count: number }> = [
    { key: 'ALL', label: 'All', count: summary.total },
    { key: 'ACTIVE', label: 'Active', count: summary.active },
    { key: 'SUSPENDED', label: 'Suspended', count: summary.suspended },
    { key: 'VERIFIED', label: 'Verified', count: summary.verified },
    ...(summary.unverified > 0
      ? [{ key: 'UNVERIFIED' as CustomerFilterTab, label: 'Unverified', count: summary.unverified }]
      : []),
  ];

  const selectedMetrics = selectedCustomer ? metricsByCustomer.get(selectedCustomer.id) : undefined;

  return (
    <div className="flex flex-col gap-5">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Total Customers
            </span>
            <span className="w-8 h-8 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">group</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-dark mt-2 tabular-nums">
            {loading ? '—' : summary.total}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {loading ? 'Loading…' : `+${summary.newLast7d} joined last 7 days`}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Active Accounts
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 mt-2 tabular-nums">
            {loading ? '—' : summary.active}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {loading || summary.total === 0
              ? 'Ready to order'
              : `${Math.round((summary.active / summary.total) * 100)}% of all accounts`}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Email Verified
            </span>
            <span className="w-8 h-8 rounded-xl bg-purple-tint text-brand-purple inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">verified_user</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-dark mt-2 tabular-nums">
            {loading ? '—' : summary.verified}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {loading ? '—' : `${summary.unverified} pending verification`}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Suspended
            </span>
            <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">block</span>
            </span>
          </div>
          <div
            className={`font-display text-2xl font-bold mt-2 tabular-nums ${
              summary.suspended > 0 ? 'text-rose-700' : 'text-brand-dark'
            }`}
          >
            {loading ? '—' : summary.suspended}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {summary.suspended > 0 ? 'Restricted from ordering' : 'All accounts in good standing'}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Customer GMV
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">payments</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-dark mt-2 tabular-nums">
            {loading ? '—' : formatMoney(summary.totalSpendMinor)}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {loading
              ? '—'
              : `${summary.orderingCustomers} ordering customer${summary.orderingCustomers === 1 ? '' : 's'}`}
          </div>
        </div>
      </div>

      {/* Main Directory Card */}
      <div className="bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden">
        {/* Directory Header & Controls */}
        <div className="p-5 border-b border-brand-light flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-headline-sm text-brand-dark">Customer Directory</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] font-semibold text-muted-text tabular-nums">
                  {filteredCustomers.length} {filteredCustomers.length === 1 ? 'account' : 'accounts'}
                </span>
              </div>
              <p className="font-body text-xs text-muted-text mt-0.5">
                Monitor verified DECuise customer accounts, lifetime order activity, and access status.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={refreshing || loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-xs font-semibold text-brand-dark transition-colors disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-[16px] ${refreshing ? 'animate-spin' : ''}`}>
                  refresh
                </span>
                Refresh
              </button>
              <button
                type="button"
                onClick={exportCsv}
                disabled={loading || filteredCustomers.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-dark hover:bg-brand-dark/90 text-white font-label text-xs font-semibold transition-colors disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                Export CSV
              </button>
            </div>
          </div>

          {/* Search, Filter Pills & Sort */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {filterTabs.map((tab) => {
                const active = filterTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold transition-all ${
                      active
                        ? 'bg-brand-orange text-white shadow-xs'
                        : 'bg-surface-subtle text-muted-text border border-brand-light hover:text-brand-dark hover:border-brand-dark/30'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 rounded-full tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-surface text-muted-text'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative sm:w-72">
                <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, email, phone, or ID…"
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-surface-subtle border border-brand-light text-xs text-brand-dark placeholder:text-muted-text focus:bg-surface focus:border-brand-orange focus:ring-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              <select
                aria-label="Sort customers"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as CustomerSortKey)}
                className="rounded-xl bg-surface-subtle border border-brand-light px-3 py-2 text-xs font-label font-semibold text-brand-dark focus:border-brand-orange focus:ring-0"
              >
                <option value="NEWEST">Sort: Newest Joined</option>
                <option value="SPEND">Sort: Highest Spend</option>
                <option value="ORDERS">Sort: Most Orders</option>
                <option value="NAME">Sort: Name (A–Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Error State */}
        {errorMsg && (
          <div className="m-5 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-rose-800 text-xs font-medium">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void load(false)}
              className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-label text-xs font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Table Body */}
        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-body-sm border-collapse">
            <thead className="bg-surface-subtle/80 border-b border-brand-light font-label text-[11px] font-bold text-muted-text uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-5">Customer</th>
                <th className="py-3.5 px-4">Contact</th>
                <th className="py-3.5 px-4">Orders &amp; Spend</th>
                <th className="py-3.5 px-4">Joined</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-light/70">
              {loading ? (
                [1, 2, 3, 4].map((k) => (
                  <tr key={k} className="animate-pulse">
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-surface-subtle" />
                        <div className="space-y-1.5">
                          <div className="h-3.5 w-32 rounded bg-surface-subtle" />
                          <div className="h-2.5 w-24 rounded bg-surface-subtle" />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-44 rounded bg-surface-subtle" />
                        <div className="h-2.5 w-24 rounded bg-surface-subtle" />
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-24 rounded bg-surface-subtle" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-4 w-20 rounded bg-surface-subtle" />
                    </td>
                    <td className="py-4 px-4">
                      <div className="h-6 w-16 rounded-full bg-surface-subtle" />
                    </td>
                    <td className="py-4 px-5 text-right">
                      <div className="h-8 w-28 rounded-full bg-surface-subtle ml-auto" />
                    </td>
                  </tr>
                ))
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 px-6 text-center">
                    <div className="flex flex-col items-center gap-2.5">
                      <span className="w-12 h-12 rounded-2xl bg-surface-subtle text-muted-text inline-flex items-center justify-center">
                        <span className="material-symbols-outlined text-[26px]">
                          {customers.length === 0 ? 'group_off' : 'search_off'}
                        </span>
                      </span>
                      <div className="font-headline text-base font-bold text-brand-dark">
                        {customers.length === 0 ? 'No customer accounts yet' : 'No matching customers'}
                      </div>
                      <p className="font-body text-xs text-muted-text max-w-xs">
                        {customers.length === 0
                          ? 'When customers sign up on the DECuise Customer app, their accounts will appear here automatically.'
                          : 'Try adjusting your search query or switching the status filter.'}
                      </p>
                      {customers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setFilterTab('ALL');
                          }}
                          className="mt-1 px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark hover:border-brand-dark"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => {
                  const st = String(c.status || 'ACTIVE').toUpperCase();
                  const verified = isVerified(c);
                  const m = metricsByCustomer.get(c.id);
                  const orderCount = m?.orders.length ?? 0;
                  const deliveredCount = m?.deliveredCount ?? 0;
                  const spendMinor = m?.spendMinor ?? 0;
                  const openTickets = m?.openTickets ?? 0;
                  const busy = updatingId === c.id;

                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedId(c.id)}
                      className="hover:bg-surface-subtle/60 transition-colors cursor-pointer group"
                    >
                      {/* Customer Identity */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#FA2F01] to-[#FF7A45] text-white font-display text-xs font-bold inline-flex items-center justify-center shrink-0 shadow-xs">
                            {getInitials(c.full_name, c.email)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-headline text-[14px] font-bold text-brand-dark group-hover:text-brand-orange transition-colors truncate">
                              {c.full_name || 'Unnamed Customer'}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="font-mono text-[11px] text-muted-text">
                                {c.id.length > 18 ? `${c.id.slice(0, 14)}…` : c.id}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyText(c.id, 'Customer ID');
                                }}
                                title="Copy Customer ID"
                                className="text-muted-text/70 hover:text-brand-orange transition-colors"
                              >
                                <span className="material-symbols-outlined text-[13px]">content_copy</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact & Verification */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 min-w-[210px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-body text-[13px] text-brand-dark truncate max-w-[220px]">
                              {c.email}
                            </span>
                            {verified ? (
                              <span
                                title="Email verified"
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 font-label text-[10px] font-bold shrink-0"
                              >
                                <span className="material-symbols-outlined text-[11px]">verified</span>
                                Verified
                              </span>
                            ) : (
                              <span
                                title="Email not verified yet"
                                className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-700 font-label text-[10px] font-semibold shrink-0"
                              >
                                Unverified
                              </span>
                            )}
                          </div>
                          <div className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-text">
                            <span className="material-symbols-outlined text-[13px]">call</span>
                            <span>{c.phone && c.phone.trim() ? c.phone : 'No phone added'}</span>
                          </div>
                        </div>
                      </td>

                      {/* Orders & Spend */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-0.5 min-w-[140px]">
                          <span className="font-headline text-[14px] font-bold text-brand-dark tabular-nums">
                            {formatMoney(spendMinor)}
                          </span>
                          <div className="flex items-center gap-1.5 text-[11px] text-muted-text">
                            <span>
                              {orderCount === 0
                                ? 'No orders yet'
                                : `${orderCount} order${orderCount === 1 ? '' : 's'} · ${deliveredCount} delivered`}
                            </span>
                            {openTickets > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-label text-[10px] font-bold">
                                {openTickets} ticket{openTickets === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Joined Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-body text-[13px] text-brand-dark">{formatJoinedDate(c.created_at)}</div>
                        {c.created_at && (
                          <div className="font-label text-[11px] text-muted-text">{formatRelativeDays(c.created_at)}</div>
                        )}
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-label text-[11px] font-bold ${statusPillClass(
                            st
                          )}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              st === 'ACTIVE'
                                ? 'bg-emerald-500'
                                : st === 'SUSPENDED'
                                  ? 'bg-rose-500'
                                  : 'bg-amber-500'
                            }`}
                          />
                          {st === 'ACTIVE' ? 'Active' : st === 'SUSPENDED' ? 'Suspended' : st}
                        </span>
                      </td>

                      {/* Row Actions */}
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center justify-end gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedId(c.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-xs font-semibold text-brand-dark transition-colors"
                          >
                            <span className="material-symbols-outlined text-[15px]">visibility</span>
                            Details
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              setConfirmTarget({
                                customer: c,
                                nextStatus: st === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border font-label text-xs font-bold transition-colors disabled:opacity-50 ${
                              st === 'ACTIVE'
                                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              {st === 'ACTIVE' ? 'block' : 'check_circle'}
                            </span>
                            {st === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer 360° Detail Slide-Over Drawer */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex justify-end"
          onClick={() => setSelectedId(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Customer profile details"
        >
          <div
            className="w-full max-w-lg bg-surface h-full shadow-2xl border-l border-brand-light flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="p-5 border-b border-brand-light bg-brand-white flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FA2F01] to-[#FF7A45] text-white font-display text-base font-bold inline-flex items-center justify-center shrink-0 shadow-sm">
                  {getInitials(selectedCustomer.full_name, selectedCustomer.email)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-headline text-lg font-bold text-brand-dark truncate">
                      {selectedCustomer.full_name || 'Unnamed Customer'}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-label text-[10px] font-bold ${statusPillClass(
                        String(selectedCustomer.status || 'ACTIVE')
                      )}`}
                    >
                      {String(selectedCustomer.status || 'ACTIVE')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-mono text-[11px] text-muted-text truncate">{selectedCustomer.id}</span>
                    <button
                      type="button"
                      onClick={() => copyText(selectedCustomer.id, 'Customer ID')}
                      className="text-muted-text hover:text-brand-orange"
                      title="Copy ID"
                    >
                      <span className="material-symbols-outlined text-[14px]">content_copy</span>
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close customer details"
                className="w-9 h-9 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0"
              >
                <span className="material-symbols-outlined text-[19px]">close</span>
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-5">
              {/* 4 Mini Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-brand-white border border-brand-light p-3">
                  <div className="font-label text-[10px] uppercase text-muted-text">Orders</div>
                  <div className="font-display text-lg font-bold text-brand-dark mt-0.5 tabular-nums">
                    {selectedMetrics?.orders.length ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-brand-white border border-brand-light p-3">
                  <div className="font-label text-[10px] uppercase text-muted-text">Delivered</div>
                  <div className="font-display text-lg font-bold text-emerald-700 mt-0.5 tabular-nums">
                    {selectedMetrics?.deliveredCount ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-brand-white border border-brand-light p-3">
                  <div className="font-label text-[10px] uppercase text-muted-text">Total Spend</div>
                  <div className="font-display text-lg font-bold text-brand-dark mt-0.5 tabular-nums">
                    {formatMoney(selectedMetrics?.spendMinor ?? 0)}
                  </div>
                </div>
                <div className="rounded-xl bg-brand-white border border-brand-light p-3">
                  <div className="font-label text-[10px] uppercase text-muted-text">Tickets</div>
                  <div className="font-display text-lg font-bold text-brand-dark mt-0.5 tabular-nums">
                    {selectedMetrics?.tickets.length ?? 0}
                  </div>
                </div>
              </div>

              {/* Account Profile Details */}
              <section className="rounded-2xl bg-brand-white border border-brand-light p-4 flex flex-col gap-3">
                <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
                  Account Information
                </h4>
                <div className="grid grid-cols-1 gap-2.5 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-text">Email</span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <a
                        href={`mailto:${selectedCustomer.email}`}
                        className="font-medium text-brand-dark hover:text-brand-orange truncate"
                      >
                        {selectedCustomer.email}
                      </a>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-label font-bold ${
                          isVerified(selectedCustomer)
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {isVerified(selectedCustomer) ? 'Verified' : 'Unverified'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-text">Phone</span>
                    <span className="font-mono text-brand-dark">
                      {selectedCustomer.phone && selectedCustomer.phone.trim() ? selectedCustomer.phone : 'Not provided'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-text">Portal Role</span>
                    <span className="px-2 py-0.5 rounded-full bg-orange-tint text-brand-orange font-label text-[10px] font-bold">
                      CUSTOMER (Firebase Auth)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-muted-text">Joined</span>
                    <span className="text-brand-dark">
                      {selectedCustomer.created_at
                        ? new Date(selectedCustomer.created_at).toLocaleString('en-IN')
                        : '—'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Recent Orders */}
              <section className="rounded-2xl bg-brand-white border border-brand-light p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
                    Order History ({selectedMetrics?.orders.length ?? 0})
                  </h4>
                </div>
                {!selectedMetrics || selectedMetrics.orders.length === 0 ? (
                  <p className="text-xs text-muted-text py-3 text-center bg-surface-subtle rounded-xl">
                    This customer has not placed any orders yet.
                  </p>
                ) : (
                  <div className="flex flex-col divide-y divide-brand-light/70">
                    {selectedMetrics.orders.slice(0, 8).map((ord) => (
                      <div key={ord.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-brand-dark">{ord.order_number}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-label font-bold ${
                                ord.status === 'DELIVERED'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : ord.status === 'CANCELLED'
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-orange-tint text-brand-orange'
                              }`}
                            >
                              {ord.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-text truncate mt-0.5">
                            {ord.restaurant_name || 'Restaurant'} · {formatJoinedDate(ord.created_at)}
                          </div>
                        </div>
                        <span className="font-headline text-xs font-bold text-brand-dark tabular-nums shrink-0">
                          {formatMoney(ord.total_minor)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Support Tickets */}
              {selectedMetrics && selectedMetrics.tickets.length > 0 && (
                <section className="rounded-2xl bg-brand-white border border-brand-light p-4 flex flex-col gap-2.5">
                  <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
                    Support Tickets ({selectedMetrics.tickets.length})
                  </h4>
                  <div className="flex flex-col divide-y divide-brand-light/70">
                    {selectedMetrics.tickets.slice(0, 5).map((tk) => (
                      <div key={tk.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-brand-dark truncate">{tk.subject}</div>
                          <div className="text-[11px] text-muted-text">{formatJoinedDate(tk.created_at)}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-surface-subtle border border-brand-light font-label text-[10px] font-bold text-brand-dark shrink-0">
                          {tk.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Drawer Action Footer */}
            <div className="p-4 border-t border-brand-light bg-brand-white flex items-center justify-between gap-3">
              <span className="text-[11px] text-muted-text">
                {String(selectedCustomer.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
                  ? 'Suspending blocks ordering & API access.'
                  : 'Reactivating restores full customer access.'}
              </span>
              <button
                type="button"
                disabled={updatingId === selectedCustomer.id}
                onClick={() =>
                  setConfirmTarget({
                    customer: selectedCustomer,
                    nextStatus:
                      String(selectedCustomer.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
                        ? 'SUSPENDED'
                        : 'ACTIVE',
                  })
                }
                className={`px-5 py-2.5 rounded-full font-label text-xs font-bold shrink-0 transition-colors disabled:opacity-50 ${
                  String(selectedCustomer.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {String(selectedCustomer.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
                  ? 'Suspend Account'
                  : 'Reactivate Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend / Activate Confirmation Modal */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !updatingId && setConfirmTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-surface w-full max-w-sm rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span
                className={`w-11 h-11 rounded-full inline-flex items-center justify-center shrink-0 ${
                  confirmTarget.nextStatus === 'SUSPENDED'
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-emerald-50 text-emerald-600'
                }`}
              >
                <span className="material-symbols-outlined text-[24px]">
                  {confirmTarget.nextStatus === 'SUSPENDED' ? 'block' : 'check_circle'}
                </span>
              </span>
              <div className="min-w-0">
                <h3 className="font-headline text-base font-bold text-brand-dark">
                  {confirmTarget.nextStatus === 'SUSPENDED' ? 'Suspend Customer Account?' : 'Reactivate Customer Account?'}
                </h3>
                <p className="font-body text-xs text-muted-text mt-1 leading-relaxed">
                  {confirmTarget.nextStatus === 'SUSPENDED' ? (
                    <>
                      <strong className="text-brand-dark">{confirmTarget.customer.full_name}</strong> ({confirmTarget.customer.email}) will immediately lose access to place orders or sign in to the Customer portal.
                    </>
                  ) : (
                    <>
                      <strong className="text-brand-dark">{confirmTarget.customer.full_name}</strong> ({confirmTarget.customer.email}) will regain full access to the Customer portal.
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(updatingId)}
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(updatingId)}
                onClick={() => void executeStatusChange()}
                className={`px-5 py-2 rounded-full font-label text-xs font-bold text-white transition-colors disabled:opacity-60 ${
                  confirmTarget.nextStatus === 'SUSPENDED'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {updatingId
                  ? 'Updating…'
                  : confirmTarget.nextStatus === 'SUSPENDED'
                    ? 'Yes, Suspend'
                    : 'Yes, Activate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[70]" role="status" aria-live="polite">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-xs font-label font-semibold ${
              toast.tone === 'success'
                ? 'bg-brand-dark text-white border-white/10'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">
              {toast.tone === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{toast.text}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminAssignmentsPage: React.FC = () => {
  const [assignments, setAssignments] = useState<Array<Record<string, unknown>>>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<Array<Record<string, unknown>>>([]);
  const [selectedRider, setSelectedRider] = useState<Record<string, string>>({});

  const load = async () => {
    const [aRes, oRes, rRes] = await Promise.all([
      apiClient.get<Array<Record<string, unknown>>>('/api/v1/admin/assignments'),
      apiClient.get<Order[]>('/api/v1/orders'),
      apiClient.get<Array<Record<string, unknown>>>('/api/v1/admin/riders'),
    ]);
    setAssignments(aRes.data ?? []);
    setOrders(oRes.data ?? []);
    setRiders(rRes.data ?? []);
  };
  useEffect(() => { void load(); }, []);

  const assignRider = async (orderId: string) => {
    const riderId = selectedRider[orderId] || String(riders[0]?.id || '');
    if (!riderId) return;
    await apiClient.post(`/api/v1/admin/orders/${orderId}/assign-rider`, { rider_id: riderId });
    await load();
  };

  const readyOrders = orders.filter((o) => o.status === 'READY_FOR_PICKUP' || o.status === 'CONFIRMED' || o.status === 'PREPARING');

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Dispatch Queue (Assign Riders)</h2>
        <table className="w-full text-left font-body text-body-sm">
          <thead><tr className="border-b border-brand-light"><th className="py-2">Order #</th><th className="py-2">Restaurant</th><th className="py-2">Status</th><th className="py-2">Assign Rider</th></tr></thead>
          <tbody>
            {readyOrders.map((o) => (
              <tr key={o.id} className="border-b border-brand-light">
                <td className="py-2 font-mono">{o.order_number}</td>
                <td className="py-2">{o.restaurant_name}</td>
                <td className="py-2">{o.status}</td>
                <td className="py-2 flex items-center gap-2">
                  <select
                    value={selectedRider[o.id] || String(riders[0]?.id || '')}
                    onChange={(e) => setSelectedRider((p) => ({ ...p, [o.id]: e.target.value }))}
                    className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-2 py-1 text-body-sm"
                  >
                    {riders.map((rd) => (
                      <option key={String(rd.id)} value={String(rd.id)}>{String(rd.full_name)} ({String(rd.availability)})</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => void assignRider(o.id)} className="px-3 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">
                    Assign
                  </button>
                </td>
              </tr>
            ))}
            {readyOrders.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-muted-text">No orders waiting for rider dispatch.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Assignment History</h2>
        <table className="w-full text-left font-body text-body-sm">
          <thead><tr className="border-b border-brand-light"><th className="py-2">Order #</th><th className="py-2">Restaurant</th><th className="py-2">Rider</th><th className="py-2">Assignment Status</th></tr></thead>
          <tbody>
            {assignments.map((a) => (
              <tr key={String(a.id)} className="border-b border-brand-light">
                <td className="py-2 font-mono">{String(a.order_number)}</td>
                <td className="py-2">{String(a.restaurant_name)}</td>
                <td className="py-2">{String(a.rider_name)}</td>
                <td className="py-2">{String(a.status)}</td>
              </tr>
            ))}
            {assignments.length === 0 && <tr><td colSpan={4} className="py-4 text-center text-muted-text">No rider assignments yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AdminRefundsPage: React.FC = () => {
  const [refunds, setRefunds] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => {
    apiClient.get<Array<Record<string, unknown>>>('/api/v1/admin/refunds').then((r) => setRefunds(r.data ?? []));
  }, []);

  return (
    <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
      <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Refunds &amp; Financial Reports</h2>
      <table className="w-full text-left font-body text-body-sm">
        <thead><tr className="border-b border-brand-light"><th className="py-2">Order #</th><th className="py-2">Method</th><th className="py-2">Amount</th><th className="py-2">Reason</th><th className="py-2">Status</th></tr></thead>
        <tbody>
          {refunds.map((rf) => (
            <tr key={String(rf.id)} className="border-b border-brand-light">
              <td className="py-2 font-mono">{String(rf.order_number)}</td>
              <td className="py-2">{String(rf.payment_method)}</td>
              <td className="py-2 tabular-nums">{formatMoney(Number(rf.amount_minor || 0))}</td>
              <td className="py-2">{String(rf.reason)}</td>
              <td className="py-2">{String(rf.status)}</td>
            </tr>
          ))}
          {refunds.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted-text">No refunds processed yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
};

export const AdminRolesPage: React.FC = () => {
  const [data, setData] = useState<{ admins: Array<Record<string, unknown>>; roles: Array<Record<string, unknown>>; permissions: Array<Record<string, unknown>> } | null>(null);
  useEffect(() => {
    apiClient.get<{ admins: Array<Record<string, unknown>>; roles: Array<Record<string, unknown>>; permissions: Array<Record<string, unknown>> }>('/api/v1/admin/users').then((r) => setData(r.data ?? null));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Admin Users</h2>
        <table className="w-full text-left font-body text-body-sm">
          <thead><tr className="border-b border-brand-light"><th className="py-2">Name</th><th className="py-2">Email</th><th className="py-2">Role</th><th className="py-2">Status</th></tr></thead>
          <tbody>
            {(data?.admins ?? []).map((a) => (
              <tr key={String(a.id)} className="border-b border-brand-light">
                <td className="py-2 font-semibold">{String(a.full_name)}</td>
                <td className="py-2">{String(a.email)}</td>
                <td className="py-2">{String(a.role)}</td>
                <td className="py-2">{String(a.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Admin Roles &amp; Permissions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(data?.roles ?? []).map((role) => {
            const code = String(role.code);
            const perms = (data?.permissions ?? []).filter((p) => String(p.role_code) === code).map((p) => String(p.permission));
            return (
              <div key={String(role.id)} className="p-4 rounded-DEFAULT bg-surface-subtle border border-brand-light">
                <div className="font-headline text-title-md text-brand-dark">{String(role.name)} ({code})</div>
                <div className="font-body text-body-sm text-muted-text mt-1">{perms.join(', ') || 'All permissions'}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface PricingCommissionPayload {
  tiers: Array<{ tier: string; label: string; range: string; rate_percent: number; bps: number }>;
  restaurants: Array<{
    id: string;
    name: string;
    commission_tier: string;
    commission_bps: number;
    dynamic_commission_enabled: number;
    status: string;
  }>;
  recipes: Array<{
    id: string;
    recipe_name: string;
    restaurant_id: string;
    restaurant_name: string;
    price_minor: number;
    monthly_orders: number;
    tier: string;
    commission_bps: number;
    commission_percent: number;
  }>;
  live_orders: Array<{
    id: string;
    order_number: string;
    restaurant_name: string;
    payment_method: string;
    payment_status: string;
    rider_payment_confirmed: boolean;
    order_status: string;
    gross_sales_minor: number;
    total_minor: number;
    commission_minor: number;
    restaurant_share_minor: number;
    decuise_share_minor: number;
    algorithm: string;
    items?: Array<{
      recipe_name: string;
      quantity: number;
      line_total_minor: number;
      live_orders: number;
      tier: string;
      rate_percent: number;
      commission_minor: number;
      restaurant_share_minor: number;
    }>;
    created_at: string;
  }>;
  summary: {
    overall: { orders: number; gross_total_minor: number; restaurant_total_minor: number; decuise_total_minor: number };
    online: { orders: number; confirmed_by_rider: number; gross_total_minor: number; restaurant_total_minor: number; decuise_total_minor: number };
    cod: { orders: number; confirmed_by_rider: number; gross_total_minor: number; restaurant_total_minor: number; decuise_total_minor: number };
  };
}

export const AdminPricingCommissionPage: React.FC = () => {
  const [data, setData] = useState<PricingCommissionPayload | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () =>
    apiClient
      .get<PricingCommissionPayload>('/api/v1/admin/pricing-commission')
      .then((r) => {
        setError('');
        setData(r.data ?? null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load pricing & commission data');
      });

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 10000);
    return () => clearInterval(timer);
  }, []);

  const toggleRestaurant = async (restId: string, enable: boolean) => {
    setBusyId(restId);
    try {
      await apiClient.put(`/api/v1/admin/pricing-commission/restaurants/${restId}`, {
        dynamic_commission_enabled: enable,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update restaurant');
    } finally {
      setBusyId(null);
    }
  };

  if (error && !data) {
    return (
      <div className="bg-surface border border-error/40 rounded-xl p-gutter-lg text-error">
        {error}
      </div>
    );
  }
  if (!data) return <div className="p-8 text-muted-text">Loading pricing &amp; commission engine...</div>;

  const { overall, online, cod } = data.summary;

  return (
    <div className="flex flex-col gap-6">
      {/* 3-Level Commission Rules */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">3-Level Recipe Volume Commission Rules</h2>
            <p className="font-body text-body-sm text-muted-text">
              Calculated in real time per recipe separately based on each recipe&apos;s live order count for admin-selected restaurants.
            </p>
          </div>
          <button type="button" onClick={() => void load()} className="px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
            Refresh Live Data
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {data.tiers.map((t) => (
            <div key={t.tier} className="p-4 rounded-lg bg-surface-subtle border border-brand-light flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm uppercase text-muted-text">{t.label}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">{t.rate_percent}%</span>
              </div>
              <div className="font-headline text-headline-md text-brand-dark tabular-nums">{t.rate_percent}% Commission</div>
              <div className="font-body text-body-sm text-muted-text">{t.range}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Revenue Split (Online vs COD) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <span className="font-label text-label-sm uppercase text-muted-text">Overall Live Split ({overall.orders} orders)</span>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Goes to Restaurants</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(overall.restaurant_total_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Comes to decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(overall.decuise_total_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between pt-2 border-t border-brand-light text-body-sm">
            <span className="text-muted-text">Customer Gross</span>
            <span className="font-semibold text-brand-dark">{formatMoney(overall.gross_total_minor)}</span>
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase text-muted-text">Online Payments ({online.orders})</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm text-brand-dark">
              Rider Confirmed: {online.confirmed_by_rider}/{online.orders}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Goes to Restaurants</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(online.restaurant_total_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Comes to decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(online.decuise_total_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between pt-2 border-t border-brand-light text-body-sm">
            <span className="text-muted-text">Online Gross</span>
            <span className="font-semibold text-brand-dark">{formatMoney(online.gross_total_minor)}</span>
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase text-muted-text">Cash on Delivery ({cod.orders})</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm text-brand-dark">
              Rider Confirmed: {cod.confirmed_by_rider}/{cod.orders}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Goes to Restaurants</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(cod.restaurant_total_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Comes to decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(cod.decuise_total_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between pt-2 border-t border-brand-light text-body-sm">
            <span className="text-muted-text">COD Gross</span>
            <span className="font-semibold text-brand-dark">{formatMoney(cod.gross_total_minor)}</span>
          </div>
        </div>
      </div>

      {/* Restaurant Selection (Select / Remove) */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-1">Select Restaurants for 8% / 10% / 12% Recipe Commission</h2>
        <p className="font-body text-body-sm text-muted-text mb-4">Add a restaurant to use recipe-volume commission tiers or remove it to revert to its standard rate.</p>
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-3">Restaurant</th><th className="p-3">Status</th><th className="p-3">Standard Rate</th><th className="p-3">3-Level Recipe Algorithm</th><th className="p-3">Action</th></tr>
          </thead>
          <tbody>
            {data.restaurants.map((r) => {
              const enabled = Number(r.dynamic_commission_enabled) === 1;
              return (
                <tr key={r.id} className="border-b border-brand-light">
                  <td className="p-3 font-semibold">{r.name}</td>
                  <td className="p-3">{r.status}</td>
                  <td className="p-3 tabular-nums">{(Number(r.commission_bps) / 100).toFixed(2)}%</td>
                  <td className="p-3">
                    <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${enabled ? 'bg-purple-tint text-on-purple-tint' : 'bg-surface-subtle text-muted-text'}`}>
                      {enabled ? 'Selected (8% / 10% / 12%)' : 'Not Selected'}
                    </span>
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => void toggleRestaurant(r.id, !enabled)}
                      className={`px-4 py-1.5 rounded-full font-label text-label-sm ${enabled ? 'bg-error text-white' : 'bg-brand-orange text-on-brand-orange'}`}
                    >
                      {enabled ? 'Remove' : 'Select Restaurant'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Live Recipe Volume Tiers */}
      {data.recipes.length > 0 && (
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Selected Restaurants — Live Recipe Volume &amp; Commission Tiers</h2>
          <table className="w-full text-left font-body text-body-md">
            <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
              <tr><th className="p-3">Recipe</th><th className="p-3">Restaurant</th><th className="p-3">Price</th><th className="p-3">30-Day Orders</th><th className="p-3">Tier</th><th className="p-3">Commission Rate</th></tr>
            </thead>
            <tbody>
              {data.recipes.map((rec) => (
                <tr key={rec.id} className="border-b border-brand-light">
                  <td className="p-3 font-semibold">{rec.recipe_name}</td>
                  <td className="p-3">{rec.restaurant_name}</td>
                  <td className="p-3 tabular-nums">{formatMoney(rec.price_minor)}</td>
                  <td className="p-3 tabular-nums font-bold">{rec.monthly_orders}</td>
                  <td className="p-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">{rec.tier}</span>
                  </td>
                  <td className="p-3 tabular-nums font-bold">{rec.commission_percent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Live Order-by-Order Payout & Commission Ledger */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Live Order Revenue Split &amp; Rider Payment Confirmations</h2>
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-3">Order #</th><th className="p-3">Restaurant</th><th className="p-3">Method</th><th className="p-3">Rider Confirm</th><th className="p-3">Paid</th><th className="p-3">To Restaurant</th><th className="p-3">To decuIse</th><th className="p-3">Model</th></tr>
          </thead>
          <tbody>
            {data.live_orders.map((o) => (
              <React.Fragment key={o.id}>
                <tr className="border-b border-brand-light">
                  <td className="p-3 font-mono text-mono-sm font-bold">{o.order_number}</td>
                  <td className="p-3">{o.restaurant_name}</td>
                  <td className="p-3">{o.payment_method === 'CASH_ON_DELIVERY' ? 'COD' : 'ONLINE'}</td>
                  <td className="p-3">
                    <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${o.rider_payment_confirmed ? 'bg-success/15 text-success' : 'bg-surface-subtle text-muted-text'}`}>
                      {o.rider_payment_confirmed ? 'Rider Confirmed' : 'Pending'}
                    </span>
                  </td>
                  <td className="p-3 tabular-nums">{formatMoney(o.total_minor)}</td>
                  <td className="p-3 tabular-nums font-bold text-success">{formatMoney(o.restaurant_share_minor)}</td>
                  <td className="p-3 tabular-nums font-bold text-brand-orange">{formatMoney(o.decuise_share_minor)}</td>
                  <td className="p-3 font-label text-label-sm">{o.algorithm === 'RECIPE_8_10_12' ? '8/10/12% Recipe' : 'Standard'}</td>
                </tr>
                {o.items && o.items.length > 0 && (
                  <tr className="bg-surface-subtle/60 border-b border-brand-light">
                    <td colSpan={8} className="px-4 py-2">
                      <div className="flex flex-wrap gap-2">
                        {o.items.map((it, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-DEFAULT bg-surface border border-brand-light text-body-xs">
                            <strong>{it.recipe_name}</strong> × {it.quantity}
                            <span className="text-muted-text">({it.live_orders} live orders · {it.tier} {it.rate_percent}%)</span>
                            <span className="text-success font-semibold">Rest: {formatMoney(it.restaurant_share_minor)}</span>
                            <span className="text-brand-orange font-semibold">decuIse: {formatMoney(it.commission_minor)}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
