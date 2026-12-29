import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

const DEFAULT_CENTER: [number, number] = [16.5449, 81.5212];
const CLEAN_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const CLEAN_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

async function geocodeAddress(query: string): Promise<{ lat: number; lng: number } | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  const cacheKey = `decuise_rider_geo_${trimmed.toLowerCase().slice(0, 120)}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { lat: number; lng: number };
      if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = data?.[0];
    if (!first?.lat || !first?.lon) return null;
    const result = { lat: Number(first.lat), lng: Number(first.lon) };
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

function createHomeIcon() {
  return L.divIcon({
    className: 'decuise-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;gap:3px;">
      <div style="width:32px;height:32px;border-radius:9999px;background:#24231F;border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(36,35,31,0.28);display:flex;align-items:center;justify-content:center;color:#FFFFFF;">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3l9-8z"/></svg>
      </div>
      <span style="padding:1px 6px;border-radius:9999px;background:#FFFFFF;color:#24231F;font-size:10px;font-weight:700;box-shadow:0 2px 5px rgba(36,35,31,0.16);white-space:nowrap;">Dropoff</span>
    </div>`,
    iconSize: [48, 54],
    iconAnchor: [24, 18],
  });
}

function createRestaurantIcon(label: string) {
  const safe = label.length > 16 ? `${label.slice(0, 15)}…` : label;
  return L.divIcon({
    className: 'decuise-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;gap:3px;">
      <div style="width:32px;height:32px;border-radius:9999px;background:#D95326;border:2.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(217,83,38,0.38);display:flex;align-items:center;justify-content:center;color:#FFFFFF;">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v10a1 1 0 001 1h14a1 1 0 001-1V9"/><path d="M9 20v-6h6v6"/></svg>
      </div>
      <span style="padding:1px 6px;border-radius:9999px;background:#FFFFFF;color:#24231F;font-size:10px;font-weight:700;box-shadow:0 2px 5px rgba(36,35,31,0.16);white-space:nowrap;">${safe}</span>
    </div>`,
    iconSize: [60, 54],
    iconAnchor: [30, 18],
  });
}

function createRiderIcon() {
  return L.divIcon({
    className: 'decuise-map-pin decuise-rider-marker',
    html: `<div style="width:52px;height:52px;display:flex;align-items:center;justify-content:center;">
      <img src="/rider-icon.png" alt="decuise rider" style="width:52px;height:52px;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(36,35,31,0.32));pointer-events:none;" />
    </div>`,
    iconSize: [52, 52],
    iconAnchor: [26, 26],
  });
}

export interface RiderRouteMapProps {
  riderLat?: number | null;
  riderLng?: number | null;
  restaurantName: string;
  restaurantQuery?: string;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  dropoffAddress: string;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  status: string;
  orderNumber?: string;
  customerName?: string;
  customerPhone?: string;
}

function isValidCoord(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0)
  );
}

function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function haversineMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * s2 * s2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const RiderRouteMap: React.FC<RiderRouteMapProps> = ({
  riderLat,
  riderLng,
  restaurantName,
  restaurantQuery,
  restaurantLat,
  restaurantLng,
  dropoffAddress,
  dropoffLat,
  dropoffLng,
  status,
  orderNumber,
  customerName,
  customerPhone,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [routeMeta, setRouteMeta] = useState<{ distance: string; eta: string; direct?: boolean } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const fullContainerRef = useRef<HTMLDivElement | null>(null);

  const mapRef = useRef<L.Map | null>(null);
  const routeRef = useRef<L.Polyline | null>(null);
  const routeCasingRef = useRef<L.Polyline | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const restMarkerRef = useRef<L.Marker | null>(null);
  const homeMarkerRef = useRef<L.Marker | null>(null);
  const lastRouteKeyRef = useRef('');

  const fullMapRef = useRef<L.Map | null>(null);
  const fullRouteRef = useRef<L.Polyline | null>(null);
  const fullRouteCasingRef = useRef<L.Polyline | null>(null);
  const fullRiderMarkerRef = useRef<L.Marker | null>(null);
  const fullRestMarkerRef = useRef<L.Marker | null>(null);
  const fullHomeMarkerRef = useRef<L.Marker | null>(null);

  const routeLatLngsRef = useRef<[number, number][] | null>(null);
  const routeIsDashedRef = useRef(false);

  const [restCoords, setRestCoords] = useState<{ lat: number; lng: number } | null>(() =>
    isValidCoord(restaurantLat, restaurantLng) ? { lat: restaurantLat!, lng: restaurantLng! } : null
  );
  const [homeCoords, setHomeCoords] = useState<{ lat: number; lng: number } | null>(() =>
    isValidCoord(dropoffLat, dropoffLng) ? { lat: dropoffLat!, lng: dropoffLng! } : null
  );

  useEffect(() => {
    let cancelled = false;
    const loadCoords = async () => {
      if (isValidCoord(dropoffLat, dropoffLng)) {
        if (!cancelled) setHomeCoords({ lat: dropoffLat!, lng: dropoffLng! });
      } else {
        const drop = await geocodeAddress(dropoffAddress);
        if (!cancelled && drop) setHomeCoords(drop);
      }

      if (isValidCoord(restaurantLat, restaurantLng)) {
        if (!cancelled) setRestCoords({ lat: restaurantLat!, lng: restaurantLng! });
      } else {
        const rest = await geocodeAddress(restaurantQuery || restaurantName);
        if (!cancelled && rest) setRestCoords(rest);
      }
    };
    void loadCoords();
    return () => {
      cancelled = true;
    };
  }, [restaurantName, restaurantQuery, restaurantLat, restaurantLng, dropoffAddress, dropoffLat, dropoffLng]);

  // Lock body scroll and support Escape key while fullscreen map is open
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  // Mount inline map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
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
      routeRef.current = null;
      routeCasingRef.current = null;
      riderMarkerRef.current = null;
      restMarkerRef.current = null;
      homeMarkerRef.current = null;
      lastRouteKeyRef.current = '';
    };
  }, []);

  // Helper to apply markers + route to a given Leaflet map instance
  const syncMapInstance = (
    map: L.Map,
    refs: {
      route: React.MutableRefObject<L.Polyline | null>;
      casing: React.MutableRefObject<L.Polyline | null>;
      rider: React.MutableRefObject<L.Marker | null>;
      rest: React.MutableRefObject<L.Marker | null>;
      home: React.MutableRefObject<L.Marker | null>;
    },
    padding: [number, number]
  ) => {
    const hasRider = isValidCoord(riderLat, riderLng);
    const points: [number, number][] = [];
    const isDelivering = status === 'OUT_FOR_DELIVERY' || status === 'PICKED_UP';

    if (homeCoords) {
      const pos: [number, number] = [homeCoords.lat, homeCoords.lng];
      points.push(pos);
      if (!refs.home.current) {
        refs.home.current = L.marker(pos, { icon: createHomeIcon(), zIndexOffset: 200 }).addTo(map);
      } else {
        refs.home.current.setLatLng(pos);
      }
    }

    // Always show restaurant pin during pickup; keep it visible during delivery only if no rider GPS yet or fullscreen
    if (restCoords && (!isDelivering || !hasRider || isFullscreen)) {
      const pos: [number, number] = [restCoords.lat, restCoords.lng];
      if (!isDelivering || !hasRider) points.push(pos);
      if (!refs.rest.current) {
        refs.rest.current = L.marker(pos, { icon: createRestaurantIcon(restaurantName), zIndexOffset: 100 }).addTo(map);
      } else {
        refs.rest.current.setLatLng(pos);
      }
    } else if (refs.rest.current && isDelivering && hasRider && !isFullscreen) {
      refs.rest.current.remove();
      refs.rest.current = null;
    }

    if (hasRider) {
      const pos: [number, number] = [riderLat!, riderLng!];
      points.push(pos);
      if (!refs.rider.current) {
        refs.rider.current = L.marker(pos, { icon: createRiderIcon(), zIndexOffset: 300 }).addTo(map);
      } else {
        refs.rider.current.setLatLng(pos);
      }
    }

    if (routeLatLngsRef.current && routeLatLngsRef.current.length >= 2) {
      const latlngs = routeLatLngsRef.current;
      const dashed = routeIsDashedRef.current;
      if (refs.casing.current) {
        refs.casing.current.setLatLngs(latlngs);
      } else {
        refs.casing.current = L.polyline(latlngs, {
          color: '#FFFFFF',
          weight: 8,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }
      if (refs.route.current) {
        refs.route.current.setLatLngs(latlngs);
        refs.route.current.setStyle({ dashArray: dashed ? '8, 8' : undefined });
      } else {
        refs.route.current = L.polyline(latlngs, {
          color: '#D95326',
          weight: 5,
          opacity: 0.96,
          lineCap: 'round',
          lineJoin: 'round',
          dashArray: dashed ? '8, 8' : undefined,
        }).addTo(map);
      }
      map.fitBounds(L.latLngBounds(latlngs).extend(points), { padding, maxZoom: 17 });
    } else if (points.length >= 2) {
      map.fitBounds(L.latLngBounds(points), { padding, maxZoom: 17 });
    } else if (points.length === 1) {
      map.setView(points[0], 16);
    }
  };

  // Mount fullscreen map when opened
  useEffect(() => {
    if (!isFullscreen || !fullContainerRef.current) return;
    if (fullMapRef.current) return;
    const map = L.map(fullContainerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 15,
      zoomControl: false,
    });
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.tileLayer(CLEAN_TILE_URL, {
      attribution: CLEAN_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);
    fullMapRef.current = map;

    const t = setTimeout(() => {
      map.invalidateSize();
      syncMapInstance(
        map,
        {
          route: fullRouteRef,
          casing: fullRouteCasingRef,
          rider: fullRiderMarkerRef,
          rest: fullRestMarkerRef,
          home: fullHomeMarkerRef,
        },
        [64, 120]
      );
    }, 120);

    return () => {
      clearTimeout(t);
      map.remove();
      fullMapRef.current = null;
      fullRouteRef.current = null;
      fullRouteCasingRef.current = null;
      fullRiderMarkerRef.current = null;
      fullRestMarkerRef.current = null;
      fullHomeMarkerRef.current = null;
    };
  }, [isFullscreen]);

  // Fetch route & update both inline and fullscreen maps
  useEffect(() => {
    const hasRider = isValidCoord(riderLat, riderLng);
    const isDelivering = status === 'OUT_FOR_DELIVERY' || status === 'PICKED_UP';

    let origin: [number, number] | null = null;
    let destination: [number, number] | null = null;

    if (isDelivering && hasRider && homeCoords) {
      origin = [riderLat!, riderLng!];
      destination = [homeCoords.lat, homeCoords.lng];
    } else if (status === 'RIDER_ASSIGNED' && hasRider && restCoords) {
      origin = [riderLat!, riderLng!];
      destination = [restCoords.lat, restCoords.lng];
    } else if (restCoords && homeCoords) {
      origin = [restCoords.lat, restCoords.lng];
      destination = [homeCoords.lat, homeCoords.lng];
    } else if (hasRider && homeCoords) {
      origin = [riderLat!, riderLng!];
      destination = [homeCoords.lat, homeCoords.lng];
    }

    const applyToBoth = () => {
      if (mapRef.current) {
        syncMapInstance(
          mapRef.current,
          {
            route: routeRef,
            casing: routeCasingRef,
            rider: riderMarkerRef,
            rest: restMarkerRef,
            home: homeMarkerRef,
          },
          [44, 48]
        );
      }
      if (fullMapRef.current) {
        syncMapInstance(
          fullMapRef.current,
          {
            route: fullRouteRef,
            casing: fullRouteCasingRef,
            rider: fullRiderMarkerRef,
            rest: fullRestMarkerRef,
            home: fullHomeMarkerRef,
          },
          [64, 120]
        );
      }
    };

    if (!origin || !destination) {
      applyToBoth();
      return;
    }

    const key = `${origin[0].toFixed(4)},${origin[1].toFixed(4)}->${destination[0].toFixed(4)},${destination[1].toFixed(4)}`;
    if (lastRouteKeyRef.current === key && routeLatLngsRef.current) {
      applyToBoth();
      return;
    }
    lastRouteKeyRef.current = key;

    // Immediately show straight-line distance while OSRM road route loads
    const straightMeters = haversineMeters(origin, destination);
    routeLatLngsRef.current = [origin, destination];
    routeIsDashedRef.current = true;
    setRouteMeta({
      distance: formatDistance(straightMeters),
      eta: straightMeters < 100 ? 'Arriving' : formatEta(straightMeters / 5.5),
      direct: true,
    });
    applyToBoth();

    let cancelled = false;
    fetch(
      `https://router.project-osrm.org/route/v1/driving/${origin[1]},${origin[0]};${destination[1]},${destination[0]}?overview=full&geometries=geojson`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            routes?: Array<{
              distance?: number;
              duration?: number;
              geometry?: { coordinates?: [number, number][] };
            }>;
          } | null
        ) => {
          if (cancelled) return;
          const first = data?.routes?.[0];
          const coords = first?.geometry?.coordinates;
          if (coords && coords.length >= 2) {
            routeLatLngsRef.current = coords.map(([lng, lat]) => [lat, lng]);
            routeIsDashedRef.current = false;
            const dist = typeof first.distance === 'number' ? first.distance : straightMeters;
            const dur = typeof first.duration === 'number' ? first.duration : straightMeters / 5.5;
            setRouteMeta({
              distance: formatDistance(dist),
              eta: dist < 100 ? 'Arriving' : formatEta(dur),
            });
          } else {
            routeLatLngsRef.current = [origin!, destination!];
            routeIsDashedRef.current = true;
          }
          applyToBoth();
        }
      )
      .catch(() => {
        if (cancelled) return;
        routeLatLngsRef.current = [origin!, destination!];
        routeIsDashedRef.current = true;
        applyToBoth();
      });

    return () => {
      cancelled = true;
    };
  }, [riderLat, riderLng, restCoords, homeCoords, restaurantName, status, isFullscreen]);

  const isDelivering = status === 'OUT_FOR_DELIVERY' || status === 'PICKED_UP';
  const hasRider = isValidCoord(riderLat, riderLng);

  const navOrigin =
    isDelivering && hasRider
      ? `${riderLat},${riderLng}`
      : restCoords
        ? `${restCoords.lat},${restCoords.lng}`
        : restaurantQuery || restaurantName;

  const navDestination =
    status === 'RIDER_ASSIGNED' && restCoords
      ? `${restCoords.lat},${restCoords.lng}`
      : homeCoords
        ? `${homeCoords.lat},${homeCoords.lng}`
        : dropoffAddress;

  const navUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(navOrigin)}&destination=${encodeURIComponent(navDestination)}&travelmode=driving`;

  const recenterFullMap = () => {
    if (!fullMapRef.current) return;
    syncMapInstance(
      fullMapRef.current,
      {
        route: fullRouteRef,
        casing: fullRouteCasingRef,
        rider: fullRiderMarkerRef,
        rest: fullRestMarkerRef,
        home: fullHomeMarkerRef,
      },
      [64, 120]
    );
  };

  return (
    <>
      <div className="relative rounded-xl overflow-hidden border border-brand-light bg-surface">
        <div ref={containerRef} className="w-full h-[230px] decuise-clean-map z-0" aria-label="Delivery route map" />

        {/* Live route distance / ETA pill */}
        {routeMeta && (
          <div className="absolute top-2.5 left-2.5 z-[400] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-sm border border-brand-light shadow-sm text-[11px] font-label font-bold text-brand-dark">
            <span className="material-symbols-outlined text-[14px] text-brand-orange">route</span>
            <span>{routeMeta.distance}</span>
            {routeMeta.eta && <span className="text-muted-text">· {routeMeta.eta}</span>}
          </div>
        )}

        {/* Full Screen Map button */}
        <button
          type="button"
          onClick={() => setIsFullscreen(true)}
          className="absolute bottom-2.5 left-2.5 z-[400] inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-sm border border-brand-light text-brand-dark font-label text-[11px] font-semibold shadow-md hover:border-brand-orange"
        >
          <span className="material-symbols-outlined text-[15px]">open_in_full</span>
          <span>Full Screen</span>
        </button>

        {/* External Google Maps Turn-by-Turn */}
        <a
          href={navUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-2.5 right-2.5 z-[400] inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brand-dark text-white font-label text-[11px] font-semibold shadow-md hover:brightness-110"
        >
          <span>Navigate ↗</span>
        </a>
      </div>

      {/* Full Screen In-App Map Overlay */}
      {isFullscreen && (
        <div className="fixed inset-0 z-[1000] bg-surface flex flex-col">
          {/* Top bar */}
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-surface/95 backdrop-blur-sm border-b border-brand-light shadow-sm z-[1010]">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="w-9 h-9 rounded-full bg-surface-subtle border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0"
                aria-label="Close full screen map"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-headline text-sm font-bold text-brand-dark truncate">
                    {isDelivering ? 'Route to Customer' : 'Route to Pickup'}
                  </span>
                  {orderNumber && (
                    <span className="font-mono text-[11px] text-muted-text shrink-0">{orderNumber}</span>
                  )}
                </div>
                {routeMeta && (
                  <div className="text-[11px] font-label text-brand-orange font-semibold">
                    {routeMeta.distance} {routeMeta.eta ? `· ${routeMeta.eta}` : ''}
                    {routeMeta.direct ? ' (direct)' : ' by road'}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark shrink-0 inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">close_fullscreen</span>
              <span>Exit</span>
            </button>
          </div>

          {/* Interactive full-height map */}
          <div className="relative flex-1 min-h-0">
            <div
              ref={fullContainerRef}
              className="w-full h-full decuise-clean-map z-0"
              aria-label="Full screen delivery route map"
            />

            {/* Floating Recenter Button */}
            <button
              type="button"
              onClick={recenterFullMap}
              className="absolute right-3 bottom-4 z-[400] w-10 h-10 rounded-full bg-white border border-brand-light shadow-md inline-flex items-center justify-center text-brand-dark hover:border-brand-orange"
              title="Recenter route"
              aria-label="Recenter route"
            >
              <span className="material-symbols-outlined text-[20px]">my_location</span>
            </button>
          </div>

          {/* Bottom floating info & action bar */}
          <div className="bg-surface border-t border-brand-light p-3.5 shadow-[0_-4px_16px_rgba(36,35,31,0.08)] flex flex-col gap-2.5 z-[1010]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-label font-bold uppercase tracking-wide text-muted-text">
                  {isDelivering ? 'Customer Dropoff' : 'Pickup Restaurant'}
                </div>
                <div className="font-headline text-sm font-bold text-brand-dark truncate">
                  {isDelivering ? customerName || 'Customer' : restaurantName}
                </div>
                <div className="text-xs text-muted-text line-clamp-2 mt-0.5">{dropoffAddress}</div>
              </div>
              {customerPhone && isDelivering && (
                <a
                  href={`tel:${customerPhone}`}
                  className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center shrink-0"
                  title="Call customer"
                  aria-label="Call customer"
                >
                  <span className="material-symbols-outlined text-[20px]">call</span>
                </a>
              )}
            </div>

            <div className="flex items-center gap-2">
              <a
                href={navUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs font-bold text-center inline-flex items-center justify-center gap-1.5 shadow-sm"
              >
                <span className="material-symbols-outlined text-[16px]">navigation</span>
                <span>Open Turn-by-Turn Navigation</span>
              </a>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="px-4 py-2.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
