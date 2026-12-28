import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Order, Rider, RiderEarning, RiderPayout } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useAuth } from '../context/AuthContext';
import { RiderShell } from '../components/RiderShell';
import { RiderRouteMap } from '../components/RiderRouteMap';
import { AvailableOrder, AvailableOrderCard } from '../components/AvailableOrderCard';
import { useOrderAlertSound } from '../lib/useOrderAlertSound';

interface RiderDashboardData {
  rider: Rider & { payout_account_summary?: string | null };
  available_orders: AvailableOrder[];
  active_orders: Order[];
  earnings: RiderEarning[];
  payouts: RiderPayout[];
}

export const RiderLoginPage: React.FC = () => {
  const { login, registerSelf } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [riderCode, setRiderCode] = useState('');
  const [vehicleType, setVehicleType] = useState('SCOOTER');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!fullName.trim()) return setError('Full name is required');
    if (phone.trim().length < 6) return setError('Valid phone number is required');
    if (riderCode.trim().length < 4) return setError('Rider code must be at least 4 characters');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(fullName, phone, riderCode);
        navigate('/');
      } else {
        const msg = await registerSelf(fullName, phone, riderCode, vehicleType);
        setNotice(msg);
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface-subtle min-h-screen flex items-center justify-center p-gutter-md font-body">
      <main className="w-full max-w-md bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex items-center gap-gutter-sm">
          <img src="/decuise-logo.png" alt="decuIse" className="w-10 h-10 rounded-full object-cover shrink-0" />
          <span className="font-headline text-headline-sm text-brand-dark">decuIse Rider</span>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-surface-subtle border border-brand-light">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`py-2 rounded-full font-label text-label-md transition-colors ${mode === 'login' ? 'bg-brand-orange text-on-brand-orange' : 'text-muted-text'}`}
          >
            Rider Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`py-2 rounded-full font-label text-label-md transition-colors ${mode === 'register' ? 'bg-brand-orange text-on-brand-orange' : 'text-muted-text'}`}
          >
            Join as Rider
          </button>
        </div>

        <div>
          <h1 className="font-headline text-headline-lg-mobile text-brand-dark">
            {mode === 'login' ? 'Rider Sign In' : 'Apply to Become a Rider'}
          </h1>
          <p className="font-body text-body-md text-muted-text mt-1">
            {mode === 'login'
              ? 'Sign in with your name, phone number, and rider code.'
              : 'Submit your details. Admin approval is required to activate your rider account.'}
          </p>
        </div>

        <form onSubmit={submit} className="flex flex-col gap-gutter-md">
          <input type="text" placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
          <input type="tel" placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
          <input type="password" placeholder="Rider Code" value={riderCode} onChange={(e) => setRiderCode(e.target.value)} minLength={4} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md font-mono" />
          {mode === 'register' && (
            <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md">
              <option value="SCOOTER">Scooter</option>
              <option value="BICYCLE">Bicycle</option>
              <option value="MOTORCYCLE">Motorcycle</option>
              <option value="CAR">Car</option>
            </select>
          )}
          {error && <p className="font-body text-body-sm text-error">{error}</p>}
          {notice && <p className="font-body text-body-sm text-success">{notice}</p>}
          <button type="submit" disabled={loading} className="py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg">
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Submit Application'}
          </button>
        </form>
      </main>
    </div>
  );
};

