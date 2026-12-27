import React, { useEffect, useState } from 'react';
import { PlatformSettings } from '@decuise/shared-types';
import { apiClient } from '../lib/env';

type TabKey = 'overview' | 'upi' | 'branding' | 'observers' | 'security' | 'tickets';

interface GenericRecord {
  [key: string]: unknown;
}

interface OverviewPayload {
  connected?: boolean;
  health?: GenericRecord;
  queue?: { activeSlot?: GenericRecord | null; waitingQueue?: GenericRecord[] };
  observers?: GenericRecord;
  upi_accounts?: { accounts?: Array<{ id: string; upiId: string; payeeName?: string; isActive?: boolean; isMerchantEnabled?: boolean }> } | Array<{ id: string; upiId: string; payeeName?: string; isActive?: boolean; isMerchantEnabled?: boolean }>;
  payments?: { payments?: Array<{ id: string; orderId?: string; amount?: string; status?: string; method?: string; utr?: string; createdAt?: string }> } | Array<{ id: string; orderId?: string; amount?: string; status?: string; method?: string; utr?: string; createdAt?: string }>;
}

const TABS: Array<{ key: TabKey; label: string; icon: string }> = [
  { key: 'overview', label: 'Overview & Live', icon: 'dashboard' },
  { key: 'upi', label: 'UPI Accounts', icon: 'qr_code_2' },
  { key: 'branding', label: 'Branding & Keys', icon: 'palette' },
  { key: 'observers', label: 'Observers', icon: 'sensors' },
  { key: 'security', label: 'Security & Devices', icon: 'security' },
  { key: 'tickets', label: 'Tickets & Customers', icon: 'support_agent' },
];

