import React, { useEffect, useState } from 'react';
import { formatMoney } from '@decuise/validation';

export interface AvailableOrder {
  id: string;
  order_number: string;
  status?: string;
  delivery_fee_minor: number;
  delivery_address_snapshot: string;
  restaurant_name: string;
  restaurant_address: string;
  restaurant_latitude?: number | null;
  restaurant_longitude?: number | null;
  assignment_id?: string;
  offer_offered_at?: string;
  offer_expires_at?: string;
}

const OFFER_DURATION_SECONDS = 15;

interface LatLng {
  lat: number;
  lng: number;
}

async function geocodeSingle(query: string): Promise<LatLng | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const cacheKey = `decuise_rider_geo_${trimmed.toLowerCase().slice(0, 120)}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as LatLng;
      if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(trimmed)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = data?.[0];
    if (!first?.lat || !first?.lon) return null;
    const result: LatLng = { lat: Number(first.lat), lng: Number(first.lon) };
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

async function geocodeSmart(address: string): Promise<LatLng | null> {
  if (!address.trim()) return null;
  // 1. Try full address
  let hit = await geocodeSingle(address);
  if (hit) return hit;

  // 2. Try stripping trailing pincode or extra text
  const cleaned = address.replace(/\b\d{6}\b/g, '').replace(/\s+,/g, ',').replace(/,+/g, ',').trim();
  if (cleaned && cleaned !== address) {
    hit = await geocodeSingle(cleaned);
    if (hit) return hit;
  }

  // 3. Try progressively shorter comma-separated suffixes (area, city, state)
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  for (let i = 1; i < parts.length; i++) {
    const candidate = parts.slice(i).join(', ');
    if (candidate.length >= 3) {
      hit = await geocodeSingle(candidate);
      if (hit) return hit;
    }
  }
  return null;
}

function extractCityHint(address: string): string {
  const parts = address
    .replace(/\b\d{6}\b/g, '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  // In Indian addresses like "balasumudi, Bhimavaram, Andhra Pradesh", second-to-last is usually the city
  if (parts.length >= 3) return parts[parts.length - 2];
  if (parts.length >= 2) return parts[0];
  return parts[0] || '';
}

function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

async function roadDistanceKm(from: LatLng, to: LatLng): Promise<number> {
  try {
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`
    );
    if (res.ok) {
      const data = (await res.json()) as { routes?: Array<{ distance?: number }> };
      const meters = data?.routes?.[0]?.distance;
      if (typeof meters === 'number' && Number.isFinite(meters) && meters >= 0) {
        return meters / 1000;
      }
    }
  } catch {
    // fallback below
  }
  return haversineKm(from, to) * 1.25;
}

function formatKm(km: number | null): string {
  if (km === null || !Number.isFinite(km)) return '—';
  if (km < 10) return `${Math.max(0.1, km).toFixed(1)} Km`;
  return `${Math.round(km)} Km`;
}

export interface AvailableOrderCardProps {
  order: AvailableOrder;
  riderCoords: LatLng | null;
  onAccept: (orderId: string) => void;
  onDismiss: (orderId: string) => void;
  onExpire?: (orderId: string) => void;
}

