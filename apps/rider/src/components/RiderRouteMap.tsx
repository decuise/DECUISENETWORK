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
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeRef = useRef<L.Polyline | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const restMarkerRef = useRef<L.Marker | null>(null);
  const homeMarkerRef = useRef<L.Marker | null>(null);
  const lastRouteKeyRef = useRef('');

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
      riderMarkerRef.current = null;
      restMarkerRef.current = null;
      homeMarkerRef.current = null;
      lastRouteKeyRef.current = '';
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const hasRider =
      typeof riderLat === 'number' &&
      typeof riderLng === 'number' &&
      Number.isFinite(riderLat) &&
      Number.isFinite(riderLng) &&
      (riderLat !== 0 || riderLng !== 0);

    const points: [number, number][] = [];

    if (homeCoords) {
      const pos: [number, number] = [homeCoords.lat, homeCoords.lng];
      points.push(pos);
      if (!homeMarkerRef.current) {
        homeMarkerRef.current = L.marker(pos, { icon: createHomeIcon() }).addTo(map);
      } else {
        homeMarkerRef.current.setLatLng(pos);
      }
    }

    if (restCoords) {
      const pos: [number, number] = [restCoords.lat, restCoords.lng];
      points.push(pos);
      if (!restMarkerRef.current) {
        restMarkerRef.current = L.marker(pos, { icon: createRestaurantIcon(restaurantName) }).addTo(map);
      } else {
        restMarkerRef.current.setLatLng(pos);
      }
    }

    if (hasRider) {
      const pos: [number, number] = [riderLat!, riderLng!];
      points.push(pos);
      if (!riderMarkerRef.current) {
        riderMarkerRef.current = L.marker(pos, { icon: createRiderIcon() }).addTo(map);
      } else {
        riderMarkerRef.current.setLatLng(pos);
      }
    }

    // Decide route leg:
    // - PICKED_UP / OUT_FOR_DELIVERY + GPS: live Rider -> Customer (dropoff)
    // - RIDER_ASSIGNED + GPS: live Rider -> Restaurant (pickup)
    // - Fallback: Restaurant -> Customer
    let origin: [number, number] | null = null;
    let destination: [number, number] | null = null;

    if ((status === 'OUT_FOR_DELIVERY' || status === 'PICKED_UP') && hasRider && homeCoords) {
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

    if (origin && destination) {
      const fitPoints = points.length >= 2 ? points : [origin, destination];
      map.fitBounds(L.latLngBounds(fitPoints), { padding: [44, 44], maxZoom: 16 });

      const key = `${origin[0].toFixed(4)},${origin[1].toFixed(4)}->${destination[0].toFixed(4)},${destination[1].toFixed(4)}`;
      if (lastRouteKeyRef.current === key && routeRef.current) return;
      lastRouteKeyRef.current = key;

      let cancelled = false;
      fetch(
        `https://router.project-osrm.org/route/v1/driving/${origin[1]},${origin[0]};${destination[1]},${destination[0]}?overview=full&geometries=geojson`
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { routes?: Array<{ geometry?: { coordinates?: [number, number][] } }> } | null) => {
          if (cancelled || !mapRef.current) return;
          const coords = data?.routes?.[0]?.geometry?.coordinates;
          const latlngs: [number, number][] = coords
            ? coords.map(([lng, lat]) => [lat, lng])
            : [origin!, destination!];
          if (routeRef.current) {
            routeRef.current.setLatLngs(latlngs);
          } else {
            routeRef.current = L.polyline(latlngs, {
              color: '#D95326',
              weight: 4,
              opacity: 0.95,
              lineCap: 'round',
              lineJoin: 'round',
              dashArray: coords ? undefined : '6, 8',
            }).addTo(mapRef.current);
          }
        })
        .catch(() => {
          if (cancelled || !mapRef.current) return;
          if (routeRef.current) {
            routeRef.current.setLatLngs([origin!, destination!]);
          } else {
            routeRef.current = L.polyline([origin!, destination!], {
              color: '#D95326',
              weight: 3,
              dashArray: '6, 8',
            }).addTo(mapRef.current);
          }
        });

      return () => {
        cancelled = true;
      };
    }

    if (points.length === 1) {
      map.setView(points[0], 15);
    }
  }, [riderLat, riderLng, restCoords, homeCoords, restaurantName, status]);

  const navOrigin = restCoords
    ? `${restCoords.lat},${restCoords.lng}`
    : restaurantQuery || restaurantName;

  const navDestination = homeCoords
    ? `${homeCoords.lat},${homeCoords.lng}`
    : dropoffAddress;

  const navUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(navOrigin)}&destination=${encodeURIComponent(navDestination)}&travelmode=driving`;

  return (
    <div className="relative rounded-xl overflow-hidden border border-brand-light bg-surface">
      <div ref={containerRef} className="w-full h-[210px] decuise-clean-map z-0" aria-label="Delivery route map" />
      <a
        href={navUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-2.5 right-2.5 z-[400] px-3 py-1.5 rounded-full bg-brand-dark text-white font-label text-[11px] font-semibold shadow-md hover:brightness-110"
      >
        Navigate ↗
      </a>
    </div>
  );
};