export const RiderDashboardPage: React.FC = () => {
  const [data, setData] = useState<RiderDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentConfirmedMap, setPaymentConfirmedMap] = useState<Record<string, boolean>>({});
  const [riderCoords, setRiderCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'sharing' | 'denied' | 'error'>('idle');
  const [lastPingAt, setLastPingAt] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]); // stores assignment_id (or order.id fallback)
  const lastSentRef = useRef<number>(0);

  // Grab rider's current GPS once on load so pickup distances show immediately on incoming requests
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setRiderCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
    );
  }, []);

  const load = async () => {
    try {
      const res = await apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard');
      if (res.data) {
        setData(res.data);
      }
    } catch {
      // Keep existing dashboard state on transient polling errors
    } finally {
      setLoading(false);
    }
  };

  const hasIncomingOrders = Boolean(
    data?.available_orders?.some((o) => !dismissedIds.includes(o.assignment_id || o.id))
  );
  const { blocked: soundBlocked, enableSound } = useOrderAlertSound(hasIncomingOrders);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, []);

  const activeOrderIdsKey = (data?.active_orders ?? [])
    .filter((o) => o.status === 'RIDER_ASSIGNED' || o.status === 'PICKED_UP' || o.status === 'OUT_FOR_DELIVERY')
    .map((o) => o.id)
    .join(',');

  const lastPingAccuracyRef = useRef<number>(Infinity);

  const sendLocationPing = async (lat: number, lng: number, force = false, accuracy?: number) => {
    const activeIds = activeOrderIdsKey ? activeOrderIdsKey.split(',') : [];
    if (activeIds.length === 0) return;

    // Ignore coarse IP-based desktop browser geolocation (e.g., > 2 km accuracy)
    // when we already have a reasonably accurate GPS fix so the rider pin never jumps cities.
    if (
      typeof accuracy === 'number' &&
      Number.isFinite(accuracy) &&
      accuracy > 2000 &&
      lastPingAccuracyRef.current <= 2000
    ) {
      return;
    }

    const now = Date.now();
    if (!force && now - lastSentRef.current < 5000) return;
    lastSentRef.current = now;
    if (typeof accuracy === 'number' && Number.isFinite(accuracy)) {
      lastPingAccuracyRef.current = accuracy;
    }
    setRiderCoords({ lat, lng });
    try {
      await Promise.all(
        activeIds.map((orderId) =>
          apiClient.post('/api/v1/riders/location', {
            order_id: orderId,
            latitude: lat,
            longitude: lng,
          })
        )
      );
      setGpsStatus('sharing');
      setLastPingAt(new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }));
    } catch {
      setGpsStatus('error');
    }
  };

  // Automatically watch and broadcast live GPS whenever an active delivery exists
  useEffect(() => {
    if (!activeOrderIdsKey) {
      setGpsStatus('idle');
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    setGpsStatus('sharing');
    // Immediately grab an initial GPS fix so customer tracking shows the rider right away
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void sendLocationPing(pos.coords.latitude, pos.coords.longitude, true, pos.coords.accuracy);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        void sendLocationPing(pos.coords.latitude, pos.coords.longitude, false, pos.coords.accuracy);
      },
      (err) => {
        setGpsStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    // Heartbeat ping every 8s in case the rider is stationary and watchPosition doesn't fire
    const heartbeat = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void sendLocationPing(pos.coords.latitude, pos.coords.longitude, false, pos.coords.accuracy);
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 8000, timeout: 10000 }
      );
    }, 8000);
    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(heartbeat);
    };
  }, [activeOrderIdsKey]);

  const pingNow = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => void sendLocationPing(pos.coords.latitude, pos.coords.longitude, true, pos.coords.accuracy),
      (err) => setGpsStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (loading) return <RiderShell><div className="p-8 text-center text-muted-text">Loading rider feed...</div></RiderShell>;
  if (!data) return <RiderShell><div className="p-8 text-center text-muted-text">Unable to load rider dashboard.</div></RiderShell>;

  const toggleOnline = async () => {
    const next = data.rider.availability === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
    await apiClient.post('/api/v1/riders/availability', { availability: next });
    await load();
  };

  const acceptOrder = async (orderId: string) => {
    setError('');
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/accept`);
      // Send an immediate GPS ping right after accepting so customer map shows rider instantly
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setRiderCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            void apiClient.post('/api/v1/riders/location', {
              order_id: orderId,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim delivery');
      await load();
    }
  };

  const rejectOrder = async (orderId: string, assignmentKey?: string) => {
    setError('');
    const key = assignmentKey || orderId;
    setDismissedIds((prev) => (prev.includes(key) ? prev : [...prev, key]));
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/reject`);
    } catch {
      // ignore if already expired/rotated
    } finally {
      await load();
    }
  };

  const expireOrder = async (orderId: string, assignmentKey?: string) => {
    const key = assignmentKey || orderId;
    // Immediately hide the expired card so it never stays stuck at 0s
    setDismissedIds((prev) => (prev.includes(key) ? prev : [...prev, key]));
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/reject`);
    } catch {
      // ignore if already expired/rotated
    } finally {
      await load();
    }
  };

  const advanceStatus = async (orderId: string, status: string, paymentConfirmed?: boolean) => {
    setError('');
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/status`, {
        status,
        payment_confirmed: paymentConfirmed,
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update delivery status');
    }
  };

  return (
    <RiderShell availability={data.rider.availability} onToggleAvailability={() => void toggleOnline()}>
      {/* Summary Cards */}
      <section className="grid grid-cols-2 gap-gutter-sm tabular-nums">
        <div className="bg-surface-subtle border border-brand-light rounded-lg p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm text-muted-text">Available Balance</span>
          <span className="font-headline text-headline-lg-mobile text-brand-dark">{formatMoney(data.rider.available_balance_minor)}</span>
          <span className="font-label text-label-sm text-on-purple-tint">Pending: {formatMoney(data.rider.pending_balance_minor)}</span>
        </div>
        <div className="bg-surface-subtle border border-brand-light rounded-lg p-gutter-md flex flex-col gap-1">
          <span className="font-label text-label-sm text-muted-text">Completed</span>
          <span className="font-headline text-headline-lg-mobile text-brand-dark">{data.rider.total_deliveries}</span>
          <span className="font-label text-label-sm text-success">Rating {data.rider.rating_avg.toFixed(2)} ★</span>
        </div>
      </section>

      {hasIncomingOrders && soundBlocked && (
        <button
          type="button"
          onClick={enableSound}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-orange text-white font-label text-label-sm font-semibold shadow-sm animate-pulse"
        >
          <span className="material-symbols-outlined text-[18px]">volume_up</span>
          New delivery request — Tap to play alert sound
        </button>
      )}

      {error && <p className="font-body text-body-sm text-error">{error}</p>}

      {/* Active Delivery */}
      {data.active_orders.map((o) => (
        <section key={o.id} className="bg-orange-tint border border-brand-orange rounded-xl p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-brand-purple text-brand-white font-label text-label-sm">
                {o.status.replace(/_/g, ' ')}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-[10px] font-semibold ${
                  gpsStatus === 'sharing'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : gpsStatus === 'denied'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : 'bg-surface text-muted-text border border-brand-light'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    gpsStatus === 'sharing' ? 'bg-emerald-500 animate-pulse' : gpsStatus === 'denied' ? 'bg-red-500' : 'bg-muted-text'
                  }`}
                />
                {gpsStatus === 'sharing'
                  ? lastPingAt
                    ? `Live GPS · ${lastPingAt}`
                    : 'Live GPS'
                  : gpsStatus === 'denied'
                    ? 'Location blocked'
                    : 'GPS waiting'}
              </span>
            </div>
            <span className="font-mono text-mono-sm text-brand-dark">{o.order_number}</span>
          </div>
          <div>
            <h2 className="font-title text-title-md text-brand-dark">{o.restaurant_name} → Customer</h2>
            <p className="font-body text-body-sm text-on-orange-tint mt-0.5">Dropoff: {o.delivery_address_snapshot}</p>
          </div>

          <RiderRouteMap
            riderLat={riderCoords?.lat}
            riderLng={riderCoords?.lng}
            restaurantName={o.restaurant_name || 'Restaurant'}
            restaurantQuery={(o as Order & { restaurant_address?: string }).restaurant_address || o.restaurant_name}
            restaurantLat={(o as Order & { restaurant_latitude?: number | null }).restaurant_latitude}
            restaurantLng={(o as Order & { restaurant_longitude?: number | null }).restaurant_longitude}
            dropoffAddress={o.delivery_address_snapshot}
            dropoffLat={(o as Order & { delivery_latitude?: number | null }).delivery_latitude}
            dropoffLng={(o as Order & { delivery_longitude?: number | null }).delivery_longitude}
            status={o.status}
          />

          <button
            type="button"
            onClick={pingNow}
            className="self-start px-3 py-1.5 rounded-full bg-surface border border-brand-light font-label text-[11px] font-semibold text-brand-dark hover:border-brand-orange"
          >
            Share Live Location Now
          </button>
          {o.status === 'RIDER_ASSIGNED' && (
            <button type="button" onClick={() => void advanceStatus(o.id, 'PICKED_UP')} className="w-full py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg">
              Confirm Pickup
            </button>
          )}
          {o.status === 'PICKED_UP' && (
            <button type="button" onClick={() => void advanceStatus(o.id, 'OUT_FOR_DELIVERY')} className="w-full py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg">
              Start Delivery
            </button>
          )}
          {o.status === 'OUT_FOR_DELIVERY' && (
            <div className="flex flex-col gap-2.5 pt-2 border-t border-brand-orange/30">
              <div className="flex items-center justify-between text-body-sm">
                <span className="font-label text-label-sm text-brand-dark">
                  Payment Method: <strong>{o.payment_method === 'CASH_ON_DELIVERY' ? 'Cash on Delivery (COD)' : 'Online Payment'}</strong>
                </span>
                <span className="font-mono text-mono-sm font-bold text-brand-dark tabular-nums">
                  {formatMoney(o.total_minor)}
                </span>
              </div>
              <label className="flex items-center gap-2.5 p-2.5 rounded-DEFAULT bg-surface border border-brand-light cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(paymentConfirmedMap[o.id])}
                  onChange={(e) => setPaymentConfirmedMap((prev) => ({ ...prev, [o.id]: e.target.checked }))}
                  className="w-4 h-4 accent-brand-orange"
                />
                <span className="font-body text-body-sm text-brand-dark">
                  {o.payment_method === 'CASH_ON_DELIVERY'
                    ? `I confirm Cash on Delivery (${formatMoney(o.total_minor)}) collected from customer`
                    : `I confirm Online Payment (${formatMoney(o.total_minor)}) is verified & completed`}
                </span>
              </label>
              <button
                type="button"
                disabled={!paymentConfirmedMap[o.id]}
                onClick={() => void advanceStatus(o.id, 'DELIVERED', Boolean(paymentConfirmedMap[o.id]))}
                className="w-full py-3 rounded-full bg-success text-on-success font-label text-label-lg disabled:opacity-50"
              >
                Confirm Payment &amp; Complete Delivery
              </button>
            </div>
          )}
        </section>
      ))}

      {/* Available Requests */}
      <section className="flex flex-col gap-gutter-sm">
        {(() => {
          const visibleRequests = data.available_orders.filter(
            (o) => !dismissedIds.includes(o.assignment_id || o.id)
          );
          return (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-headline-sm text-brand-dark">
                  Available requests ({visibleRequests.length})
                </h2>
                <span className="font-label text-label-sm text-muted-text">Auto-refreshing</span>
              </div>

              {visibleRequests.length === 0 ? (
                <div className="bg-surface-subtle border border-brand-light rounded-xl p-8 text-center">
                  <p className="font-headline text-title-md text-brand-dark">No orders ready for pickup</p>
                  <p className="font-body text-body-sm text-muted-text mt-1">
                    Stay online to receive incoming delivery offers.
                  </p>
                </div>
              ) : (
                visibleRequests.map((o) => {
                  const key = o.assignment_id || o.id;
                  return (
                    <AvailableOrderCard
                      key={key}
                      order={o}
                      riderCoords={riderCoords}
                      onAccept={(orderId) => void acceptOrder(orderId)}
                      onDismiss={(orderId) => void rejectOrder(orderId, key)}
                      onExpire={(orderId) => void expireOrder(orderId, key)}
                    />
                  );
                })
              )}
            </>
          );
        })()}
      </section>
    </RiderShell>
  );
};

export const RiderHistoryPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    apiClient.get<Order[]>('/api/v1/orders').then((r) => setOrders(r.data ?? []));
  }, []);

  return (
    <RiderShell>
      <h1 className="font-headline text-headline-md text-brand-dark">Delivery History</h1>
      {orders.length === 0 ? (
        <p className="text-muted-text">No deliveries completed yet.</p>
      ) : (
        orders.map((o) => (
          <div key={o.id} className="bg-surface border border-brand-light rounded-xl p-gutter-md flex justify-between items-center">
            <div>
              <div className="font-mono text-mono-sm font-bold">{o.order_number}</div>
              <div className="font-body text-body-sm text-muted-text">{o.restaurant_name}</div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">{o.status}</span>
          </div>
        ))
      )}
    </RiderShell>
  );
};

export const RiderEarningsPage: React.FC = () => {
  const [data, setData] = useState<RiderDashboardData | null>(null);
  const [amount, setAmount] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard');
    setData(res.data ?? null);
  };
  useEffect(() => { void load(); }, []);

  if (!data) return <RiderShell><div className="p-8 text-center text-muted-text">Loading earnings...</div></RiderShell>;

  const requestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/api/v1/riders/payouts', { amount_minor: Math.round(parseFloat(amount) * 100) });
    setAmount('');
    setMsg('Payout request submitted.');
    await load();
  };

  return (
    <RiderShell availability={data.rider.availability}>
      <h1 className="font-headline text-headline-md text-brand-dark">Earnings &amp; Payouts</h1>
      <form onSubmit={requestPayout} className="bg-surface-subtle border border-brand-light rounded-xl p-gutter-md flex flex-col gap-3">
        <div className="font-body text-body-md">
          Available Balance: <strong className="font-headline">{formatMoney(data.rider.available_balance_minor)}</strong>
        </div>
        <div className="flex gap-2">
          <input type="number" step="0.01" placeholder="Amount ($)" value={amount} onChange={(e) => setAmount(e.target.value)} required className="flex-1 rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
          <button type="submit" className="px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Withdraw</button>
        </div>
        {msg && <p className="font-label text-label-sm text-success">{msg}</p>}
      </form>

      <div className="bg-surface border border-brand-light rounded-xl p-gutter-md">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Per-Order Earnings</h2>
        {data.earnings.map((e) => (
          <div key={e.id} className="flex justify-between py-2 border-b border-brand-light font-body text-body-sm">
            <span className="font-mono">{e.order_id}</span>
            <span className="font-bold tabular-nums">{formatMoney(e.total_minor)}</span>
          </div>
        ))}
      </div>
    </RiderShell>
  );
};

export const RiderProfilePage: React.FC = () => {
  const { user } = useAuth();
  const [vehicleType, setVehicleType] = useState('SCOOTER');
  const [makeModel, setMakeModel] = useState('');
  const [plate, setPlate] = useState('');
  const [payoutAcc, setPayoutAcc] = useState('');
  const [saved, setSaved] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.put('/api/v1/riders/vehicle', {
      vehicle_type: vehicleType,
      make_model: makeModel,
      plate_number: plate,
      payout_account_summary: payoutAcc,
    });
    setSaved('Vehicle & payout account updated.');
  };

  return (
    <RiderShell>
      <h1 className="font-headline text-headline-md text-brand-dark">Profile &amp; Vehicle</h1>
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-md">
        <div className="font-title text-title-md text-brand-dark">{user?.full_name}</div>
        <div className="font-body text-body-sm text-muted-text mb-4">{user?.email}</div>
        <form onSubmit={save} className="flex flex-col gap-3">
          <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md">
            <option value="BICYCLE">Bicycle</option>
            <option value="SCOOTER">Scooter</option>
            <option value="MOTORCYCLE">Motorcycle</option>
            <option value="CAR">Car</option>
          </select>
          <input placeholder="Make / Model" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
          <input placeholder="License Plate" value={plate} onChange={(e) => setPlate(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
          <input placeholder="Payout Account Summary" value={payoutAcc} onChange={(e) => setPayoutAcc(e.target.value)} className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md" />
          {saved && <p className="font-label text-label-sm text-success">{saved}</p>}
          <button type="submit" className="self-start px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Save Details</button>
        </form>
      </div>
    </RiderShell>
  );
};
