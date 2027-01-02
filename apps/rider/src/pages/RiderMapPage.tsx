import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { apiClient } from '../lib/env';
import { RiderShell } from '../components/RiderShell';

interface LiveMapRestaurant {
  id: string;
  name: string;
  city?: string | null;
  address_line1?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  is_open?: number | boolean;
  logo_url?: string | null;
}

interface LiveMapRider {
  id: string;
  full_name: string;
  availability: 'ONLINE' | 'ON_DELIVERY' | string;
  vehicle_type?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  last_location_at?: string | null;
}

interface LiveMapResponse {
  my_rider_id?: string | null;
  restaurants: LiveMapRestaurant[];
  riders: LiveMapRider[];
  updated_at?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAgo(iso?: string | null): string {
  if (!iso) return 'No GPS ping yet';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Live';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 15) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ago`;
}

export const RiderMapPage: React.FC = () => {
  const [data, setData] = useState<LiveMapResponse>({ restaurants: [], riders: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'ALL' | 'RESTAURANTS' | 'RIDERS'>('ALL');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [error, setError] = useState<string>('');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const hasFittedRef = useRef(false);

  const load = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError('');
    try {
      const res = await apiClient.get<LiveMapResponse>('/api/v1/riders/live-map');
      if (res.data) {
        setData({
          my_rider_id: res.data.my_rider_id ?? null,
          restaurants: res.data.restaurants ?? [],
          riders: res.data.riders ?? [],
          updated_at: res.data.updated_at,
        });
        setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    } catch (err) {
      // Fallback if backend Worker hasn't been deployed with /api/v1/riders/live-map yet
      try {
        const restRes = await apiClient.get<LiveMapRestaurant[]>('/api/v1/restaurants', { open_only: 'true' });
        setData({
          my_rider_id: null,
          restaurants: restRes.data ?? [],
          riders: [],
        });
        setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setError('Live rider radar endpoint is not deployed yet — showing online restaurants only. Deploy the backend API to see active riders.');
      } catch {
        setError(err instanceof Error ? err.message : 'Unable to load live map data.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    const id = setInterval(() => void load(false), 10000);
    return () => clearInterval(id);
  }, [load]);

  // Keep broadcasting live GPS while rider is viewing the Maps tab
  useEffect(() => {
    if (!navigator.geolocation) return;
    let lastSent = 0;
    const ping = (pos: GeolocationPosition, force = false) => {
      const now = Date.now();
      if (!force && now - lastSent < 8000) return;
      lastSent = now;
      void apiClient
        .post('/api/v1/riders/location', {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        })
        .catch(() => {});
    };
    navigator.geolocation.getCurrentPosition(
      (pos) => ping(pos, true),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    const watchId = navigator.geolocation.watchPosition(
      (pos) => ping(pos, false),
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [16.5449, 81.5212], // Default Bhimavaram region; auto-fits once data loads
      zoom: 13,
      zoomControl: false,
    });
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);
    const lg = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = lg;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  const fitAllMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const pts: L.LatLngExpression[] = [];
    if (filter === 'ALL' || filter === 'RESTAURANTS') {
      for (const r of data.restaurants) {
        if (typeof r.latitude === 'number' && typeof r.longitude === 'number') {
          pts.push([r.latitude, r.longitude]);
        }
      }
    }
    if (filter === 'ALL' || filter === 'RIDERS') {
      for (const rd of data.riders) {
        if (typeof rd.latitude === 'number' && typeof rd.longitude === 'number') {
          pts.push([rd.latitude, rd.longitude]);
        }
      }
    }
    if (pts.length === 1) {
      map.setView(pts[0], 15, { animate: true });
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [42, 42], maxZoom: 15, animate: true });
    }
  }, [data, filter]);

  // Sync markers whenever data or filter changes
  useEffect(() => {
    const map = mapRef.current;
    const lg = layerGroupRef.current;
    if (!map || !lg) return;
    lg.clearLayers();

    const pts: L.LatLngExpression[] = [];

    if (filter === 'ALL' || filter === 'RESTAURANTS') {
      for (const r of data.restaurants) {
        if (typeof r.latitude !== 'number' || typeof r.longitude !== 'number') continue;
        pts.push([r.latitude, r.longitude]);
        const icon = L.divIcon({
          className: '',
          html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
            <div style="width:36px;height:36px;border-radius:999px;background:#181512;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#ffffff;">
              <span class="material-symbols-outlined" style="font-size:19px;">restaurant</span>
            </div>
            <div style="margin-top:2px;background:#ffffff;color:#181512;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.18);border:1px solid #e5e7eb;">
              ${escapeHtml(r.name)}
            </div>
          </div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${r.latitude},${r.longitude}`;
        L.marker([r.latitude, r.longitude], { icon })
          .bindPopup(
            `<div style="min-width:170px;font-family:system-ui,sans-serif;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <strong style="font-size:13px;color:#181512;">${escapeHtml(r.name)}</strong>
                <span style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;font-size:9px;font-weight:800;padding:1px 6px;border-radius:999px;">OPEN</span>
              </div>
              <div style="font-size:11px;color:#6b7280;margin-top:3px;">${escapeHtml([r.address_line1, r.city].filter(Boolean).join(', ') || 'Online Kitchen')}</div>
              <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:8px;background:#e63e0e;color:#fff;font-size:11px;font-weight:700;padding:4px 10px;border-radius:8px;text-decoration:none;">Directions</a>
            </div>`
          )
          .addTo(lg);
      }
    }

    if (filter === 'ALL' || filter === 'RIDERS') {
      for (const rd of data.riders) {
        if (typeof rd.latitude !== 'number' || typeof rd.longitude !== 'number') continue;
        pts.push([rd.latitude, rd.longitude]);
        const isBusy = rd.availability === 'ON_DELIVERY';
        const isMe = Boolean(data.my_rider_id && rd.id === data.my_rider_id);
        const bg = isBusy ? '#ea580c' : '#16a34a';
        const label = isMe ? 'You' : rd.full_name.split(' ')[0] || 'Rider';

        const icon = L.divIcon({
          className: '',
          html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
            <div style="width:34px;height:34px;border-radius:999px;background:${bg};border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.28)${
            isMe ? ',0 0 0 4px rgba(22,163,74,0.28)' : ''
          };display:flex;align-items:center;justify-content:center;color:#ffffff;">
              <span class="material-symbols-outlined" style="font-size:18px;">${isBusy ? 'delivery_dining' : 'two_wheeler'}</span>
            </div>
            <div style="margin-top:2px;background:${bg};color:#ffffff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.2);">
              ${escapeHtml(label)}
            </div>
          </div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        L.marker([rd.latitude, rd.longitude], { icon })
          .bindPopup(
            `<div style="min-width:155px;font-family:system-ui,sans-serif;">
              <div style="font-weight:700;font-size:13px;color:#181512;">${escapeHtml(rd.full_name)}${isMe ? ' (You)' : ''}</div>
              <div style="display:inline-block;margin-top:4px;font-size:9px;font-weight:800;padding:1px 6px;border-radius:999px;background:${
                isBusy ? '#fff7ed' : '#ecfdf5'
              };color:${isBusy ? '#c2410c' : '#047857'};">${isBusy ? 'ON DELIVERY' : 'ONLINE'}</div>
              <div style="font-size:11px;color:#6b7280;margin-top:4px;">${escapeHtml(rd.vehicle_type || 'Two-wheeler')} • ${escapeHtml(formatAgo(rd.last_location_at))}</div>
            </div>`
          )
          .addTo(lg);
      }
    }

    if (!hasFittedRef.current && pts.length > 0) {
      hasFittedRef.current = true;
      if (pts.length === 1) {
        map.setView(pts[0], 15);
      } else {
        map.fitBounds(L.latLngBounds(pts), { padding: [42, 42], maxZoom: 15 });
      }
    }
  }, [data, filter]);

  const focusPoint = (lat?: number | null, lng?: number | null) => {
    if (typeof lat !== 'number' || typeof lng !== 'number' || !mapRef.current) return;
    mapRef.current.setView([lat, lng], 16, { animate: true });
    mapContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const onlineCount = data.riders.filter((r) => r.availability === 'ONLINE').length;
  const busyCount = data.riders.filter((r) => r.availability === 'ON_DELIVERY').length;
  const gpsRiderCount = data.riders.filter(
    (r) => typeof r.latitude === 'number' && typeof r.longitude === 'number'
  ).length;
  const myRider = data.riders.find((r) => data.my_rider_id && r.id === data.my_rider_id);

  return (
    <RiderShell availability={myRider?.availability || 'ONLINE'}>
      <div className="flex flex-col gap-3">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-headline text-xl font-bold text-brand-dark">Live Radar Map</h1>
            <p className="text-[11px] text-muted-text">
              Online kitchens &amp; active riders{lastUpdated ? ` • Updated ${lastUpdated}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={fitAllMarkers}
              className="px-2.5 py-1.5 rounded-xl bg-surface border border-brand-light font-label text-[11px] font-semibold text-brand-dark hover:bg-surface-subtle"
            >
              Fit All
            </button>
            <button
              type="button"
              onClick={() => void load(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-brand-orange text-white font-label text-[11px] font-semibold disabled:opacity-60"
            >
              <span className={`material-symbols-outlined text-[15px] ${refreshing ? 'animate-spin' : ''}`}>
                refresh
              </span>
              Refresh
            </button>
          </div>
        </div>

        {/* Summary KPI Pills */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-surface border border-brand-light rounded-2xl p-2.5 shadow-sm text-center">
            <div className="text-[10px] font-label uppercase text-muted-text">Kitchens Open</div>
            <div className="font-headline text-lg font-bold text-brand-dark tabular-nums">
              {data.restaurants.length}
            </div>
          </div>
          <div className="bg-surface border border-brand-light rounded-2xl p-2.5 shadow-sm text-center">
            <div className="text-[10px] font-label uppercase text-muted-text">Online Riders</div>
            <div className="font-headline text-lg font-bold text-emerald-600 tabular-nums">{onlineCount}</div>
          </div>
          <div className="bg-surface border border-brand-light rounded-2xl p-2.5 shadow-sm text-center">
            <div className="text-[10px] font-label uppercase text-muted-text">On Delivery</div>
            <div className="font-headline text-lg font-bold text-brand-orange tabular-nums">{busyCount}</div>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-2">
          {([
            { k: 'ALL', label: 'All' },
            { k: 'RESTAURANTS', label: `Kitchens (${data.restaurants.length})` },
            { k: 'RIDERS', label: `Riders (${data.riders.length})` },
          ] as const).map((chip) => (
            <button
              key={chip.k}
              type="button"
              onClick={() => setFilter(chip.k)}
              className={`px-3 py-1.5 rounded-full font-label text-xs font-semibold border transition-colors ${
                filter === chip.k
                  ? 'bg-brand-orange text-white border-brand-orange'
                  : 'bg-surface border-brand-light text-brand-dark hover:bg-surface-subtle'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {error}
          </div>
        )}

        {/* Map Card */}
        <div className="relative rounded-2xl overflow-hidden border border-brand-light bg-white shadow-sm">
          <style>{`.rider-radar-map .leaflet-tile-pane { filter: grayscale(100%) brightness(1.06) contrast(0.92); }`}</style>
          <div ref={mapContainerRef} className="rider-radar-map w-full h-[360px] z-0" />
          <div className="pointer-events-none absolute inset-0 z-[300] bg-gradient-to-b from-white/30 via-transparent to-white/35" />
          <div className="absolute top-2.5 left-2.5 z-[400] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 border border-brand-light shadow text-[10px] font-label font-bold text-brand-dark">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>{gpsRiderCount} sharing live GPS</span>
          </div>
          {loading && (
            <div className="absolute inset-0 z-[500] bg-white/70 flex items-center justify-center text-xs font-label text-muted-text">
              Loading live radar...
            </div>
          )}
        </div>

        {/* Active Restaurants List */}
        {(filter === 'ALL' || filter === 'RESTAURANTS') && (
          <section className="bg-surface border border-brand-light rounded-2xl p-3.5 shadow-sm flex flex-col gap-2">
            <h2 className="font-headline text-sm font-bold text-brand-dark flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[17px] text-brand-dark">storefront</span>
              Online Restaurants ({data.restaurants.length})
            </h2>
            {data.restaurants.length === 0 ? (
              <p className="text-xs text-muted-text py-2">No restaurants are currently open.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {data.restaurants.map((r) => {
                  const hasGps = typeof r.latitude === 'number' && typeof r.longitude === 'number';
                  return (
                    <button
                      key={r.id}
                      type="button"
                      disabled={!hasGps}
                      onClick={() => focusPoint(r.latitude, r.longitude)}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-surface-subtle/70 border border-brand-light text-left hover:border-brand-orange disabled:opacity-65 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-label text-xs font-bold text-brand-dark truncate">{r.name}</span>
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold">
                            OPEN
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-text truncate mt-0.5">
                          {[r.address_line1, r.city].filter(Boolean).join(', ') || (hasGps ? 'Tap to locate' : 'No location set')}
                        </p>
                      </div>
                      {hasGps && (
                        <span className="material-symbols-outlined text-[18px] text-brand-orange shrink-0">
                          my_location
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Active Riders List */}
        {(filter === 'ALL' || filter === 'RIDERS') && (
          <section className="bg-surface border border-brand-light rounded-2xl p-3.5 shadow-sm flex flex-col gap-2">
            <h2 className="font-headline text-sm font-bold text-brand-dark flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[17px] text-emerald-600">two_wheeler</span>
              Active Riders ({data.riders.length})
            </h2>
            {data.riders.length === 0 ? (
              <p className="text-xs text-muted-text py-2">No riders are currently online.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {data.riders.map((rd) => {
                  const hasGps = typeof rd.latitude === 'number' && typeof rd.longitude === 'number';
                  const isBusy = rd.availability === 'ON_DELIVERY';
                  const isMe = Boolean(data.my_rider_id && rd.id === data.my_rider_id);
                  return (
                    <button
                      key={rd.id}
                      type="button"
                      disabled={!hasGps}
                      onClick={() => focusPoint(rd.latitude, rd.longitude)}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-surface-subtle/70 border border-brand-light text-left hover:border-brand-orange disabled:opacity-75 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-label text-xs font-bold text-brand-dark truncate">
                            {rd.full_name}
                            {isMe ? ' (You)' : ''}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                              isBusy
                                ? 'bg-orange-50 text-brand-orange border border-orange-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isBusy ? 'ON DELIVERY' : 'ONLINE'}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-text truncate mt-0.5">
                          {rd.vehicle_type || 'Two-wheeler'} • {formatAgo(rd.last_location_at)}
                        </p>
                      </div>
                      {hasGps && (
                        <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0">
                          my_location
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </RiderShell>
  );
};
