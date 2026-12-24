import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

// Branded SVG pin icons (no broken image paths in Vite / Android APK builds!)
function createPinIcon(color: string, innerIcon = '') {
  return L.divIcon({
    className: 'decuise-map-pin',
    html: `<div style="position:relative;width:36px;height:44px;display:flex;align-items:center;justify-content:center;">
      <svg viewBox="0 0 36 44" width="36" height="44" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 6px rgba(36,35,31,0.28));">
        <path d="M18 2C9.16 2 2 9.16 2 18c0 12 16 24 16 24s16-12 16-24C34 9.16 26.84 2 18 2z" fill="${color}" stroke="#FFFFFF" stroke-width="2.5"/>
        <circle cx="18" cy="17.5" r="7" fill="#FFFFFF"/>
      </svg>
      ${innerIcon ? `<span style="position:absolute;top:11px;font-size:13px;line-height:1;color:${color};font-weight:700;">${innerIcon}</span>` : ''}
    </div>`,
    iconSize: [36, 44],
    iconAnchor: [18, 42],
    popupAnchor: [0, -38],
  });
}

const DEFAULT_CENTER: [number, number] = [16.5449, 81.5212]; // Bhimavaram fallback
const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export interface AddressPickerMapProps {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
  className?: string;
}

/**
 * Interactive Leaflet + OpenStreetMap picker with a draggable pin and tap-to-move support.
 */
export const AddressPickerMap: React.FC<AddressPickerMapProps> = ({
  latitude,
  longitude,
  onChange,
  className = 'w-full h-[210px] rounded-xl overflow-hidden border border-brand-light',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0);
  const initialLat = hasCoords ? latitude : DEFAULT_CENTER[0];
  const initialLng = hasCoords ? longitude : DEFAULT_CENTER[1];

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: hasCoords ? 16 : 13,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([initialLat, initialLng], {
      draggable: true,
      icon: createPinIcon('#6D4AA6'),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChangeRef.current(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    // Ensure tiles render cleanly inside animated/mobile containers
    const t = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (!hasCoords) return;
    const current = markerRef.current.getLatLng();
    if (Math.abs(current.lat - latitude) > 0.0001 || Math.abs(current.lng - longitude) > 0.0001) {
      markerRef.current.setLatLng([latitude, longitude]);
      mapRef.current.setView([latitude, longitude], Math.max(mapRef.current.getZoom(), 15), {
        animate: true,
      });
    }
  }, [latitude, longitude, hasCoords]);

  return <div ref={containerRef} className={`${className} z-0`} aria-label="Delivery location map" />;
};

/**
 * Compact static-like OpenStreetMap thumbnail for manual address entry.
 */
export const MiniMapPreview: React.FC<{
  latitude: number;
  longitude: number;
  onClick?: () => void;
}> = ({ latitude, longitude, onClick }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const hasCoords = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0);
  const lat = hasCoords ? latitude : DEFAULT_CENTER[0];
  const lng = hasCoords ? longitude : DEFAULT_CENTER[1];

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: hasCoords ? 15 : 12,
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      attributionControl: false,
      boxZoom: false,
      keyboard: false,
    });
    L.tileLayer(OSM_TILE_URL, { maxZoom: 18 }).addTo(map);
    L.marker([lat, lng], { icon: createPinIcon('#6D4AA6') }).addTo(map);
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
    };
  }, [lat, lng, hasCoords]);

  return (
    <button
      type="button"
      onClick={onClick}
      title="Adjust location on map"
      className="relative w-14 h-14 shrink-0 rounded-xl overflow-hidden border border-brand-light bg-[#F3EEFA] cursor-pointer"
    >
      <div ref={containerRef} className="w-full h-full pointer-events-none" />
    </button>
  );
};

export interface DeliveryTrackingMapProps {
  customerLat?: number | null;
  customerLng?: number | null;
  riderLat?: number | null;
  riderLng?: number | null;
  restaurantName?: string;
  className?: string;
}

/**
 * Live delivery tracking map using OpenStreetMap + optional free OSRM road route polyline.
 */
export const DeliveryTrackingMap: React.FC<DeliveryTrackingMapProps> = ({
  customerLat,
  customerLng,
  riderLat,
  riderLng,
  restaurantName = 'Restaurant',
  className = 'w-full h-[260px] rounded-xl overflow-hidden border border-brand-light',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeRef = useRef<L.Polyline | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);

  const hasCustomer = typeof customerLat === 'number' && typeof customerLng === 'number' && (customerLat !== 0 || customerLng !== 0);
  const hasRider = typeof riderLat === 'number' && typeof riderLng === 'number' && (riderLat !== 0 || riderLng !== 0);
  const center: [number, number] = hasRider
    ? [riderLat!, riderLng!]
    : hasCustomer
      ? [customerLat!, customerLng!]
      : DEFAULT_CENTER;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom: 14,
      zoomControl: true,
    });
    L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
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
      customerMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const points: [number, number][] = [];

    if (hasCustomer) {
      const cPos: [number, number] = [customerLat!, customerLng!];
      points.push(cPos);
      if (!customerMarkerRef.current) {
        customerMarkerRef.current = L.marker(cPos, { icon: createPinIcon('#6D4AA6', 'H') })
          .bindPopup('Delivery Address')
          .addTo(map);
      } else {
        customerMarkerRef.current.setLatLng(cPos);
      }
    }

    if (hasRider) {
      const rPos: [number, number] = [riderLat!, riderLng!];
      points.push(rPos);
      if (!riderMarkerRef.current) {
        riderMarkerRef.current = L.marker(rPos, { icon: createPinIcon('#D95326', 'R') })
          .bindPopup(`${restaurantName} Rider`)
          .addTo(map);
      } else {
        riderMarkerRef.current.setLatLng(rPos);
      }
    }

    if (points.length === 2) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });

      // Free OSRM road route polyline
      fetch(`https://router.project-osrm.org/route/v1/driving/${riderLng},${riderLat};${customerLng},${customerLat}?overview=full&geometries=geojson`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { routes?: Array<{ geometry?: { coordinates?: [number, number][] } }> } | null) => {
          if (!mapRef.current) return;
          const coords = data?.routes?.[0]?.geometry?.coordinates;
          const latlngs: [number, number][] = coords
            ? coords.map(([lng, lat]) => [lat, lng])
            : points;
          if (routeRef.current) {
            routeRef.current.setLatLngs(latlngs);
          } else {
            routeRef.current = L.polyline(latlngs, {
              color: '#D95326',
              weight: 4,
              opacity: 0.85,
              dashArray: coords ? undefined : '6, 8',
            }).addTo(mapRef.current);
          }
        })
        .catch(() => {
          if (!mapRef.current) return;
          if (routeRef.current) {
            routeRef.current.setLatLngs(points);
          } else {
            routeRef.current = L.polyline(points, {
              color: '#D95326',
              weight: 3,
              dashArray: '6, 8',
            }).addTo(mapRef.current);
          }
        });
    } else if (points.length === 1) {
      map.setView(points[0], 15);
    }
  }, [customerLat, customerLng, riderLat, riderLng, hasCustomer, hasRider, restaurantName]);

  return <div ref={containerRef} className={`${className} z-0`} aria-label="Live delivery tracking map" />;
};