export const DecuisePayHub: React.FC = () => {
  const [tab, setTab] = useState<TabKey>('overview');
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // UPI tab
  const [newVpa, setNewVpa] = useState('');
  const [newPayee, setNewPayee] = useState('decuise');
  const [upiSettings, setUpiSettings] = useState<GenericRecord>({});

  // Branding tab
  const [brandAppName, setBrandAppName] = useState('Decuise Pay');
  const [brandMerchantName, setBrandMerchantName] = useState('decuise');
  const [brandBadge, setBrandBadge] = useState('Decuise Pay Verified');
  const [brandColor, setBrandColor] = useState('#FA2F01');
  const [brandEmail, setBrandEmail] = useState('decuise.org@gmail.com');

  // Observers tab
  const [observers, setObservers] = useState<GenericRecord | null>(null);
  const [gmailStatus, setGmailStatus] = useState<GenericRecord | null>(null);
  const [gmailClientId, setGmailClientId] = useState('');
  const [gmailClientSecret, setGmailClientSecret] = useState('');
  const [gmailEmail, setGmailEmail] = useState('');
  const [waStatus, setWaStatus] = useState<GenericRecord | null>(null);
  const [waQr, setWaQr] = useState<string>('');
  const [waPhone, setWaPhone] = useState('');
  const [waPairingCode, setWaPairingCode] = useState('');
  const [waTestTo, setWaTestTo] = useState('');
  const [waTestMsg, setWaTestMsg] = useState('Decuise Pay WhatsApp observer test.');
  const [smsDevices, setSmsDevices] = useState<GenericRecord[]>([]);
  const [smsQrSvg, setSmsQrSvg] = useState('');
  const [smsToken, setSmsToken] = useState('');
  const [smsGatewayUrl, setSmsGatewayUrl] = useState('');

  // Security tab
  const [bannedUsers, setBannedUsers] = useState<GenericRecord[]>([]);
  const [securityEvents, setSecurityEvents] = useState<GenericRecord[]>([]);
  const [banTarget, setBanTarget] = useState('');
  const [banReason, setBanReason] = useState('');

  // Tickets & Customers tab
  const [tickets, setTickets] = useState<GenericRecord[]>([]);
  const [customers, setCustomers] = useState<GenericRecord[]>([]);

  // Counter pending
  const [counterPending, setCounterPending] = useState<GenericRecord[]>([]);

  const clearBanner = () => {
    setStatusMsg('');
    setErrorMsg('');
  };

  const loadOverview = async () => {
    setLoading(true);
    clearBanner();
    try {
      const setRes = await apiClient.get<PlatformSettings>('/api/v1/admin/settings');
      setSettings(setRes.data ?? null);
      try {
        const ovRes = await apiClient.get<OverviewPayload>('/api/v1/admin/youpi/overview');
        setOverview(ovRes.data ?? null);
      } catch (err) {
        setOverview(null);
        setErrorMsg(err instanceof Error ? err.message : 'Decuise Pay engine is not connected.');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadTabData = async (target: TabKey) => {
    if (!overview?.connected && target !== 'overview' && target !== 'branding') return;
    try {
      if (target === 'overview') {
        const cp = await apiClient.get<GenericRecord>('/api/v1/admin/youpi/counter-pending');
        const list = (cp.data?.items || cp.data?.payments || cp.data?.pending || cp.data) as unknown;
        setCounterPending(Array.isArray(list) ? (list as GenericRecord[]) : []);
      } else if (target === 'upi') {
        const us = await apiClient.get<GenericRecord>('/api/v1/admin/youpi/upi-settings');
        setUpiSettings(us.data ?? {});
      } else if (target === 'branding') {
        const all = await apiClient.get<GenericRecord>('/api/v1/admin/youpi/all-settings');
        const b = (all.data?.branding || {}) as GenericRecord;
        if (b.appName) setBrandAppName(String(b.appName));
        if (b.merchantName) setBrandMerchantName(String(b.merchantName));
        if (b.trustBadgeText) setBrandBadge(String(b.trustBadgeText));
        if (b.primaryColor) setBrandColor(String(b.primaryColor));
        if (b.supportEmail) setBrandEmail(String(b.supportEmail));
      } else if (target === 'observers') {
        const [obsRes, gmRes, waRes, smsRes] = await Promise.allSettled([
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/observers'),
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/gmail/credentials'),
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/whatsapp/status'),
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/sms-gateway/devices'),
        ]);
        if (obsRes.status === 'fulfilled') setObservers(obsRes.value.data ?? null);
        if (gmRes.status === 'fulfilled') {
          const g = gmRes.value.data ?? null;
          setGmailStatus(g);
          if (g?.clientId) setGmailClientId(String(g.clientId));
          if (g?.connectedEmail) setGmailEmail(String(g.connectedEmail));
        }
        if (waRes.status === 'fulfilled') setWaStatus(waRes.value.data ?? null);
        if (smsRes.status === 'fulfilled') {
          const arr = smsRes.value.data?.devices;
          setSmsDevices(Array.isArray(arr) ? (arr as GenericRecord[]) : []);
        }
      } else if (target === 'security') {
        const [banRes, evRes] = await Promise.allSettled([
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/security/banned-users'),
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/security/events'),
        ]);
        if (banRes.status === 'fulfilled') {
          const d = banRes.value.data;
          const arr = Array.isArray(d) ? d : ((d?.bannedUsers || d?.users || d?.items || []) as GenericRecord[]);
          setBannedUsers(arr);
        }
        if (evRes.status === 'fulfilled') {
          const d = evRes.value.data;
          const arr = Array.isArray(d) ? d : ((d?.events || d?.items || []) as GenericRecord[]);
          setSecurityEvents(arr);
        }
      } else if (target === 'tickets') {
        const [tkRes, cuRes] = await Promise.allSettled([
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/tickets'),
          apiClient.get<GenericRecord>('/api/v1/admin/youpi/customers'),
        ]);
        if (tkRes.status === 'fulfilled') {
          const d = tkRes.value.data;
          setTickets(Array.isArray(d) ? d : ((d?.tickets || d?.items || []) as GenericRecord[]));
        }
        if (cuRes.status === 'fulfilled') {
          const d = cuRes.value.data;
          setCustomers(Array.isArray(d) ? d : ((d?.customers || d?.items || []) as GenericRecord[]));
        }
      }
    } catch {
      // Keep UI responsive if an optional endpoint is empty
    }
  };

  useEffect(() => {
    void loadOverview();
  }, []);

  useEffect(() => {
    if (overview?.connected) void loadTabData(tab);
  }, [tab, overview?.connected]);

  // Poll WhatsApp status every 5s while on Observers tab so pairing/disconnect updates live
  useEffect(() => {
    if (tab !== 'observers' || !overview?.connected) return;
    const id = window.setInterval(() => {
      void apiClient
        .get<GenericRecord>('/api/v1/admin/youpi/whatsapp/status')
        .then((res) => {
          const w = res.data ?? null;
          setWaStatus(w);
          const st = String(w?.status || '').toUpperCase();
          if (st === 'CONNECTED') {
            setWaPairingCode('');
            setWaQr('');
          } else {
            if (w?.pairingCode) setWaPairingCode(String(w.pairingCode));
            if (w?.qrCode) setWaQr(String(w.qrCode));
          }
        })
        .catch(() => {});
    }, 5000);
    return () => window.clearInterval(id);
  }, [tab, overview?.connected]);

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    clearBanner();
    try {
      await fn();
      setStatusMsg(successMessage);
      await loadOverview();
      await loadTabData(tab);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleMethod = (field: 'youpi_enabled' | 'upi_enabled' | 'cod_enabled') => {
    if (!settings) return;
    const nextVal = !(settings[field] ?? (field === 'youpi_enabled' ? false : true));
    const label = field === 'youpi_enabled' ? 'Decuise Pay' : field === 'upi_enabled' ? 'Direct UPI QR' : 'Cash on Delivery';
    return runAction(async () => {
      const res = await apiClient.put<PlatformSettings>('/api/v1/admin/settings', { ...settings, [field]: nextVal });
      if (res.data) setSettings(res.data);
    }, `${label} is now ${nextVal ? 'ENABLED' : 'STOPPED'}.`);
  };

  const saveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    return runAction(async () => {
      const res = await apiClient.put<PlatformSettings>('/api/v1/admin/settings', settings);
      if (res.data) setSettings(res.data);
    }, 'Decuise Pay connection settings saved.');
  };

  const saveBrandingToEngine = (e: React.FormEvent) => {
    e.preventDefault();
    return runAction(async () => {
      await apiClient.post('/api/v1/admin/youpi/all-settings', {
        branding: {
          appName: brandAppName.trim() || 'Decuise Pay',
          merchantName: brandMerchantName.trim() || 'decuise',
          trustBadgeText: brandBadge.trim() || 'Decuise Pay Verified',
          primaryColor: brandColor.trim() || '#FA2F01',
          supportEmail: brandEmail.trim() || 'decuise.org@gmail.com',
          footerGuarantee: `100% Payment Protection by ${brandAppName.trim() || 'Decuise Pay'}`,
        },
      });
    }, 'Checkout branding synced directly to Decuise Pay engine DB.');
  };

  const upiList = Array.isArray(overview?.upi_accounts)
    ? overview.upi_accounts
    : overview?.upi_accounts?.accounts ?? [];
  const paymentList = Array.isArray(overview?.payments)
    ? overview.payments
    : overview?.payments?.payments ?? [];
  const waitingCount = overview?.queue?.waitingQueue?.length ?? 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Header & Connection Status */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="font-display text-headline-md text-brand-dark">Decuise Pay — Unified Control Center</h1>
            <p className="font-body text-body-sm text-muted-text">
              Every payment gateway operation lives here. No separate legacy admin panel required.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full font-label text-label-sm ${
                overview?.connected ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
              }`}
            >
              {overview?.connected ? 'Engine Connected' : 'Engine Offline'}
            </span>
            <button
              type="button"
              disabled={loading || busy}
              onClick={() => void loadOverview()}
              className="px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-t border-brand-light pt-3">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-label-sm transition-colors ${
                  active
                    ? 'bg-brand-orange text-on-brand-orange'
                    : 'bg-surface-subtle border border-brand-light text-brand-dark hover:border-brand-dark'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{t.icon}</span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {statusMsg && <div className="mt-3 p-3 rounded-DEFAULT bg-success/10 text-success font-label text-label-sm">{statusMsg}</div>}
        {errorMsg && <div className="mt-3 p-3 rounded-DEFAULT bg-error/10 text-error font-label text-label-sm">{errorMsg}</div>}
      </div>

      {/* TAB 1: OVERVIEW & LIVE CONTROLS */}
      {tab === 'overview' && settings && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              { key: 'youpi_enabled' as const, title: 'Decuise Pay', desc: 'Instant UPI checkout engine', enabled: settings.youpi_enabled ?? false },
              { key: 'upi_enabled' as const, title: 'Direct UPI QR', desc: 'Zero-fee fallback QR checkout', enabled: settings.upi_enabled ?? true },
              { key: 'cod_enabled' as const, title: 'Cash on Delivery', desc: 'Pay cash on delivery', enabled: settings.cod_enabled ?? true },
            ].map((m) => (
              <div key={m.key} className="bg-surface border border-brand-light rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="font-label text-label-md text-brand-dark">{m.title}</div>
                  <div className="font-body text-body-xs text-muted-text">{m.desc}</div>
                  <div className={`font-label text-label-sm mt-1 ${m.enabled ? 'text-success' : 'text-error'}`}>
                    {m.enabled ? 'ENABLED' : 'STOPPED'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleMethod(m.key)}
                  className={`px-4 py-1.5 rounded-full font-label text-label-sm ${
                    m.enabled ? 'bg-error/10 text-error border border-error/30' : 'bg-brand-orange text-on-brand-orange'
                  }`}
                >
                  {m.enabled ? 'Stop' : 'Enable'}
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-surface border border-brand-light rounded-xl p-4">
              <div className="font-label text-label-sm text-muted-text uppercase">Active Checkout Slot</div>
              <div className="font-display text-headline-md text-brand-dark mt-1">{overview?.queue?.activeSlot ? 'BUSY' : 'FREE'}</div>
            </div>
            <div className="bg-surface border border-brand-light rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="font-label text-label-sm text-muted-text uppercase">Waiting Queue</div>
                <div className="font-display text-headline-md text-brand-dark mt-1 tabular-nums">{waitingCount}</div>
              </div>
              <button
                type="button"
                disabled={busy || !overview?.connected}
                onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/queue/clear'); }, 'Waiting queue cleared.')}
                className="px-3.5 py-1.5 rounded-full bg-error/10 text-error font-label text-label-sm disabled:opacity-50"
              >
                Clear Queue
              </button>
            </div>
            <div className="bg-surface border border-brand-light rounded-xl p-4">
              <div className="font-label text-label-sm text-muted-text uppercase">Counter Pending</div>
              <div className="font-display text-headline-md text-brand-dark mt-1 tabular-nums">{counterPending.length}</div>
            </div>
          </div>

          {counterPending.length > 0 && (
            <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
              <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Pending Counter Verifications</h2>
              <div className="flex flex-col gap-2">
                {counterPending.map((item) => {
                  const pid = String(item.paymentId || item.id || '');
                  return (
                    <div key={pid} className="p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-wrap items-center justify-between gap-2">
                      <div className="font-body text-body-sm">
                        <span className="font-mono font-semibold">{pid}</span> · Order {String(item.orderId || '—')} · ₹{String(item.amount || '0')}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/counter-confirm', { paymentId: pid, operatorId: 'decuise-admin' }); }, `Approved payment ${pid}.`)}
                          className="px-3.5 py-1 rounded-full bg-success text-on-success font-label text-label-sm"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/counter-decline', { paymentId: pid, operatorId: 'decuise-admin' }); }, `Declined payment ${pid}.`)}
                          className="px-3.5 py-1 rounded-full bg-error/10 text-error font-label text-label-sm"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
            <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Live Gateway Sessions</h2>
            <table className="w-full text-left font-body text-body-sm">
              <thead>
                <tr className="border-b border-brand-light">
                  <th className="py-2 pr-3">Payment ID</th>
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">UTR</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {paymentList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-4 text-muted-text">
                      {overview?.connected ? 'No active gateway sessions.' : 'Connect Decuise Pay engine to view live sessions.'}
                    </td>
                  </tr>
                ) : (
                  paymentList.slice(0, 25).map((p) => {
                    const terminal = ['SUCCESS', 'RECONCILED', 'FAILED', 'EXPIRED', 'CANCELLED'].includes(String(p.status || '').toUpperCase());
                    return (
                      <tr key={p.id} className="border-b border-brand-light">
                        <td className="py-2 pr-3 font-mono text-body-xs">{p.id}</td>
                        <td className="py-2 pr-3 font-mono text-body-xs">{p.orderId || '—'}</td>
                        <td className="py-2 pr-3">{p.method || 'UPI'}</td>
                        <td className="py-2 pr-3 font-mono text-body-xs">{p.utr || '—'}</td>
                        <td className="py-2 pr-3 tabular-nums">₹{p.amount || '0.00'}</td>
                        <td className="py-2 pr-3 font-label text-label-sm">{p.status}</td>
                        <td className="py-2">
                          {!terminal && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void runAction(async () => { await apiClient.post(`/api/v1/admin/youpi/payments/${p.id}/confirm`); }, `Confirmed payment ${p.id}.`)}
                              className="px-3 py-1 rounded-full bg-success text-on-success font-label text-label-sm"
                            >
                              Confirm
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: UPI ACCOUNTS */}
      {tab === 'upi' && (
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Receiving UPI Accounts (VPAs)</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newVpa.trim()) return;
              void runAction(async () => {
                await apiClient.post('/api/v1/admin/youpi/upi-accounts', {
                  upiId: newVpa.trim(),
                  payeeName: newPayee.trim() || 'decuise',
                  isActive: true,
                });
                setNewVpa('');
              }, 'Receiving UPI VPA added to Decuise Pay.');
            }}
            className="flex flex-wrap gap-2 mb-4"
          >
            <input placeholder="UPI ID (e.g. name@ybl)" value={newVpa} onChange={(e) => setNewVpa(e.target.value)} className="flex-1 min-w-[200px] rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <input placeholder="Payee Name" value={newPayee} onChange={(e) => setNewPayee(e.target.value)} className="w-40 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <button type="submit" disabled={busy || !overview?.connected} className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm disabled:opacity-50">
              Add VPA
            </button>
          </form>

          {upiList.length === 0 ? (
            <p className="font-body text-body-sm text-muted-text">No VPAs loaded yet.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {upiList.map((acc) => (
                <div key={acc.id} className="p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-body-sm font-semibold text-brand-dark">{acc.upiId}</div>
                    <div className="font-body text-body-xs text-muted-text">
                      {acc.payeeName || 'decuise'} · {acc.isActive ? 'ACTIVE' : acc.isMerchantEnabled ? 'ENABLED' : 'DISABLED'}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {!acc.isActive && (
                      <button type="button" disabled={busy} onClick={() => void runAction(async () => { await apiClient.post(`/api/v1/admin/youpi/upi-accounts/${acc.id}/activate`); }, 'VPA activated.')} className="px-3 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">
                        Activate
                      </button>
                    )}
                    <button type="button" disabled={busy} onClick={() => void runAction(async () => { await apiClient.post(`/api/v1/admin/youpi/upi-accounts/${acc.id}/toggle`); }, 'VPA toggled.')} className="px-3 py-1 rounded-full bg-surface border border-brand-light font-label text-label-sm">
                      Toggle
                    </button>
                    <button type="button" disabled={busy} onClick={() => void runAction(async () => { await apiClient.delete(`/api/v1/admin/youpi/upi-accounts/${acc.id}`); }, 'VPA deleted.')} className="px-3 py-1 rounded-full bg-error/10 text-error font-label text-label-sm">
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {Object.keys(upiSettings).length > 0 && (
            <pre className="mt-4 p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light text-xs overflow-x-auto">
              {JSON.stringify(upiSettings, null, 2)}
            </pre>
          )}
        </div>
      )}

      {/* TAB 3: BRANDING & KEYS */}
      {tab === 'branding' && settings && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          <form onSubmit={saveBrandingToEngine} className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-brand-dark">Checkout Branding (Live DB Sync)</h2>
            <p className="font-body text-body-xs text-muted-text">
              Updates the Decuise Pay checkout database directly so <code>pay.decuise.in</code> uses your exact brand &amp; orange.
            </p>
            <input placeholder="Gateway Name" value={brandAppName} onChange={(e) => setBrandAppName(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <input placeholder="Merchant Display Name" value={brandMerchantName} onChange={(e) => setBrandMerchantName(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <input placeholder="Verified Badge Text" value={brandBadge} onChange={(e) => setBrandBadge(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <div className="flex gap-2 items-center">
              <input type="color" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} className="h-9 w-12 rounded border border-brand-light" />
              <input placeholder="#FA2F01" value={brandColor} onChange={(e) => setBrandColor(e.target.value)} className="flex-1 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm font-mono" />
            </div>
            <input placeholder="Support Email" value={brandEmail} onChange={(e) => setBrandEmail(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <button type="submit" disabled={busy || !overview?.connected} className="self-start px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm disabled:opacity-50">
              Sync Branding to Checkout
            </button>
          </form>

          <form onSubmit={saveConfig} className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-brand-dark">Engine Connection &amp; Keys</h2>
            <input placeholder="Decuise Pay API URL (e.g. https://pay.decuise.in)" value={settings.youpi_api_url ?? ''} onChange={(e) => setSettings({ ...settings, youpi_api_url: e.target.value })} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <input placeholder="Merchant ID (X-Merchant-Id)" value={settings.youpi_merchant_id ?? ''} onChange={(e) => setSettings({ ...settings, youpi_merchant_id: e.target.value })} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <input type="password" placeholder="Admin API Token (leave blank to keep)" value={settings.youpi_admin_token ?? ''} onChange={(e) => setSettings({ ...settings, youpi_admin_token: e.target.value })} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <input type="password" placeholder="Merchant API Key (leave blank to keep)" value={settings.youpi_api_key ?? ''} onChange={(e) => setSettings({ ...settings, youpi_api_key: e.target.value })} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <input type="password" placeholder="Webhook Secret (leave blank to keep)" value={settings.youpi_webhook_secret ?? ''} onChange={(e) => setSettings({ ...settings, youpi_webhook_secret: e.target.value })} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">
                Save Config
              </button>
              <button type="button" disabled={busy} onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/payments/test-youpi'); }, 'Connected to Decuise Pay engine.')} className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
                Test Connection
              </button>
              <button type="button" disabled={busy || !overview?.connected} onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/rotate-keys', { target: 'api_key' }); }, 'API key rotated & synced.')} className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm disabled:opacity-50">
                Rotate API Key
              </button>
              <button type="button" disabled={busy || !overview?.connected} onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/rotate-keys', { target: 'webhook_secret' }); }, 'Webhook secret rotated & synced.')} className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm disabled:opacity-50">
                Rotate Webhook Secret
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: OBSERVERS */}
      {tab === 'observers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-headline-sm text-brand-dark">Gmail Observer</h2>
                <p className="font-body text-body-xs text-muted-text">
                  Connected: <strong>{String(gmailStatus?.connectedEmail || 'Not linked')}</strong>
                </p>
              </div>
              <button type="button" disabled={busy || !overview?.connected} onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/gmail/test'); }, 'Gmail observer test triggered.')} className="px-3.5 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
                Test Gmail
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiClient.post('/api/v1/admin/youpi/gmail/credentials', {
                    clientId: gmailClientId.trim() || undefined,
                    clientSecret: gmailClientSecret.trim() || undefined,
                    connectedEmail: gmailEmail.trim() || null,
                  });
                  setGmailClientSecret('');
                }, 'Gmail credentials updated.');
              }}
              className="flex flex-col gap-2"
            >
              <input placeholder="Google OAuth Client ID" value={gmailClientId} onChange={(e) => setGmailClientId(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
              <input type="password" placeholder="Google OAuth Client Secret (leave blank to keep)" value={gmailClientSecret} onChange={(e) => setGmailClientSecret(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
              <input placeholder="Gmail Address (e.g. you@gmail.com)" value={gmailEmail} onChange={(e) => setGmailEmail(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="submit" disabled={busy || !overview?.connected} className="px-4 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm disabled:opacity-50">
                  Save Gmail Config
                </button>
                <button
                  type="button"
                  disabled={busy || !overview?.connected}
                  onClick={() => void runAction(async () => {
                    const r = await apiClient.get<GenericRecord>('/api/v1/admin/youpi/gmail/oauth/start');
                    const url = String(r.data?.authUrl || '');
                    if (!url) throw new Error('No OAuth URL returned. Save Client ID first.');
                    window.open(url, '_blank', 'noopener,noreferrer');
                  }, 'Opened Google OAuth login in a new tab to link your new Gmail.')}
                  className="px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark disabled:opacity-50"
                >
                  Link / Switch Gmail (OAuth)
                </button>
                <button type="button" disabled={busy || !overview?.connected} onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/gmail/disconnect'); setGmailEmail(''); }, 'Old Gmail account disconnected.')} className="px-4 py-1.5 rounded-full bg-error/10 text-error font-label text-label-sm disabled:opacity-50">
                  Disconnect
                </button>
              </div>
            </form>
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-text">Raw Gmail / SMS Observer Status</summary>
              <pre className="mt-2 p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light overflow-x-auto max-h-48">
                {JSON.stringify({ observers, gmail: gmailStatus }, null, 2)}
              </pre>
            </details>
          </div>

          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
            {(() => {
              const st = String(waStatus?.status || 'DISCONNECTED').toUpperCase();
              const connectedNum = String(waStatus?.phoneNumber || waStatus?.pairingPhone || '').trim();
              const isConnected = st === 'CONNECTED';
              const badgeCls = isConnected
                ? 'bg-success/15 text-success'
                : st === 'PAIRING_CODE_READY' || st === 'QR_READY' || st === 'CONNECTING'
                  ? 'bg-orange-tint text-on-orange-tint'
                  : 'bg-surface-subtle text-muted-text';
              return (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-headline text-headline-sm text-brand-dark">WhatsApp Observer</h2>
                    <p className="font-body text-body-xs text-muted-text mt-0.5">
                      {isConnected
                        ? <>Linked device: <strong className="font-mono text-brand-dark">+{connectedNum.replace(/^\+/, '')}</strong></>
                        : 'No device linked. Add one via Pairing Code or QR below.'}
                    </p>
                  </div>
                  <span className={`px-3 py-1 rounded-full font-label text-label-sm ${badgeCls}`}>{st}</span>
                </div>
              );
            })()}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !overview?.connected}
                onClick={() => void runAction(async () => {
                  let r = await apiClient.get<GenericRecord>('/api/v1/admin/youpi/whatsapp/qr');
                  let qr = String(r.data?.qr || r.data?.qrCode || '');
                  if (!qr) {
                    await apiClient.post('/api/v1/admin/youpi/whatsapp/reconnect');
                    await new Promise((res) => setTimeout(res, 2000));
                    r = await apiClient.get<GenericRecord>('/api/v1/admin/youpi/whatsapp/qr');
                    qr = String(r.data?.qr || r.data?.qrCode || '');
                  }
                  if (!qr) throw new Error('QR is still generating — wait a couple seconds and click Load QR again.');
                  setWaQr(qr);
                  setWaPairingCode('');
                }, 'WhatsApp QR ready. Scan in WhatsApp > Linked Devices.')}
                className="px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm disabled:opacity-50"
              >
                Load QR
              </button>
              <button type="button" disabled={busy || !overview?.connected} onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/whatsapp/reconnect'); }, 'WhatsApp reconnect requested.')} className="px-3.5 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm disabled:opacity-50">
                Reconnect
              </button>
              <button
                type="button"
                disabled={busy || !overview?.connected}
                onClick={() => void runAction(async () => {
                  await apiClient.post('/api/v1/admin/youpi/whatsapp/disconnect');
                  setWaQr('');
                  setWaPairingCode('');
                  setWaStatus({ status: 'DISCONNECTED', phoneNumber: null });
                }, 'WhatsApp device removed and session wiped. Ready to link a new number.')}
                className="px-3.5 py-1.5 rounded-full bg-error/10 border border-error/30 text-error font-label text-label-sm disabled:opacity-50"
              >
                Remove Device / Disconnect
              </button>
            </div>
            <div className="flex gap-2">
              <input placeholder="New WhatsApp Number (e.g. 9490998678 or 919490998678)" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} className="flex-1 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
              <button
                type="button"
                disabled={busy || !waPhone.trim() || !overview?.connected}
                onClick={() => void runAction(async () => {
                  const r = await apiClient.post<GenericRecord>('/api/v1/admin/youpi/whatsapp/pairing-code', { phoneNumber: waPhone.trim() });
                  const code = String(r.data?.pairingCode || '');
                  if (!code) throw new Error('No pairing code returned. Please try again.');
                  setWaPairingCode(code);
                  setWaQr('');
                }, 'Pairing code generated! Enter it in WhatsApp > Linked Devices > Link with phone number.')}
                className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark disabled:opacity-50"
              >
                Get Code
              </button>
            </div>
            {waPairingCode && (
              <div className="p-3 rounded-DEFAULT bg-orange-tint border border-brand-orange text-center">
                <div className="font-label text-label-sm text-on-orange-tint">8-DIGIT PAIRING CODE</div>
                <div className="font-mono text-headline-md font-bold text-brand-dark tracking-widest mt-1">
                  {waPairingCode.length === 8 ? `${waPairingCode.slice(0, 4)}-${waPairingCode.slice(4)}` : waPairingCode}
                </div>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard?.writeText(waPairingCode.replace(/[^A-Z0-9]/gi, ''))}
                  className="mt-2 px-3 py-1 rounded-full bg-surface border border-brand-light font-label text-label-sm hover:border-brand-dark"
                >
                  Copy Code
                </button>
              </div>
            )}
            {waQr && <img src={waQr.startsWith('data:') ? waQr : `data:image/png;base64,${waQr}`} alt="WhatsApp QR" className="w-48 h-48 border border-brand-light rounded-DEFAULT" />}
            <div className="border-t border-brand-light pt-3 flex flex-col gap-2">
              <div className="font-label text-label-sm text-muted-text uppercase">Send Test Message</div>
              <div className="flex gap-2">
                <input placeholder="Recipient (e.g. 919876543210)" value={waTestTo} onChange={(e) => setWaTestTo(e.target.value)} className="flex-1 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-1.5 text-body-sm" />
                <button
                  type="button"
                  disabled={busy || !waTestTo.trim() || !overview?.connected}
                  onClick={() => void runAction(async () => {
                    await apiClient.post('/api/v1/admin/youpi/whatsapp/test-message', { to: waTestTo.trim(), message: waTestMsg });
                  }, 'Test WhatsApp message sent.')}
                  className="px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm disabled:opacity-50"
                >
                  Send Test
                </button>
              </div>
              <input placeholder="Message" value={waTestMsg} onChange={(e) => setWaTestMsg(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-1.5 text-body-sm" />
            </div>
            <details className="text-xs">
              <summary className="cursor-pointer text-muted-text">Raw WhatsApp Status</summary>
              <pre className="mt-2 p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light overflow-x-auto max-h-40">
                {JSON.stringify(waStatus, null, 2)}
              </pre>
            </details>
          </div>

          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-headline text-headline-sm text-brand-dark">Android SMS Observer (Decuise SMS Observer APK)</h2>
                <p className="font-body text-body-xs text-muted-text mt-0.5">
                  Pair your phone by scanning the Pairing QR in the <strong>Decuise SMS Observer</strong> app, or use the Enrollment Token below.
                </p>
              </div>
              <button
                type="button"
                disabled={busy || !overview?.connected}
                onClick={() => void runAction(async () => {
                  const r = await apiClient.get<GenericRecord>('/api/v1/admin/youpi/sms-gateway/pair-qr');
                  const d = r.data ?? {};
                  setSmsQrSvg(String(d.qrSvg || d.pairingQrSvg || ''));
                  setSmsToken(String(d.enrollmentToken || d.token || ''));
                  setSmsGatewayUrl(String(d.gatewayUrl || d.serverUrl || ''));
                  if (Array.isArray(d.devices)) setSmsDevices(d.devices as GenericRecord[]);
                }, 'Android SMS Pairing QR & Enrollment Token generated (valid 10 mins).')}
                className="px-4 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm disabled:opacity-50"
              >
                Generate Pairing QR &amp; Token
              </button>
            </div>

            {(smsQrSvg || smsToken) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-DEFAULT bg-surface-subtle border border-brand-light items-center">
                {smsQrSvg && (
                  <div className="flex flex-col items-center gap-2">
                    <div
                      className="bg-white p-3 rounded-DEFAULT border border-brand-light w-56 h-56 flex items-center justify-center overflow-hidden [&>svg]:w-full [&>svg]:h-full"
                      dangerouslySetInnerHTML={{ __html: smsQrSvg }}
                    />
                    <span className="font-body text-body-xs text-muted-text">Scan inside Decuise SMS Observer → SCAN PAIRING QR</span>
                  </div>
                )}
                {smsToken && (
                  <div className="flex flex-col gap-2">
                    <div className="font-label text-label-sm text-brand-dark">Manual Pairing Credentials</div>
                    <div className="p-2.5 rounded-DEFAULT bg-surface border border-brand-light font-mono text-xs break-all">
                      <strong>URL:</strong> {smsGatewayUrl || 'https://pay.decuise.in'}
                    </div>
                    <div className="p-2.5 rounded-DEFAULT bg-surface border border-brand-light font-mono text-xs break-all">
                      <strong>Enrollment Token:</strong> {smsToken}
                    </div>
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard?.writeText(smsToken)}
                      className="self-start px-3.5 py-1.5 rounded-full bg-surface border border-brand-light font-label text-label-sm hover:border-brand-dark"
                    >
                      Copy Enrollment Token
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-brand-light pt-3">
              <div className="font-label text-label-sm text-muted-text uppercase mb-2">
                Paired Android Devices ({smsDevices.length})
              </div>
              {smsDevices.length === 0 ? (
                <p className="font-body text-body-sm text-muted-text">No Android SMS observer phones paired yet.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {smsDevices.map((d) => {
                    const id = String(d.id || d.deviceId || '');
                    return (
                      <div key={id} className="p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-label text-label-md text-brand-dark">
                            {String(d.deviceName || d.deviceModel || 'Android Observer')}
                          </div>
                          <div className="font-mono text-body-xs text-muted-text">
                            ID: {id} · Last heartbeat: {String(d.lastHeartbeatAt || 'Just paired')}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runAction(async () => {
                            await apiClient.delete(`/api/v1/admin/youpi/sms-gateway/devices/${id}`);
                          }, `Removed Android SMS observer ${id}.`)}
                          className="px-3.5 py-1.5 rounded-full bg-error/10 border border-error/30 text-error font-label text-label-sm"
                        >
                          Remove Device
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SECURITY & DEVICES */}
      {tab === 'security' && (
        <div className="flex flex-col gap-4">
          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
            <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Device &amp; User Security (Ban / Unban)</h2>
            <div className="flex flex-wrap gap-2 mb-4">
              <input placeholder="Device ID / Customer ID / Email" value={banTarget} onChange={(e) => setBanTarget(e.target.value)} className="flex-1 min-w-[200px] rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
              <input placeholder="Reason" value={banReason} onChange={(e) => setBanReason(e.target.value)} className="flex-1 min-w-[160px] rounded-DEFAULT bg-surface-subtle border border-brand-light px-3 py-2 text-body-sm" />
              <button
                type="button"
                disabled={busy || !banTarget.trim()}
                onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/security/manual-ban', { target: banTarget.trim(), reason: banReason.trim() || 'Admin action' }); setBanTarget(''); }, 'Ban applied.')}
                className="px-4 py-2 rounded-full bg-error text-white font-label text-label-sm disabled:opacity-50"
              >
                Ban
              </button>
            </div>
            {bannedUsers.length === 0 ? (
              <p className="font-body text-body-sm text-muted-text">No banned or revoked devices/users.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {bannedUsers.map((u, idx) => {
                  const id = String(u.id || u.customerId || u.deviceId || idx);
                  return (
                    <div key={id} className="p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-body-xs">{JSON.stringify(u)}</div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction(async () => { await apiClient.post('/api/v1/admin/youpi/security/unban', { id, customerId: u.customerId, deviceId: u.deviceId }); }, `Unbanned ${id}.`)}
                        className="px-3.5 py-1 rounded-full bg-success text-on-success font-label text-label-sm"
                      >
                        Unban
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
            <h2 className="font-headline text-headline-sm text-brand-dark mb-2">Recent Security Events ({securityEvents.length})</h2>
            <pre className="p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light text-xs overflow-x-auto max-h-60">
              {JSON.stringify(securityEvents.slice(0, 30), null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 6: TICKETS & CUSTOMERS */}
      {tab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
            <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Gateway Tickets ({tickets.length})</h2>
            {tickets.length === 0 ? (
              <p className="font-body text-body-sm text-muted-text">No open gateway tickets.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {tickets.map((t, idx) => {
                  const id = String(t.id || idx);
                  return (
                    <div key={id} className="p-3 rounded-DEFAULT bg-surface-subtle border border-brand-light flex flex-wrap items-center justify-between gap-2">
                      <div className="font-body text-body-xs">{String(t.subject || t.message || id)} · <strong>{String(t.status || 'OPEN')}</strong></div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction(async () => { await apiClient.post(`/api/v1/admin/youpi/tickets/${id}/resolve`); }, `Ticket ${id} resolved.`)}
                        className="px-3 py-1 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm"
                      >
                        Resolve
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
            <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Gateway Customers ({customers.length})</h2>
            {customers.length === 0 ? (
              <p className="font-body text-body-sm text-muted-text">No registered gateway customers.</p>
            ) : (
              <div className="flex flex-col gap-2 max-h-80 overflow-y-auto">
                {customers.map((c, idx) => (
                  <div key={String(c.id || idx)} className="p-2.5 rounded-DEFAULT bg-surface-subtle border border-brand-light font-body text-body-xs">
                    <strong>{String(c.name || c.email || c.phone || c.id)}</strong> · {String(c.email || '')} {String(c.phone || '')}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
