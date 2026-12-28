import React, { useEffect, useState } from 'react';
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
  const [name, setName] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [email, setEmail] = useState('');
  const [loginCode, setLoginCode] = useState('');
  const [agreementStatus, setAgreementStatus] = useState<'APPROVED' | 'NOT_APPROVED'>('APPROVED');
  const [msg, setMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [tableMsg, setTableMsg] = useState('');
  const [tableErr, setTableErr] = useState('');
  const [revealedCodes, setRevealedCodes] = useState<Record<string, boolean>>({});
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetCodeValue, setResetCodeValue] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () =>
    apiClient
      .get<Restaurant[]>('/api/v1/admin/restaurants')
      .then((r) => setRestaurants(r.data ?? []))
      .catch(() => {});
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
    if (loginCode.trim().length < 4) {
      setErrMsg('Restaurant login code must be at least 4 characters.');
      return;
    }
    try {
      await apiClient.post('/api/v1/admin/restaurants', {
        name: name.trim(),
        partner_full_name: partnerName.trim(),
        email: email.trim(),
        login_code: loginCode.trim(),
        commission_tier: 'ZERO_TIER',
        agreement_status: agreementStatus,
      });
      setName('');
      setPartnerName('');
      setEmail('');
      setLoginCode('');
      setMsg(
        agreementStatus === 'APPROVED'
          ? 'Restaurant created and activated (Agreement Approved).'
          : 'Restaurant saved as Not Approved (account NOT activated).'
      );
      await load();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Unable to create restaurant.');
    }
  };

  const toggleAgreement = async (r: Restaurant) => {
    const nextAgreement = r.agreement_status === 'APPROVED' ? 'NOT_APPROVED' : 'APPROVED';
    await apiClient.put(`/api/v1/admin/restaurants/${r.id}`, { agreement_status: nextAgreement });
    await load();
  };

  const openResetCode = (r: Restaurant) => {
    setTableMsg('');
    setTableErr('');
    setDeleteConfirmId(null);
    setResetTargetId(r.id);
    setResetCodeValue(generateSecureCode());
  };

  const submitResetCode = async (restId: string) => {
    setTableMsg('');
    setTableErr('');
    if (resetCodeValue.trim().length < 4) {
      setTableErr('Login code must be at least 4 characters.');
      return;
    }
    setBusyId(restId);
    try {
      const res = await apiClient.post<{ restaurant_id: string; login_code: string }>(
        `/api/v1/admin/restaurants/${restId}/reset-code`,
        { login_code: resetCodeValue.trim() }
      );
      setResetTargetId(null);
      setRevealedCodes((prev) => ({ ...prev, [restId]: true }));
      setTableMsg(`Login code updated to ${res.data?.login_code || resetCodeValue.trim()}.`);
      await load();
    } catch (err) {
      setTableErr(err instanceof Error ? err.message : 'Unable to reset login code.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRestaurant = async (r: Restaurant) => {
    setTableMsg('');
    setTableErr('');
    setBusyId(r.id);
    try {
      await apiClient.delete(`/api/v1/admin/restaurants/${r.id}`);
      setDeleteConfirmId(null);
      setTableMsg(`Permanently removed ${r.name}.`);
      await load();
    } catch (err) {
      setTableErr(err instanceof Error ? err.message : 'Unable to delete restaurant.');
    } finally {
      setBusyId(null);
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setTableMsg(`Copied "${text}" to clipboard.`);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={create} className="bg-surface border border-brand-light rounded-xl p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-4">
        <h2 className="md:col-span-2 font-headline text-headline-sm text-brand-dark">Add Restaurant &amp; Provision Partner</h2>

        <div>
          <label className="block font-label text-label-sm text-brand-dark mb-1">Restaurant Name</label>
          <input
            placeholder="Restaurant Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md"
          />
        </div>

        <div>
          <label className="block font-label text-label-sm text-brand-dark mb-1">Restaurant Partner Name</label>
          <input
            placeholder="Partner Full Name"
            value={partnerName}
            onChange={(e) => setPartnerName(e.target.value)}
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md"
          />
        </div>

        <div>
          <label className="block font-label text-label-sm text-brand-dark mb-1">Restaurant Email</label>
          <input
            type="email"
            placeholder="partner@restaurant.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md"
          />
        </div>

        <div>
          <label className="block font-label text-label-sm text-brand-dark mb-1">Restaurant Login Code (used instead of password)</label>
          <div className="flex gap-2">
            <input
              placeholder="Login Code"
              value={loginCode}
              onChange={(e) => setLoginCode(e.target.value)}
              required
              className="flex-1 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md font-mono"
            />
            <button
              type="button"
              onClick={generateLoginCode}
              className="px-4 py-2 rounded-DEFAULT bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark hover:border-brand-dark"
            >
              Generate
            </button>
          </div>
        </div>

        <div>
          <label className="block font-label text-label-sm text-brand-dark mb-1">Agreement</label>
          <select
            value={agreementStatus}
            onChange={(e) => setAgreementStatus(e.target.value as 'APPROVED' | 'NOT_APPROVED')}
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md"
          >
            <option value="APPROVED">Approved (Activate Account)</option>
            <option value="NOT_APPROVED">Not Approved (Do Not Activate)</option>
          </select>
        </div>

        <div className="md:col-span-2 flex flex-wrap items-center gap-3 pt-1">
          <button type="submit" className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover">
            Create Restaurant &amp; Partner
          </button>
          {msg && <span className="font-label text-label-sm text-success">{msg}</span>}
          {errMsg && <span className="font-label text-label-sm text-error">{errMsg}</span>}
        </div>
      </form>

      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="font-headline text-headline-sm text-brand-dark">All Restaurants</h2>
          <div className="flex items-center gap-3">
            {tableMsg && <span className="font-label text-label-sm text-success">{tableMsg}</span>}
            {tableErr && <span className="font-label text-label-sm text-error">{tableErr}</span>}
          </div>
        </div>
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr>
              <th className="p-3">Restaurant &amp; Partner</th>
              <th className="p-3">Allotted Credentials</th>
              <th className="p-3">Agreement</th>
              <th className="p-3">Status</th>
              <th className="p-3">Admin Actions</th>
            </tr>
          </thead>
          <tbody>
            {restaurants.map((r) => {
              const isRevealed = Boolean(revealedCodes[r.id]);
              const code = r.allotted_login_code || null;
              const partnerEmail = r.partner_email || r.email;
              return (
                <React.Fragment key={r.id}>
                  <tr className="border-b border-brand-light">
                    <td className="p-3">
                      <div className="font-semibold text-brand-dark">{r.name}</div>
                      {r.partner_name && (
                        <div className="font-body text-body-xs text-muted-text">Partner: {r.partner_name}</div>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 text-body-sm">
                          <span className="text-brand-dark">{partnerEmail}</span>
                          <button
                            type="button"
                            onClick={() => void copyText(partnerEmail)}
                            className="font-label text-[11px] text-muted-text hover:text-brand-dark underline"
                          >
                            Copy
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-label text-[11px] text-muted-text uppercase">Code:</span>
                          {code ? (
                            <>
                              <code className="px-2 py-0.5 rounded bg-surface-subtle border border-brand-light font-mono text-xs text-brand-dark">
                                {isRevealed ? code : '••••••••'}
                              </code>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedCodes((prev) => ({ ...prev, [r.id]: !prev[r.id] }))
                                }
                                className="font-label text-[11px] text-brand-orange hover:underline"
                              >
                                {isRevealed ? 'Hide' : 'Show'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyText(code)}
                                className="font-label text-[11px] text-muted-text hover:text-brand-dark underline"
                              >
                                Copy
                              </button>
                            </>
                          ) : (
                            <span className="font-body text-body-xs text-muted-text italic">
                              Reset code to view
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${r.agreement_status === 'APPROVED' ? 'bg-success/10 text-success' : 'bg-error/10 text-error'}`}>
                        {r.agreement_status === 'APPROVED' ? 'Approved' : 'Not Approved'}
                      </span>
                    </td>
                    <td className="p-3 font-label text-label-sm">{r.status}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void toggleAgreement(r)}
                          className="px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark"
                        >
                          {r.agreement_status === 'APPROVED' ? 'Revoke Agreement' : 'Approve & Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openResetCode(r)}
                          className="px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark hover:border-brand-orange"
                        >
                          Reset Code
                        </button>
                        {deleteConfirmId === r.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === r.id}
                              onClick={() => void handleDeleteRestaurant(r)}
                              className="px-3 py-1 rounded-full bg-error text-white font-label text-label-sm disabled:opacity-50"
                            >
                              {busyId === r.id ? 'Removing...' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="px-2.5 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setResetTargetId(null);
                              setDeleteConfirmId(r.id);
                            }}
                            className="px-3 py-1 rounded-full bg-error/10 border border-error/30 font-label text-label-sm text-error hover:bg-error hover:text-white transition-colors"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {resetTargetId === r.id && (
                    <tr className="border-b border-brand-light bg-surface-subtle/60">
                      <td colSpan={6} className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-label text-label-sm text-brand-dark">
                            New Login Code for {r.name}:
                          </span>
                          <input
                            value={resetCodeValue}
                            onChange={(e) => setResetCodeValue(e.target.value)}
                            placeholder="New Login Code (4+ chars)"
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm font-mono"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setResetCodeValue(`DEC-${Math.random().toString(36).substring(2, 8).toUpperCase()}`)
                            }
                            className="px-3 py-1.5 rounded-DEFAULT bg-surface border border-brand-light font-label text-label-sm hover:border-brand-dark"
                          >
                            Generate
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => void submitResetCode(r.id)}
                            className="px-4 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm hover:bg-orange-hover disabled:opacity-50"
                          >
                            {busyId === r.id ? 'Saving...' : 'Save Code'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTargetId(null)}
                            className="px-3 py-1.5 rounded-full bg-surface border border-brand-light font-label text-label-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};


export const AdminRidersPage: React.FC = () => {
  const [riders, setRiders] = useState<Array<Record<string, unknown>>>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [riderCode, setRiderCode] = useState('');
  const [vehicleType, setVehicleType] = useState('SCOOTER');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => apiClient.get<Array<Record<string, unknown>>>('/api/v1/admin/riders').then((r) => setRiders(r.data ?? []));
  useEffect(() => { void load(); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await apiClient.post('/api/v1/admin/riders', {
        full_name: fullName,
        phone,
        rider_code: riderCode,
        vehicle_type: vehicleType,
      });
      setMessage(`Rider "${fullName}" provisioned & activated with code ${riderCode}.`);
      setFullName(''); setPhone(''); setRiderCode('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to provision rider');
    }
  };

  const bulkAction = async (action: 'APPROVE_ALL' | 'REJECT_ALL') => {
    setError('');
    setMessage('');
    await apiClient.post('/api/v1/admin/riders/bulk-approval', { action, source: 'ALL' });
    setMessage(action === 'APPROVE_ALL' ? 'All pending rider applications approved.' : 'All pending rider applications rejected.');
    await load();
  };

  const pendingRiders = riders.filter((r) => String(r.approval_status) === 'PENDING');

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={create} className="bg-surface border border-brand-light rounded-xl p-gutter-lg grid grid-cols-1 md:grid-cols-4 gap-3">
        <h2 className="md:col-span-4 font-headline text-headline-sm text-brand-dark">Add &amp; Activate Rider</h2>
        <input placeholder="Rider Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md" />
        <input placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md" />
        <input placeholder="Rider Code (min 4 chars)" value={riderCode} onChange={(e) => setRiderCode(e.target.value)} minLength={4} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md font-mono" />
        <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md">
          <option value="SCOOTER">Scooter</option>
          <option value="BICYCLE">Bicycle</option>
          <option value="MOTORCYCLE">Motorcycle</option>
          <option value="CAR">Car</option>
        </select>
        {error && <p className="md:col-span-4 font-body text-body-sm text-error">{error}</p>}
        {message && <p className="md:col-span-4 font-body text-body-sm text-success">{message}</p>}
        <div className="md:col-span-4">
          <button type="submit" className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Provision &amp; Activate Rider</button>
        </div>
      </form>

      {pendingRiders.length > 0 && (
        <div className="bg-surface border border-brand-orange/40 rounded-xl p-gutter-lg overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">Pending Rider Approvals ({pendingRiders.length})</h2>
              <p className="font-body text-body-sm text-muted-text">Riders who joined from outside and await admin approval.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void bulkAction('APPROVE_ALL')}
                className="px-4 py-2 rounded-full bg-success text-white font-label text-label-md"
              >
                Approve All
              </button>
              <button
                type="button"
                onClick={() => void bulkAction('REJECT_ALL')}
                className="px-4 py-2 rounded-full bg-error text-white font-label text-label-md"
              >
                Reject All
              </button>
            </div>
          </div>
          <table className="w-full text-left font-body text-body-md">
            <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
              <tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Rider Code</th><th className="p-3">Source</th><th className="p-3">Action</th></tr>
            </thead>
            <tbody>
              {pendingRiders.map((r) => (
                <tr key={String(r.id)} className="border-b border-brand-light">
                  <td className="p-3 font-semibold">{String(r.full_name)}</td>
                  <td className="p-3">{String(r.phone || '—')}</td>
                  <td className="p-3 font-mono text-mono-sm">{String(r.login_code || '—')}</td>
                  <td className="p-3">
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">
                      {String(r.source) === 'SELF_SIGNUP' ? 'External Join' : String(r.source || 'ADMIN')}
                    </span>
                  </td>
                  <td className="p-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void apiClient.put(`/api/v1/admin/riders/${String(r.id)}`, { approval_status: 'APPROVED' }).then(load)}
                      className="px-3.5 py-1 rounded-full bg-success text-white font-label text-label-sm"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void apiClient.put(`/api/v1/admin/riders/${String(r.id)}`, { approval_status: 'REJECTED' }).then(load)}
                      className="px-3.5 py-1 rounded-full bg-error text-white font-label text-label-sm"
                    >
                      Reject
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">All Riders</h2>
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Rider Code</th><th className="p-3">Availability</th><th className="p-3">Deliveries</th><th className="p-3">Approval</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
          </thead>
          <tbody>
            {riders.map((r) => (
              <tr key={String(r.id)} className="border-b border-brand-light">
                <td className="p-3 font-semibold">{String(r.full_name)}</td>
                <td className="p-3">{String(r.phone || '—')}</td>
                <td className="p-3 font-mono text-mono-sm">{String(r.login_code || '—')}</td>
                <td className="p-3">{String(r.availability)}</td>
                <td className="p-3 tabular-nums">{String(r.total_deliveries)}</td>
                <td className="p-3">{String(r.approval_status || 'APPROVED')}</td>
                <td className="p-3">{String(r.status)}</td>
                <td className="p-3 flex items-center gap-2">
                  {String(r.approval_status) === 'PENDING' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void apiClient.put(`/api/v1/admin/riders/${String(r.id)}`, { approval_status: 'APPROVED' }).then(load)}
                        className="px-3.5 py-1 rounded-full bg-success text-white font-label text-label-sm"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void apiClient.put(`/api/v1/admin/riders/${String(r.id)}`, { approval_status: 'REJECTED' }).then(load)}
                        className="px-3.5 py-1 rounded-full bg-error text-white font-label text-label-sm"
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void apiClient.put(`/api/v1/admin/riders/${String(r.id)}`, { status: r.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }).then(load)}
                      className="px-3.5 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm"
                    >
                      {r.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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


export const AdminFinanceAndConfigPage: React.FC = () => {
  const [settlements, setSettlements] = useState<RestaurantSettlement[]>([]);
  const [payouts, setPayouts] = useState<RiderPayout[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [code, setCode] = useState('');
  const [desc, setDesc] = useState('');
  const [saved, setSaved] = useState('');
  const [paySaved, setPaySaved] = useState('');
  const [payTestMsg, setPayTestMsg] = useState('');
  const [payTestErr, setPayTestErr] = useState('');

  const load = async () => {
    const [finRes, setRes, coupRes] = await Promise.all([
      apiClient.get<{ settlements: RestaurantSettlement[]; payouts: RiderPayout[] }>('/api/v1/admin/finance'),
      apiClient.get<PlatformSettings>('/api/v1/admin/settings'),
      apiClient.get<Coupon[]>('/api/v1/admin/coupons'),
    ]);
    setSettlements(finRes.data?.settlements ?? []);
    setPayouts(finRes.data?.payouts ?? []);
    setSettings(setRes.data ?? null);
    setCoupons(coupRes.data ?? []);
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
      {settings && (
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">Live Payment Gateway Controls</h2>
              <p className="font-body text-body-sm text-muted-text">
                Instantly enable or disable payment methods on customer checkout. (To start/stop the Decuise Pay engine itself, run or stop it on your host machine.)
              </p>
            </div>
            {paySaved && <span className="font-label text-label-sm text-success">{paySaved}</span>}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(
              [
                {
                  key: 'upi_enabled' as const,
                  title: 'Direct UPI QR',
                  desc: 'Built-in zero-fee QR & UPI app intent',
                  enabled: settings.upi_enabled ?? true,
                },
                {
                  key: 'cod_enabled' as const,
                  title: 'Cash on Delivery',
                  desc: 'Pay cash directly to the rider on delivery',
                  enabled: settings.cod_enabled ?? true,
                },
              ]
            ).map((item) => (
              <div
                key={item.key}
                className="p-4 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-brand-dark">{item.title}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                        item.enabled ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
                      }`}
                    >
                      {item.enabled ? 'ENABLED' : 'STOPPED'}
                    </span>
                  </div>
                  <p className="font-body text-body-xs text-muted-text mt-1">{item.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void togglePaymentMethod(item.key)}
                  className={`w-full px-4 py-2 rounded-full font-label text-label-sm transition-colors ${
                    item.enabled
                      ? 'bg-error/10 text-error border border-error/30 hover:bg-error hover:text-white'
                      : 'bg-brand-orange text-on-brand-orange hover:bg-orange-hover'
                  }`}
                >
                  {item.enabled ? `Stop ${item.title}` : `Enable ${item.title}`}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Restaurant Settlements</h2>
          <table className="w-full text-left font-body text-body-sm">
            <thead><tr className="border-b border-brand-light"><th className="py-2">Restaurant</th><th className="py-2">Net</th><th className="py-2">Status</th><th className="py-2"></th></tr></thead>
            <tbody>
              {settlements.map((s) => (
                <tr key={s.id} className="border-b border-brand-light">
                  <td className="py-2">{s.restaurant_name || s.restaurant_id}</td>
                  <td className="py-2 tabular-nums">{formatMoney(s.net_payout_minor)}</td>
                  <td className="py-2">{s.status}</td>
                  <td className="py-2">
                    {s.status === 'PENDING' && (
                      <button type="button" onClick={() => void apiClient.post(`/api/v1/admin/settlements/${s.id}/complete`).then(load)} className="px-3 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">
                        Settle
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Rider Payout Requests</h2>
          <table className="w-full text-left font-body text-body-sm">
            <thead><tr className="border-b border-brand-light"><th className="py-2">Rider</th><th className="py-2">Amount</th><th className="py-2">Status</th><th className="py-2"></th></tr></thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id} className="border-b border-brand-light">
                  <td className="py-2">{p.rider_name || p.rider_id}</td>
                  <td className="py-2 tabular-nums">{formatMoney(p.amount_minor)}</td>
                  <td className="py-2">{p.status}</td>
                  <td className="py-2">
                    {p.status === 'PENDING' && (
                      <button type="button" onClick={() => void apiClient.post(`/api/v1/admin/payouts/${p.id}/complete`).then(load)} className="px-3 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">
                        Mark Paid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {settings && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPaySaved('');
            await apiClient.put('/api/v1/admin/settings', settings);
            setPaySaved('Payment, COD & Decuise Pay settings saved.');
          }}
          className="bg-surface border border-brand-light rounded-xl p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-4"
        >
          <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">Payment Management: COD, Zero-Fee UPI &amp; Decuise Pay</h2>
              <p className="font-body text-body-sm text-muted-text">Control Cash on Delivery, zero-fee direct UPI payments, and your self-hosted Decuise Pay gateway.</p>
            </div>
            <button
              type="button"
              onClick={() => void testOwnPay()}
              className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark hover:border-brand-dark"
            >
              Test OwnPay Connection
            </button>
          </div>

            <div className="p-4 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-col gap-3">
              <label className="flex items-center gap-2 font-label text-label-md text-brand-dark">
                <input
                  type="checkbox"
                  checked={settings.cod_enabled ?? true}
                  onChange={(e) => setSettings({ ...settings, cod_enabled: e.target.checked })}
                />
                Enable Cash on Delivery (COD)
              </label>
              <div>
                <label className="block font-label text-label-sm mb-1">
                  Max COD Order Limit (minor units — currently {formatMoney(settings.cod_max_order_minor ?? 500000)})
                </label>
                <input
                  type="number"
                  value={settings.cod_max_order_minor ?? 500000}
                  onChange={(e) => setSettings({ ...settings, cod_max_order_minor: Number(e.target.value) })}
                  className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md"
                />
              </div>
            </div>

          <div className="p-4 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-col gap-3">
            <label className="flex items-center gap-2 font-label text-label-md text-brand-dark">
              <input
                type="checkbox"
                checked={settings.upi_enabled ?? true}
                onChange={(e) => setSettings({ ...settings, upi_enabled: e.target.checked })}
              />
              Enable Zero-Fee Direct UPI
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                placeholder="Merchant UPI ID (hidden from customers)"
                value={settings.upi_id ?? ''}
                onChange={(e) => setSettings({ ...settings, upi_id: e.target.value })}
                className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md"
              />
              <input
                placeholder="Payee Name (e.g. decuIse)"
                value={settings.upi_payee_name ?? 'decuIse'}
                onChange={(e) => setSettings({ ...settings, upi_payee_name: e.target.value })}
                className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md"
              />
            </div>
          </div>

          <details className="md:col-span-2 p-4 rounded-DEFAULT bg-surface-subtle border border-brand-light">
            <summary className="cursor-pointer font-label text-label-md text-brand-dark">
              External OwnPay Server Connector (Optional — only if you host OwnPay on a PHP/MySQL server)
            </summary>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
              <label className="md:col-span-2 flex items-center gap-2 font-label text-label-sm text-brand-dark">
                <input
                  type="checkbox"
                  checked={settings.ownpay_enabled ?? false}
                  onChange={(e) => setSettings({ ...settings, ownpay_enabled: e.target.checked })}
                />
                Enable Self-Hosted OwnPay Gateway
              </label>
              <input
                placeholder="OwnPay Server URL (e.g. https://pay.yourdomain.com)"
                value={settings.ownpay_base_url ?? ''}
                onChange={(e) => setSettings({ ...settings, ownpay_base_url: e.target.value })}
                className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md"
              />
              <input
                type="password"
                placeholder="OwnPay API Key (Bearer token)"
                value={settings.ownpay_api_key ?? ''}
                onChange={(e) => setSettings({ ...settings, ownpay_api_key: e.target.value })}
                className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md"
              />
              <input
                placeholder="Default OwnPay Gateway Slug (optional)"
                value={settings.ownpay_gateway ?? ''}
                onChange={(e) => setSettings({ ...settings, ownpay_gateway: e.target.value })}
                className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md"
              />
              <input
                type="password"
                placeholder="OwnPay Webhook Secret"
                value={settings.ownpay_webhook_secret ?? ''}
                onChange={(e) => setSettings({ ...settings, ownpay_webhook_secret: e.target.value })}
                className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md"
              />
            </div>
          </details>

          <div className="md:col-span-2 flex flex-wrap items-center gap-3">
            <button type="submit" className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">
              Save Payment Settings
            </button>
            {paySaved && <span className="font-label text-label-sm text-success">{paySaved}</span>}
            {payTestMsg && <span className="font-label text-label-sm text-success">{payTestMsg}</span>}
            {payTestErr && <span className="font-label text-label-sm text-error">{payTestErr}</span>}
          </div>
        </form>
      )}

      {settings && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiClient.put('/api/v1/admin/settings', settings);
            setSaved('Billing & fee settings updated.');
          }}
          className="bg-surface border border-brand-light rounded-xl p-gutter-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="sm:col-span-2 lg:col-span-4">
            <h2 className="font-headline text-headline-sm text-brand-dark">Platform Fee, Delivery &amp; Tax Settings</h2>
            <p className="font-body text-[12px] text-muted-text mt-0.5">
              Changes apply instantly to customer cart billing &amp; checkout.
            </p>
          </div>
          <div>
            <label className="block font-label text-label-sm mb-1">Delivery Fee (1 km = ₹)</label>
            <input
              type="number"
              step="0.5"
              min={0}
              value={((settings.delivery_fee_per_km_minor ?? settings.default_delivery_fee_minor ?? 0) / 100)}
              onChange={(e) => {
                const paise = Math.max(0, Math.round((Number(e.target.value) || 0) * 100));
                setSettings({
                  ...settings,
                  delivery_fee_per_km_minor: paise,
                  default_delivery_fee_minor: paise,
                });
              }}
              className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md"
            />
            <span className="font-body text-[11px] text-muted-text mt-1 block">
              Charged proportionally per km
            </span>
          </div>
          <div>
            <label className="block font-label text-label-sm mb-1">Platform Fee (%)</label>
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={((settings.platform_fee_bps ?? 0) / 100)}
              onChange={(e) => {
                const bps = Math.max(0, Math.min(10000, Math.round((Number(e.target.value) || 0) * 100)));
                setSettings({
                  ...settings,
                  platform_fee_bps: bps,
                  platform_fee_minor: 0,
                });
              }}
              className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md"
            />
            <span className="font-body text-[11px] text-muted-text mt-1 block">
              Percentage of item subtotal
            </span>
          </div>
          <div>
            <label className="block font-label text-label-sm mb-1">Taxes / GST (%)</label>
            <input
              type="number"
              step="0.05"
              min={0}
              max={100}
              value={((settings.tax_bps ?? 0) / 100)}
              onChange={(e) => {
                const bps = Math.max(0, Math.min(10000, Math.round((Number(e.target.value) || 0) * 100)));
                setSettings({
                  ...settings,
                  tax_bps: bps,
                });
              }}
              className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md"
            />
            <span className="font-body text-[11px] text-muted-text mt-1 block">
              Percentage of subtotal
            </span>
          </div>
          <div>
            <label className="block font-label text-label-sm mb-1">Default Commission (%)</label>
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={((settings.default_commission_bps ?? 0) / 100)}
              onChange={(e) => {
                const bps = Math.max(0, Math.min(10000, Math.round((Number(e.target.value) || 0) * 100)));
                setSettings({
                  ...settings,
                  default_commission_bps: bps,
                });
              }}
              className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md"
            />
            <span className="font-body text-[11px] text-muted-text mt-1 block">
              Default restaurant commission
            </span>
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex items-center gap-3">
            <button type="submit" className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Save Settings</button>
            {saved && <span className="font-label text-label-sm text-success">{saved}</span>}
          </div>
        </form>
      )}

      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Coupons &amp; Promotions</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiClient.post('/api/v1/admin/coupons', { code, description: desc, discount_type: 'FIXED_MINOR', discount_value: 500, min_order_minor: 2000 });
            setCode(''); setDesc('');
            await load();
          }}
          className="flex flex-wrap gap-2 mb-4"
        >
          <input placeholder="Coupon Code" value={code} onChange={(e) => setCode(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md" />
          <input placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} required className="flex-1 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-md" />
          <button type="submit" className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Create ₹5 Coupon</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {coupons.map((c) => (
            <span key={c.id} className="px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
              {c.code} — {c.description}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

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

export const AdminCustomersPage: React.FC = () => {
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const load = () => apiClient.get<Array<Record<string, unknown>>>('/api/v1/admin/customers').then((r) => setCustomers(r.data ?? []));
  useEffect(() => { void load(); }, []);

  const toggleStatus = async (id: string, current: string) => {
    const next = current === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    await apiClient.put(`/api/v1/admin/customers/${id}`, { status: next });
    await load();
  };

  return (
    <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
      <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Customer Accounts</h2>
      <table className="w-full text-left font-body text-body-sm">
        <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
          <tr><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Phone</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
        </thead>
        <tbody>
          {customers.map((c) => {
            const id = String(c.id);
            const st = String(c.status || 'ACTIVE');
            return (
              <tr key={id} className="border-b border-brand-light">
                <td className="p-3 font-semibold">{String(c.full_name)}</td>
                <td className="p-3">{String(c.email)}</td>
                <td className="p-3">{String(c.phone || '—')}</td>
                <td className="p-3">{st}</td>
                <td className="p-3">
                  <button type="button" onClick={() => void toggleStatus(id, st)} className="px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
                    {st === 'ACTIVE' ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            );
          })}
          {customers.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-text">No customers found.</td></tr>}
        </tbody>
      </table>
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
