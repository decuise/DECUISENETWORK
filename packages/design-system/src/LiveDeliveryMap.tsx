import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';

export interface MapPoint {
  lat?: number | null;
  lng?: number | null;
  label?: string;
  address?: string | null;
  recordedAt?: string | null;
}

export interface LiveDeliveryMapProps {
  restaurant?: MapPoint;
  customer?: MapPoint;
  rider?: MapPoint;
  heightClass?: string;
}

function isValidCoord(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (Math.abs(lat) > 0.0001 || Math.abs(lng) > 0.0001)
  );
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function createPinEl(bg: string, label: string, pulse = false): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.alignItems = 'center';
  wrap.style.pointerEvents = 'none';

  const badge = document.createElement('div');
  badge.textContent = label;
  badge.style.background = bg;
  badge.style.color = '#FFFFFF';
  badge.style.fontSize = '11px';
  badge.style.fontWeight = '700';
  badge.style.padding = '3px 8px';
  badge.style.borderRadius = '999px';
  badge.style.boxShadow = '0 2px 8px rgba(0,0,0,0.28)';
  badge.style.whiteSpace = 'nowrap';
  badge.style.marginBottom = '4px';

  const dot = document.createElement('div');
  dot.style.width = pulse ? '16px' : '12px';
  dot.style.height = pulse ? '16px' : '12px';
  dot.style.borderRadius = '999px';
  dot.style.background = bg;
  dot.style.border = '2.5px solid #FFFFFF';
  dot.style.boxShadow = pulse ? `0 0 0 6px rgba(235, 62, 0, 0.28)` : '0 2px 6px rgba(0,0,0,0.3)';

  wrap.appendChild(badge);
  wrap.appendChild(dot);
  return wrap;
}