export const AvailableOrderCard: React.FC<AvailableOrderCardProps> = ({
  order,
  riderCoords,
  onAccept,
  onDismiss,
  onExpire,
}) => {
  const [pickupKm, setPickupKm] = useState<number | null>(null);
  const [dropKm, setDropKm] = useState<number | null>(null);
  const [loadingDist, setLoadingDist] = useState(true);
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (order.offer_expires_at) {
      const target = Date.parse(order.offer_expires_at);
      if (Number.isFinite(target)) {
        return Math.max(0, Math.min(OFFER_DURATION_SECONDS * 1000, target - Date.now()));
      }
    }
    return OFFER_DURATION_SECONDS * 1000;
  });

  useEffect(() => {
    const fallbackEnd = Date.now() + OFFER_DURATION_SECONDS * 1000;
    const parsedEnd = order.offer_expires_at ? Date.parse(order.offer_expires_at) : NaN;
    const endAt = Number.isFinite(parsedEnd) ? parsedEnd : fallbackEnd;
    let expiredFired = false;

    const tick = () => {
      const ms = Math.max(0, Math.min(OFFER_DURATION_SECONDS * 1000, endAt - Date.now()));
      setRemainingMs(ms);
      if (ms === 0 && !expiredFired) {
        expiredFired = true;
        onExpire?.(order.id);
      }
    };

    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [order.id, order.assignment_id, order.offer_expires_at]);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const pct = Math.max(0, Math.min(1, remainingMs / (OFFER_DURATION_SECONDS * 1000)));
  const isUrgent = secondsLeft <= 5;
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - pct);

  useEffect(() => {
    let cancelled = false;

    const compute = async () => {
      setLoadingDist(true);
      const cityHint = extractCityHint(order.delivery_address_snapshot);

      // Resolve customer drop coordinates
      const dropCoords = await geocodeSmart(order.delivery_address_snapshot);

      // Resolve restaurant coordinates ONLY from real saved coords or a real street address
      // (never fall back to a bogus city/mandal centroid that shows fake 10 Km distances)
      let restCoords: LatLng | null = null;
      if (
        typeof order.restaurant_latitude === 'number' &&
        typeof order.restaurant_longitude === 'number' &&
        (order.restaurant_latitude !== 0 || order.restaurant_longitude !== 0)
      ) {
        restCoords = { lat: order.restaurant_latitude, lng: order.restaurant_longitude };
      } else if (order.restaurant_address && order.restaurant_address.trim().length > 0) {
        restCoords = await geocodeSmart(
          cityHint ? `${order.restaurant_address}, ${cityHint}` : order.restaurant_address
        );
      }

      if (cancelled) return;

      if (riderCoords && restCoords) {
        const km = await roadDistanceKm(riderCoords, restCoords);
        if (!cancelled) setPickupKm(km);
      }
      if (restCoords && dropCoords) {
        const km = await roadDistanceKm(restCoords, dropCoords);
        if (!cancelled) setDropKm(km);
      }
      if (!cancelled) setLoadingDist(false);
    };

    void compute();
    return () => {
      cancelled = true;
    };
  }, [
    order.id,
    order.restaurant_address,
    order.restaurant_name,
    order.restaurant_latitude,
    order.restaurant_longitude,
    order.delivery_address_snapshot,
    riderCoords?.lat,
    riderCoords?.lng,
  ]);

  return (
    <article className="relative overflow-hidden bg-surface border border-brand-light rounded-2xl p-4 shadow-sm flex flex-col gap-4">
      {/* 15s Offer Countdown Progress Bar */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-brand-light/50">
        <div
          className={`h-full transition-[width] duration-200 ease-linear ${
            isUrgent ? 'bg-error' : 'bg-brand-orange'
          }`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>

      {/* Top Row: Order Payout + Status Pill */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="font-display text-[28px] leading-none font-extrabold text-brand-dark tabular-nums">
            {formatMoney(order.delivery_fee_minor)}
          </span>
          <span className="font-body text-[12px] text-muted-text">Delivery Fee</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {order.status && (
            <span
              className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold uppercase tracking-wide ${
                order.status === 'READY_FOR_PICKUP'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {order.status === 'READY_FOR_PICKUP' ? 'Ready' : 'Preparing'}
            </span>
          )}
          <span className="font-mono text-[10px] text-muted-text">{order.order_number}</span>
        </div>
      </div>

      {/* Pixel-Perfect Connected Pickup -> Drop Layout */}
      <div className="flex flex-col">
        {/* Row 1: Pickup (Rider -> Restaurant) */}
        <div className="grid grid-cols-[20px_1fr] gap-x-2.5">
          <div className="flex flex-col items-center">
            <span className="mt-1.5 w-2.5 h-2.5 rounded-full bg-brand-dark shrink-0" />
            <span className="w-[1.5px] flex-1 bg-brand-dark/80 my-1 min-h-[32px]" />
          </div>
          <div className="pb-4 min-w-0">
            <div className="font-display text-[17px] leading-tight font-extrabold text-brand-dark tabular-nums">
              {loadingDist && pickupKm === null ? 'Calculating...' : formatKm(pickupKm)}
            </div>
            <p className="font-body text-[13px] leading-snug text-brand-dark mt-1 break-words">
              <strong className="font-semibold">{order.restaurant_name}</strong>
              {order.restaurant_address ? ` - ${order.restaurant_address}` : ''}
            </p>
          </div>
        </div>

        {/* Row 2: Drop (Restaurant -> Customer) */}
        <div className="grid grid-cols-[20px_1fr] gap-x-2.5">
          <div className="flex flex-col items-center">
            <svg
              viewBox="0 0 12 10"
              width="10"
              height="9"
              className="mt-1 text-brand-dark shrink-0 fill-current"
              aria-hidden="true"
            >
              <path d="M6 10L0 0h12L6 10z" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="font-display text-[17px] leading-tight font-extrabold text-brand-dark tabular-nums">
              {loadingDist && dropKm === null ? 'Calculating...' : formatKm(dropKm)}
            </div>
            <p className="font-body text-[13px] leading-snug text-muted-text mt-1 break-words">
              {order.delivery_address_snapshot}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Action Row: Reject (X) with 15s ring + Accept */}
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => onDismiss(order.id)}
          aria-label={`Reject order (${secondsLeft} seconds left)`}
          className={`relative w-12 h-12 rounded-full bg-surface-subtle hover:bg-error/10 inline-flex items-center justify-center shrink-0 transition-colors ${
            isUrgent ? 'text-error' : 'text-brand-dark'
          }`}
        >
          <svg
            viewBox="0 0 48 48"
            className="absolute inset-0 w-12 h-12 -rotate-90 pointer-events-none"
            aria-hidden="true"
          >
            <circle
              cx="24"
              cy="24"
              r={ringRadius}
              fill="none"
              stroke="#E7E1D8"
              strokeWidth="3"
            />
            <circle
              cx="24"
              cy="24"
              r={ringRadius}
              fill="none"
              stroke={isUrgent ? '#DC2626' : '#D95326'}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
            />
          </svg>
          <span className="font-mono text-[13px] font-bold tabular-nums leading-none">
            {secondsLeft}s
          </span>
        </button>
        <button
          type="button"
          onClick={() => onAccept(order.id)}
          className="flex-1 h-12 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-headline text-[16px] font-bold shadow-sm transition-colors inline-flex items-center justify-center gap-2"
        >
          <span>Accept</span>
          <span className="font-mono text-[12px] font-semibold opacity-90 tabular-nums">
            ({secondsLeft}s)
          </span>
        </button>
      </div>
    </article>
  );
};
