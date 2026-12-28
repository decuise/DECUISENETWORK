import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../lib/env';

type Audience = 'ALL' | 'customer' | 'restaurant' | 'rider';

interface SummaryCounts {
  total_devices: number;
  total_users: number;
  customer_devices: number;
  customer_users: number;
  restaurant_devices: number;
  restaurant_users: number;
  rider_devices: number;
  rider_users: number;
}

interface BroadcastHistoryItem {
  id: string;
  actor_role: string;
  details_json: string;
  created_at: string;
}

interface BroadcastResult {
  audience: string;
  targeted_users: number;
  push_attempted: number;
  push_sent: number;
  skipped_by_preference: number;
  invalid_removed: number;
}

const AUDIENCE_OPTIONS: Array<{ value: Audience; label: string; desc: string; icon: string }> = [
  { value: 'ALL', label: 'All App Users', desc: 'Customers, partners & riders', icon: 'campaign' },
  { value: 'customer', label: 'Customers', desc: 'Customer app devices', icon: 'group' },
  { value: 'restaurant', label: 'Restaurants', desc: 'Partner app devices', icon: 'storefront' },
  { value: 'rider', label: 'Riders', desc: 'Rider app devices', icon: 'two_wheeler' },
];

export const NotificationManagementPage: React.FC = () => {
  const [counts, setCounts] = useState<SummaryCounts>({
    total_devices: 0,
    total_users: 0,
    customer_devices: 0,
    customer_users: 0,
    restaurant_devices: 0,
    restaurant_users: 0,
    rider_devices: 0,
    rider_users: 0,
  });
  const [history, setHistory] = useState<BroadcastHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BroadcastResult | null>(null);

  const [audience, setAudience] = useState<Audience>('customer');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [route, setRoute] = useState('/');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await apiClient.get<{ counts: SummaryCounts; history: BroadcastHistoryItem[] }>(
        '/api/v1/admin/notifications/summary'
      );
      if (resp.data?.counts) setCounts(resp.data.counts);
      if (Array.isArray(resp.data?.history)) setHistory(resp.data.history);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load notification summary');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!title.trim() || !body.trim()) {
      setError('Please enter both a notification title and message.');
      return;
    }

    setSending(true);
    try {
      const res = await apiClient.post<BroadcastResult>('/api/v1/admin/notifications/broadcast', {
        audience,
        title: title.trim(),
        body: body.trim(),
        route: route.trim() || '/',
      });
      setResult(res.data ?? null);
      setTitle('');
      setBody('');
      await loadSummary();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send broadcast notification');
    } finally {
      setSending(false);
    }
  };

  const targetCount =
    audience === 'ALL'
      ? counts.total_devices
      : audience === 'customer'
        ? counts.customer_devices
        : audience === 'restaurant'
          ? counts.restaurant_devices
          : counts.rider_devices;

  return (
    <div className="flex flex-col gap-gutter-lg max-w-6xl">
      {/* Device Reach KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
        <div className="bg-surface rounded-2xl border border-brand-light p-5">
          <div className="flex items-center justify-between text-muted-text text-label-sm font-label uppercase">
            <span>All Active Devices</span>
            <span className="material-symbols-outlined text-[20px] text-brand-orange">devices</span>
          </div>
          <div className="text-3xl font-headline text-brand-dark mt-2">{loading ? '—' : counts.total_devices}</div>
          <div className="text-xs text-muted-text mt-1">{counts.total_users} unique users</div>
        </div>

        <div className="bg-surface rounded-2xl border border-brand-light p-5">
          <div className="flex items-center justify-between text-muted-text text-label-sm font-label uppercase">
            <span>Customer App</span>
            <span className="material-symbols-outlined text-[20px] text-brand-orange">group</span>
          </div>
          <div className="text-3xl font-headline text-brand-dark mt-2">{loading ? '—' : counts.customer_devices}</div>
          <div className="text-xs text-muted-text mt-1">{counts.customer_users} customers</div>
        </div>

        <div className="bg-surface rounded-2xl border border-brand-light p-5">
          <div className="flex items-center justify-between text-muted-text text-label-sm font-label uppercase">
            <span>Restaurant Partner</span>
            <span className="material-symbols-outlined text-[20px] text-brand-orange">storefront</span>
          </div>
          <div className="text-3xl font-headline text-brand-dark mt-2">{loading ? '—' : counts.restaurant_devices}</div>
          <div className="text-xs text-muted-text mt-1">{counts.restaurant_users} partner accounts</div>
        </div>

        <div className="bg-surface rounded-2xl border border-brand-light p-5">
          <div className="flex items-center justify-between text-muted-text text-label-sm font-label uppercase">
            <span>Rider App</span>
            <span className="material-symbols-outlined text-[20px] text-brand-orange">two_wheeler</span>
          </div>
          <div className="text-3xl font-headline text-brand-dark mt-2">{loading ? '—' : counts.rider_devices}</div>
          <div className="text-xs text-muted-text mt-1">{counts.rider_users} riders</div>
        </div>
      </div>

      {/* Composer + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-lg">
        <form
          onSubmit={handleSend}
          className="lg:col-span-2 bg-surface rounded-2xl border border-brand-light p-6 flex flex-col gap-5"
        >
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Send Marketing Push Notification</h2>
            <p className="text-sm text-muted-text mt-1">
              Sends an FCM push notification to all registered Android app devices in the selected audience.
              Users who opted out of promotional notifications are skipped automatically.
            </p>
          </div>

          <div>
            <label className="block font-label text-label-sm text-brand-dark uppercase mb-2">Target Audience</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {AUDIENCE_OPTIONS.map((opt) => {
                const active = audience === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAudience(opt.value)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-brand-orange bg-brand-orange/10 text-brand-dark'
                        : 'border-brand-light bg-surface hover:bg-surface-subtle text-brand-dark'
                    }`}
                  >
                    <span className={`material-symbols-outlined text-[20px] ${active ? 'text-brand-orange' : 'text-muted-text'}`}>
                      {opt.icon}
                    </span>
                    <div className="font-label text-label-md mt-1">{opt.label}</div>
                    <div className="text-[11px] text-muted-text leading-tight mt-0.5">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="notif-title" className="font-label text-label-sm text-brand-dark uppercase">
                Title
              </label>
              <span className="text-xs text-muted-text">{title.length}/100</span>
            </div>
            <input
              id="notif-title"
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Weekend Biryani Fest — 20% OFF!"
              className="w-full rounded-xl border border-brand-light bg-surface-subtle px-4 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="notif-body" className="font-label text-label-sm text-brand-dark uppercase">
                Message
              </label>
              <span className="text-xs text-muted-text">{body.length}/300</span>
            </div>
            <textarea
              id="notif-body"
              rows={3}
              maxLength={300}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write a short, clear promotional message for your users..."
              className="w-full rounded-xl border border-brand-light bg-surface-subtle px-4 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange resize-none"
              required
            />
          </div>

          <div>
            <label htmlFor="notif-route" className="block font-label text-label-sm text-brand-dark uppercase mb-1.5">
              Open Screen on Tap
            </label>
            <select
              id="notif-route"
              value={route}
              onChange={(e) => setRoute(e.target.value)}
              className="w-full rounded-xl border border-brand-light bg-surface-subtle px-4 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
            >
              <option value="/">Home Screen (/)</option>
              <option value="/notifications">Notifications (/notifications)</option>
              <option value="/orders">Orders (/orders)</option>
              <option value="/live-orders">Partner Live Orders (/live-orders)</option>
              <option value="/offer-zone">Partner Offer Zone (/offer-zone)</option>
              <option value="/earnings">Rider Earnings (/earnings)</option>
            </select>
          </div>

          {error && (
            <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <div className="font-label font-bold">Broadcast Complete</div>
              <div className="mt-1">
                Targeted: <strong>{result.targeted_users}</strong> users · Delivered: <strong>{result.push_sent}</strong>{' '}
                / {result.push_attempted} devices · Opted out: <strong>{result.skipped_by_preference}</strong> ·
                Invalid tokens cleaned: <strong>{result.invalid_removed}</strong>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-xs text-muted-text">
              Will reach up to <strong>{targetCount}</strong> active device{targetCount === 1 ? '' : 's'}.
            </span>
            <button
              type="submit"
              disabled={sending}
              className="px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
              <span>{sending ? 'Sending...' : 'Send Notification'}</span>
            </button>
          </div>
        </form>

        {/* Preview Card */}
        <div className="bg-surface rounded-2xl border border-brand-light p-6 flex flex-col gap-4 h-fit">
          <div className="font-label text-label-sm text-muted-text uppercase">Android Preview</div>
          <div className="rounded-2xl bg-brand-dark text-white p-4 shadow-lg flex items-start gap-3">
            <img src="/decuise-logo.png" alt="decuIse" className="w-9 h-9 rounded-full object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-white/60">decuIse • now</span>
              </div>
              <div className="font-label text-[13px] font-bold mt-0.5 break-words">
                {title.trim() || 'Notification Title'}
              </div>
              <div className="text-[12px] text-white/80 mt-0.5 break-words">
                {body.trim() || 'Your promotional message will appear here on the user’s phone.'}
              </div>
            </div>
          </div>
          <p className="text-xs text-muted-text">
            All broadcast notifications are automatically deleted from the database after 7 days by the daily cleanup job.
          </p>
        </div>
      </div>

      {/* Broadcast History */}
      <div className="bg-surface rounded-2xl border border-brand-light p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-headline text-headline-sm text-brand-dark">Recent Broadcasts</h3>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="text-xs font-label text-brand-orange hover:underline"
          >
            Refresh
          </button>
        </div>
        {history.length === 0 ? (
          <div className="text-sm text-muted-text py-6 text-center">No marketing broadcasts sent yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-brand-light text-xs font-label text-muted-text uppercase">
                  <th className="py-2 pr-4">Date (UTC)</th>
                  <th className="py-2 pr-4">Audience</th>
                  <th className="py-2 pr-4">Title</th>
                  <th className="py-2 pr-4">Delivered</th>
                  <th className="py-2">Opted Out</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => {
                  let d: Record<string, unknown> = {};
                  try {
                    d = JSON.parse(h.details_json || '{}');
                  } catch {
                    d = {};
                  }
                  return (
                    <tr key={h.id} className="border-b border-brand-light/60 last:border-b-0">
                      <td className="py-3 pr-4 text-xs text-muted-text whitespace-nowrap">
                        {h.created_at.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td className="py-3 pr-4 font-label text-xs uppercase">{String(d.audience || 'ALL')}</td>
                      <td className="py-3 pr-4 font-medium text-brand-dark">{String(d.title || '—')}</td>
                      <td className="py-3 pr-4">
                        {String(d.push_sent ?? 0)} / {String(d.push_attempted ?? 0)}
                      </td>
                      <td className="py-3">{String(d.skipped_by_preference ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
