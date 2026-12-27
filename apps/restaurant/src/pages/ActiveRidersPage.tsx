import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { apiClient } from '../lib/env';

interface ActiveRiderItem {
  id: string;
  full_name: string;
  phone?: string;
  availability: 'ONLINE' | 'ON_DELIVERY' | string;
  rating_avg?: number;
  total_deliveries?: number;
  latitude?: number | null;
  longitude?: number | null;
  last_seen_at?: string | null;
  active_order_number?: string | null;
}

interface PartnerRestaurantInfo {
  id: string;
  name: string;
  address_line1?: string;
  latitude?: number | null;
  longitude?: number | null;
}

type RiderFilter = 'ALL' | 'ONLINE' | 'ON_DELIVERY';

const DEFAULT_CENTER: [number, number] = [16.5449, 81.5212];
const CLEAN_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const CLEAN_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function hasValidCoords(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0)
  );
}

function createRestaurantIcon(name: string) {
  const safe = name.length > 18 ? `${name.slice(0, 17)}…` : name;
  return L.divIcon({
    className: 'decuise-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
      <div style="width:36px;height:36px;border-radius:9999px;background:#24231F;border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(36,35,31,0.3);display:flex;align-items:center;justify-content:center;color:#FFFFFF;">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>
      </div>
      <span style="padding:2px 8px;border-radius:8px;background:#FFFFFF;color:#24231F;font-size:10px;font-weight:700;box-shadow:0 2px 8px rgba(36,35,31,0.16);white-space:nowrap;">${safe}</span>
    </div>`,
    iconSize: [120, 62],
    iconAnchor: [60, 20],
    popupAnchor: [0, -18],
  });
}

function createRiderIcon(rider: ActiveRiderItem) {
  const isAvailable = rider.availability === 'ONLINE';
  const dotColor = isAvailable ? '#16A34A' : '#D97706';
  const safeName = (rider.full_name || 'Rider').length > 14
    ? `${(rider.full_name || 'Rider').slice(0, 13)}…`
    : rider.full_name || 'Rider';

  return L.divIcon({
    className: 'decuise-map-pin decuise-rider-marker',
    html: `<div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
      <div style="position:relative;width:48px;height:48px;display:flex;align-items:center;justify-content:center;">
        <img src="/rider-icon.png" alt="${safeName}" style="width:46px;height:46px;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(36,35,31,0.32));pointer-events:none;" />
        <span style="position:absolute;top:2px;right:2px;width:12px;height:12px;border-radius:9999px;background:${dotColor};border:2px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,0.25);"></span>
      </div>
      <span style="padding:1px 7px;border-radius:9999px;background:#FFFFFF;color:#24231F;font-size:10px;font-weight:700;box-shadow:0 2px 6px rgba(36,35,31,0.16);white-space:nowrap;">${safeName}</span>
    </div>`,
    iconSize: [96, 68],
    iconAnchor: [48, 28],
    popupAnchor: [0, -24],
  });
}

export const PartnerActiveRidersPage: React.FC = () => {
  const [restaurant, setRestaurant] = useState<PartnerRestaurantInfo | null>(null);
  const [riders, setRiders] = useState<ActiveRiderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<RiderFilter>('ALL');
  const [selectedRiderId, setSelectedRiderId] = useState<string | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string>('');
  const [error, setError] = useState('');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const restMarkerRef = useRef<L.Marker | null>(null);
  const riderMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const didFitInitialRef = useRef(false);

  const load = async () => {
    try {
      const res = await apiClient.get<{ restaurant: PartnerRestaurantInfo | null; riders: ActiveRiderItem[] }>(
        '/api/v1/partner/active-riders'
      );
      if (res.data) {
        setRestaurant(res.data.restaurant ?? null);
        setRiders(res.data.riders ?? []);
        setLastRefreshedAt(
          new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })
        );
        setError('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load active riders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const filteredRiders = useMemo(() => {
    if (filter === 'ALL') return riders;
    return riders.filter((r) => r.availability === filter);
  }, [riders, filter]);

  const availableCount = riders.filter((r) => r.availability === 'ONLINE').length;
  const busyCount = riders.filter((r) => r.availability === 'ON_DELIVERY').length;
  const gpsCount = riders.filter((r) => hasValidCoords(r.latitude, r.longitude)).length;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 14,
      zoomControl: false,
    });
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.tileLayer(CLEAN_TILE_URL, {
      attribution: CLEAN_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      restMarkerRef.current = null;
      riderMarkersRef.current.clear();
      didFitInitialRef.current = false;
    };
  }, []);

  // Sync restaurant & active rider pins onto the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const bounds: [number, number][] = [];

    if (restaurant && hasValidCoords(restaurant.latitude, restaurant.longitude)) {
      const rPos: [number, number] = [restaurant.latitude!, restaurant.longitude!];
      bounds.push(rPos);
      if (!restMarkerRef.current) {
        restMarkerRef.current = L.marker(rPos, {
          icon: createRestaurantIcon(restaurant.name || 'Restaurant'),
        })
          .bindPopup(`<strong>${restaurant.name || 'Your Kitchen'}</strong>`)
          .addTo(map);
      } else {
        restMarkerRef.current.setLatLng(rPos);
      }
    } else if (restMarkerRef.current) {
      restMarkerRef.current.remove();
      restMarkerRef.current = null;
    }

    const activeIds = new Set<string>();
    for (const r of filteredRiders) {
      if (!hasValidCoords(r.latitude, r.longitude)) continue;
      activeIds.add(r.id);
      const pos: [number, number] = [r.latitude!, r.longitude!];
      bounds.push(pos);

      const statusText = r.availability === 'ONLINE' ? 'Available' : 'On Delivery';
      const seenText = r.last_seen_at
        ? new Date(r.last_seen_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        : '—';
      const popupHtml = `<div style="font-size:12px;line-height:1.45;">
        <strong>${r.full_name}</strong><br/>
        <span>Status: ${statusText}</span><br/>
        ${r.phone ? `<span>Phone: ${r.phone}</span><br/>` : ''}
        ${r.active_order_number ? `<span>Order: ${r.active_order_number}</span><br/>` : ''}
        <span style="color:#6b7280;">Updated: ${seenText}</span>
      </div>`;

      const existing = riderMarkersRef.current.get(r.id);
      if (existing) {
        existing.setLatLng(pos);
        existing.setIcon(createRiderIcon(r));
        existing.setPopupContent(popupHtml);
      } else {
        const marker = L.marker(pos, { icon: createRiderIcon(r) }).bindPopup(popupHtml).addTo(map);
        marker.on('click', () => setSelectedRiderId(r.id));
        riderMarkersRef.current.set(r.id, marker);
      }
    }

    // Remove markers for riders who went offline or are filtered out
    for (const [id, marker] of riderMarkersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        riderMarkersRef.current.delete(id);
      }
    }

    if (!didFitInitialRef.current && bounds.length > 0) {
      didFitInitialRef.current = true;
      if (bounds.length >= 2) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [56, 56], maxZoom: 16 });
      } else {
        map.setView(bounds[0], 15);
      }
    }
  }, [restaurant, filteredRiders]);

  const focusRider = (r: ActiveRiderItem) => {
    setSelectedRiderId(r.id);
    if (!mapRef.current || !hasValidCoords(r.latitude, r.longitude)) return;
    mapRef.current.setView([r.latitude!, r.longitude!], 16, { animate: true });
    riderMarkersRef.current.get(r.id)?.openPopup();
  };

  const recenterAll = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts: [number, number][] = [];
    if (restaurant && hasValidCoords(restaurant.latitude, restaurant.longitude)) {
      pts.push([restaurant.latitude!, restaurant.longitude!]);
    }
    for (const r of filteredRiders) {
      if (hasValidCoords(r.latitude, r.longitude)) pts.push([r.latitude!, r.longitude!]);
    }
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [56, 56], maxZoom: 16, animate: true });
    } else if (pts.length === 1) {
      map.setView(pts[0], 15, { animate: true });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-success/10 text-success inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">two_wheeler</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text">Available (Online)</div>
            <div className="font-display text-[24px] leading-tight font-bold text-success tabular-nums">
              {availableCount}
            </div>
          </div>
        </div>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">delivery_dining</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text">On Delivery</div>
            <div className="font-display text-[24px] leading-tight font-bold text-brand-dark tabular-nums">
              {busyCount}
            </div>
          </div>
        </div>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex items-center gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-purple-tint text-on-purple-tint inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">my_location</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text">Sharing Live GPS</div>
            <div className="font-display text-[24px] leading-tight font-bold text-brand-dark tabular-nums">
              {gpsCount}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl bg-error/10 border border-error/25 px-4 py-2.5 font-body text-body-sm text-error">
          {error}
        </div>
      )}

      {/* Map + Rider List Split */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-5 items-start">
        {/* Live Map Card */}
        <section className="bg-brand-white border border-brand-light rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-brand-light/70 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-success/10 text-success font-label text-[11px] font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                Live Map
              </span>
              {lastRefreshedAt && (
                <span className="font-body text-[11px] text-muted-text">Updated {lastRefreshedAt}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={recenterAll}
                className="px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] font-semibold text-brand-dark hover:border-brand-orange"
              >
                Fit All
              </button>
              <button
                type="button"
                onClick={() => void load()}
                className="px-3 py-1.5 rounded-full bg-orange-tint text-brand-orange font-label text-[11px] font-semibold hover:bg-brand-orange hover:text-white transition-colors"
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="relative h-[380px] sm:h-[460px] w-full">
            <div
              ref={mapContainerRef}
              className="w-full h-full decuise-clean-map z-0"
              aria-label="Active riders live location map"
            />
            {!loading && gpsCount === 0 && (
              <div className="pointer-events-none absolute inset-x-4 bottom-4 z-[400] flex justify-center">
                <div className="rounded-xl bg-white/95 backdrop-blur border border-brand-light shadow-md px-4 py-2 font-body text-[12px] text-muted-text">
                  No active riders are sharing GPS right now. Riders appear on the map automatically once online with GPS.
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Active Riders List Card */}
        <aside className="bg-brand-white border border-brand-light rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-brand-light/70 flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm font-bold text-brand-dark">
              Active Riders ({filteredRiders.length})
            </h2>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(
                [
                  { key: 'ALL', label: `All (${riders.length})` },
                  { key: 'ONLINE', label: `Available (${availableCount})` },
                  { key: 'ON_DELIVERY', label: `Busy (${busyCount})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilter(t.key)}
                  className={`px-3 py-1 rounded-full font-label text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    filter === t.key
                      ? 'bg-brand-orange text-white'
                      : 'bg-surface-subtle text-muted-text hover:text-brand-dark'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-brand-light/70 max-h-[420px] overflow-y-auto">
            {loading ? (
              <div className="p-6 text-center font-body text-body-sm text-muted-text">
                Loading active riders...
              </div>
            ) : filteredRiders.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center gap-1.5">
                <span className="material-symbols-outlined text-[32px] text-muted-text/60">two_wheeler</span>
                <p className="font-headline text-title-sm text-brand-dark">No active riders right now</p>
                <p className="font-body text-[12px] text-muted-text">
                  Riders will appear here as soon as they go Online.
                </p>
              </div>
            ) : (
              filteredRiders.map((r) => {
                const isOnline = r.availability === 'ONLINE';
                const hasGps = hasValidCoords(r.latitude, r.longitude);
                const selected = selectedRiderId === r.id;

                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => focusRider(r)}
                    className={`w-full text-left p-3.5 flex items-start justify-between gap-3 transition-colors ${
                      selected ? 'bg-orange-tint/60' : 'hover:bg-surface-subtle/60'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center font-label text-label-sm font-bold shrink-0 ${
                          isOnline ? 'bg-success/10 text-success' : 'bg-orange-tint text-brand-orange'
                        }`}
                      >
                        {(r.full_name || 'R').charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="font-label text-label-md font-semibold text-brand-dark truncate">
                          {r.full_name}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${
                              isOnline ? 'bg-success/15 text-success' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isOnline ? 'Available' : 'On Delivery'}
                          </span>
                          {r.active_order_number && (
                            <span className="font-mono text-[10px] text-muted-text">
                              {r.active_order_number}
                            </span>
                          )}
                        </div>
                        <div className="font-body text-[11px] text-muted-text mt-1 flex items-center gap-1">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              hasGps ? 'bg-emerald-500' : 'bg-gray-300'
                            }`}
                          />
                          {hasGps && r.last_seen_at
                            ? `GPS · ${new Date(r.last_seen_at).toLocaleTimeString([], {
                                hour: 'numeric',
                                minute: '2-digit',
                              })}`
                            : hasGps
                              ? 'GPS active'
                              : 'No GPS ping yet'}
                        </div>
                      </div>
                    </div>

                    {r.phone && (
                      <a
                        href={`tel:${r.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="w-8 h-8 rounded-full bg-orange-tint text-brand-orange hover:bg-brand-orange hover:text-white inline-flex items-center justify-center shrink-0 transition-colors"
                        aria-label={`Call ${r.full_name}`}
                      >
                        <span className="material-symbols-outlined text-[16px]">call</span>
                      </a>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