async function geocodeAddress(address: string): Promise<[number, number] | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`,
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = rows[0];
    if (!first?.lat || !first?.lon) return null;
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    return isValidCoord(lat, lng) ? [lng, lat] : null;
  } catch {
    return null;
  }
}

export const LiveDeliveryMap: React.FC<LiveDeliveryMapProps> = ({
  restaurant,
  customer,
  rider,
  heightClass = 'h-72 md:h-80',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Record<string, maplibregl.Marker>>({});
  const [mapReady, setMapReady] = useState(false);
  const [fallbackRest, setFallbackRest] = useState<[number, number] | null>(null);
  const [fallbackCust, setFallbackCust] = useState<[number, number] | null>(null);

  useEffect(() => {
    let active = true;
    if (!isValidCoord(restaurant?.lat, restaurant?.lng) && restaurant?.address) {
      void geocodeAddress(restaurant.address).then((c) => {
        if (active && c) setFallbackRest(c);
      });
    }
    if (!isValidCoord(customer?.lat, customer?.lng) && customer?.address) {
      void geocodeAddress(customer.address).then((c) => {
        if (active && c) setFallbackCust(c);
      });
    }
    return () => {
      active = false;
    };
  }, [restaurant?.lat, restaurant?.lng, restaurant?.address, customer?.lat, customer?.lng, customer?.address]);

  const restCoord = useMemo<[number, number] | null>(
    () =>
      isValidCoord(restaurant?.lat, restaurant?.lng)
        ? [Number(restaurant!.lng), Number(restaurant!.lat)]
        : fallbackRest,
    [restaurant?.lat, restaurant?.lng, fallbackRest],
  );

  const custCoord = useMemo<[number, number] | null>(
    () =>
      isValidCoord(customer?.lat, customer?.lng)
        ? [Number(customer!.lng), Number(customer!.lat)]
        : fallbackCust,
    [customer?.lat, customer?.lng, fallbackCust],
  );

  const riderCoord = useMemo<[number, number] | null>(
    () =>
      isValidCoord(rider?.lat, rider?.lng)
        ? [Number(rider!.lng), Number(rider!.lat)]
        : null,
    [rider?.lat, rider?.lng],
  );

  const stats = useMemo(() => {
    const from = riderCoord || restCoord;
    if (!from || !custCoord) return null;
    const km = haversineKm(from[1], from[0], custCoord[1], custCoord[0]);
    const etaMin = Math.max(2, Math.round((km / 22) * 60));
    return { km: km.toFixed(1), etaMin };
  }, [riderCoord, restCoord, custCoord]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initialCenter: [number, number] = riderCoord || custCoord || restCoord || [77.209, 28.6139];
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          'carto-voyager': {
            type: 'raster',
            tiles: [
              'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
              'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
              'https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
              'https://d.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
            ],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors © CARTO',
          },
        },
        layers: [
          {
            id: 'carto-voyager-layer',
            type: 'raster',
            source: 'carto-voyager',
            minzoom: 0,
            maxzoom: 20,
          },
        ],
      },
      center: initialCenter,
      zoom: 14,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.on('load', () => {
      if (!map.getSource('delivery-route')) {
        map.addSource('delivery-route', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
        map.addLayer({
          id: 'delivery-route-line',
          type: 'line',
          source: 'delivery-route',
          paint: {
            'line-color': '#EB3E00',
            'line-width': 4,
            'line-dasharray': [2, 1.5],
          },
        });
      }
      setMapReady(true);
    });
    mapRef.current = map;

    return () => {
      Object.values(markersRef.current).forEach((m) => m.remove());
      markersRef.current = {};
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const upsertMarker = (key: string, coord: [number, number] | null, bg: string, label: string, pulse = false) => {
      if (!coord) {
        if (markersRef.current[key]) {
          markersRef.current[key].remove();
          delete markersRef.current[key];
        }
        return;
      }
      if (markersRef.current[key]) {
        markersRef.current[key].setLngLat(coord);
      } else {
        markersRef.current[key] = new maplibregl.Marker({ element: createPinEl(bg, label, pulse), anchor: 'bottom' })
          .setLngLat(coord)
          .addTo(map);
      }
    };

    upsertMarker('restaurant', restCoord, '#1F1E00', restaurant?.label || 'Restaurant');
    upsertMarker('customer', custCoord, '#5E00EB', customer?.label || 'Delivery');
    upsertMarker('rider', riderCoord, '#EB3E00', rider?.label || 'Rider', true);

    if (mapReady) {
      const src = map.getSource('delivery-route') as maplibregl.GeoJSONSource | undefined;
      if (src) {
        const coords: [number, number][] = [];
        if (restCoord && !riderCoord) coords.push(restCoord);
        if (riderCoord) coords.push(riderCoord);
        if (custCoord) coords.push(custCoord);
        src.setData(
          coords.length >= 2
            ? {
                type: 'FeatureCollection',
                features: [
                  {
                    type: 'Feature',
                    properties: {},
                    geometry: { type: 'LineString', coordinates: coords },
                  },
                ],
              }
            : { type: 'FeatureCollection', features: [] },
        );
      }
    }

    const allCoords = [restCoord, custCoord, riderCoord].filter((c): c is [number, number] => Boolean(c));
    if (allCoords.length === 1) {
      map.easeTo({ center: allCoords[0], zoom: 14, duration: 500 });
    } else if (allCoords.length >= 2) {
      const bounds = allCoords.reduce(
        (b, c) => b.extend(c),
        new maplibregl.LngLatBounds(allCoords[0], allCoords[0]),
      );
      map.fitBounds(bounds, { padding: 56, maxZoom: 15, duration: 600 });
    }
  }, [restCoord, custCoord, riderCoord, restaurant?.label, customer?.label, rider?.label, mapReady]);

  return (
    <div className="rounded-xl border border-brand-light overflow-hidden bg-surface">
      <div className="px-4 py-2.5 bg-surface-subtle border-b border-brand-light flex flex-wrap items-center justify-between gap-2 text-body-xs">
        <div className="flex items-center gap-2 font-label text-label-sm text-brand-dark">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-brand-orange" />
          <span>{riderCoord ? 'Live Rider GPS Active' : 'Delivery Map (Waiting for Rider GPS)'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-muted-text">
          {stats && (
            <span className="font-label text-label-sm text-brand-dark">
              {stats.km} km away · ETA ~{stats.etaMin} min
            </span>
          )}
          {rider?.recordedAt && (
            <span>Updated {new Date(rider.recordedAt).toLocaleTimeString()}</span>
          )}
        </div>
      </div>
      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </div>
  );
};
