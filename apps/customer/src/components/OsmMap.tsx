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

function createHomeIcon() {
  return L.divIcon({
    className: 'decuise-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
      <div style="width:36px;height:36px;border-radius:9999px;background:#24231F;border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(36,35,31,0.3);display:flex;align-items:center;justify-content:center;color:#FFFFFF;">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="M12 3l9 8h-3v9h-5v-6h-2v6H6v-9H3l9-8z"/></svg>
      </div>
      <div style="width:4px;height:4px;border-radius:9999px;background:#24231F;margin-top:-2px;"></div>
      <span style="padding:3px 10px;border-radius:8px;background:#FFFFFF;color:#24231F;font-size:10.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;box-shadow:0 2px 8px rgba(36,35,31,0.16);white-space:nowrap;">HOME</span>
    </div>`,
    iconSize: [64, 68],
    iconAnchor: [32, 38],
    popupAnchor: [0, -34],
  });
}

function createRestaurantIcon(label: string) {
  const safeLabel = label.length > 20 ? `${label.slice(0, 19)}…` : label;
  return L.divIcon({
    className: 'decuise-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
      <div style="width:36px;height:36px;border-radius:9999px;background:#24231F;border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(36,35,31,0.3);display:flex;align-items:center;justify-content:center;color:#FFFFFF;">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>
      </div>
      <div style="width:4px;height:4px;border-radius:9999px;background:#24231F;margin-top:-2px;"></div>
      <span style="padding:3px 10px;border-radius:8px;background:#FFFFFF;color:#24231F;font-size:10px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;box-shadow:0 2px 8px rgba(36,35,31,0.16);white-space:nowrap;">${safeLabel}</span>
    </div>`,
    iconSize: [140, 68],
    iconAnchor: [70, 38],
    popupAnchor: [0, -34],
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
    popupAnchor: [0, -24],
  });
}

/**
 * Generates a gentle curved quadratic Bezier arc between two lat/lng points
 * for the pre-rider dotted line (Image 1 style).
 */
function buildCurvedArc(from: [number, number], to: [number, number], segments = 28): [number, number][] {
  const midLat = (from[0] + to[0]) / 2;
  const midLng = (from[1] + to[1]) / 2;
  const dLat = to[0] - from[0];
  const dLng = to[1] - from[1];
  const dist = Math.hypot(dLat, dLng) || 0.001;
  // Offset perpendicular to line for a graceful gentle curve
  const offset = dist * 0.14;
  const ctrlLat = midLat + (-dLng / dist) * offset;
  const ctrlLng = midLng + (dLat / dist) * offset;

  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    pts.push([
      inv * inv * from[0] + 2 * inv * t * ctrlLat + t * t * to[0],
      inv * inv * from[1] + 2 * inv * t * ctrlLng + t * t * to[1],
    ]);
  }
  return pts;
}

const DEFAULT_CENTER: [number, number] = [16.5449, 81.5212]; // Bhimavaram fallback
// 100% free OpenStreetMap tiles (no API key ever) styled with .decuise-clean-map CSS filter
const CLEAN_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const CLEAN_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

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
      zoomControl: false,
      attributionControl: true,
    });
    L.control.zoom({ position: 'topright' }).addTo(map);

    L.tileLayer(CLEAN_TILE_URL, {
      attribution: CLEAN_ATTRIBUTION,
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

  return <div ref={containerRef} className={`${className} decuise-clean-map z-0`} aria-label="Delivery location map" />;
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
    L.tileLayer(CLEAN_TILE_URL, { maxZoom: 18 }).addTo(map);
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
      <div ref={containerRef} className="w-full h-full pointer-events-none decuise-clean-map" />
    </button>
  );
};

export interface DeliveryTrackingMapProps {
  customerLat?: number | null;
  customerLng?: number | null;
  restaurantLat?: number | null;
  restaurantLng?: number | null;
  riderLat?: number | null;
  riderLng?: number | null;
  restaurantName?: string;
  orderStatus?: string;
  showRoute?: boolean;
  className?: string;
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

/**
 * Live delivery tracking map using OpenStreetMap + free OSRM road route polyline.
 * - PENDING: shows restaurant & home markers without a route line yet
 * - CONFIRMED / PREPARING / READY_FOR_PICKUP: draws road route Restaurant -> Home
 * - RIDER_ASSIGNED / PICKED_UP / OUT_FOR_DELIVERY: draws live Rider -> Home (or Restaurant -> Home fallback)
 * - DELIVERED / CANCELLED: removes the route line and rider/restaurant pins cleanly
 */
export const DeliveryTrackingMap: React.FC<DeliveryTrackingMapProps> = ({
  customerLat,
  customerLng,
  restaurantLat,
  restaurantLng,
  riderLat,
  riderLng,
  restaurantName = 'Restaurant',
  orderStatus = 'PENDING',
  showRoute,
  className = 'w-full h-[360px] sm:h-[400px] rounded-2xl overflow-hidden border border-brand-light',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeRef = useRef<L.Polyline | null>(null);
  const riderMarkerRef = useRef<L.Marker | null>(null);
  const restaurantMarkerRef = useRef<L.Marker | null>(null);
  const customerMarkerRef = useRef<L.Marker | null>(null);
  const lastRouteKeyRef = useRef<string>('');
  const lastBoundsPointsRef = useRef<[number, number][]>([]);

  const hasCustomer = isValidCoord(customerLat, customerLng);
  const hasRestaurant = isValidCoord(restaurantLat, restaurantLng);
  const hasRider = isValidCoord(riderLat, riderLng);

  const isCompleted = orderStatus === 'DELIVERED' || orderStatus === 'CANCELLED';
  const isPreRider =
    orderStatus === 'PENDING' ||
    orderStatus === 'CONFIRMED' ||
    orderStatus === 'PREPARING' ||
    orderStatus === 'READY_FOR_PICKUP';
  const isRiderStage =
    orderStatus === 'RIDER_ASSIGNED' ||
    orderStatus === 'PICKED_UP' ||
    orderStatus === 'OUT_FOR_DELIVERY';

  const shouldShowRoute =
    typeof showRoute === 'boolean' ? showRoute : !isCompleted;

  const center: [number, number] = hasCustomer
    ? [customerLat!, customerLng!]
    : hasRestaurant
      ? [restaurantLat!, restaurantLng!]
      : hasRider
        ? [riderLat!, riderLng!]
        : DEFAULT_CENTER;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom: 15,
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
      restaurantMarkerRef.current = null;
      customerMarkerRef.current = null;
      lastRouteKeyRef.current = '';
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const boundsPoints: [number, number][] = [];

    // Customer (Home) marker
    if (hasCustomer) {
      const cPos: [number, number] = [customerLat!, customerLng!];
      boundsPoints.push(cPos);
      if (!customerMarkerRef.current) {
        customerMarkerRef.current = L.marker(cPos, { icon: createHomeIcon() })
          .bindPopup('Delivery Address')
          .addTo(map);
      } else {
        customerMarkerRef.current.setLatLng(cPos);
      }
    } else if (customerMarkerRef.current) {
      customerMarkerRef.current.remove();
      customerMarkerRef.current = null;
    }

    // Restaurant marker (hide once delivered/cancelled for a clean finished map)
    if (hasRestaurant && !isCompleted) {
      const restPos: [number, number] = [restaurantLat!, restaurantLng!];
      boundsPoints.push(restPos);
      if (!restaurantMarkerRef.current) {
        restaurantMarkerRef.current = L.marker(restPos, { icon: createRestaurantIcon(restaurantName) })
          .bindPopup(restaurantName)
          .addTo(map);
      } else {
        restaurantMarkerRef.current.setLatLng(restPos);
        restaurantMarkerRef.current.setIcon(createRestaurantIcon(restaurantName));
      }
    } else if (restaurantMarkerRef.current) {
      restaurantMarkerRef.current.remove();
      restaurantMarkerRef.current = null;
    }

    // Rider marker (only while rider stage is active & GPS is available)
    if (hasRider && isRiderStage) {
      const rPos: [number, number] = [riderLat!, riderLng!];
      boundsPoints.push(rPos);
      if (!riderMarkerRef.current) {
        riderMarkerRef.current = L.marker(rPos, { icon: createRiderIcon() })
          .bindPopup(`${restaurantName} Rider`)
          .addTo(map);
      } else {
        riderMarkerRef.current.setLatLng(rPos);
      }
    } else if (riderMarkerRef.current) {
      riderMarkerRef.current.remove();
      riderMarkerRef.current = null;
    }

    // Save latest points for recenter button
    lastBoundsPointsRef.current = boundsPoints;

    // Remove route immediately when order is DELIVERED or CANCELLED
    if (!shouldShowRoute) {
      if (routeRef.current) {
        routeRef.current.remove();
        routeRef.current = null;
      }
      lastRouteKeyRef.current = '';
      if (boundsPoints.length >= 2) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [56, 56], maxZoom: 16 });
      } else if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 15);
      }
      return;
    }

    // IMAGE 1 STYLE: Before rider picks up, show a graceful curved dotted arc Restaurant -> HOME
    if (isPreRider) {
      if (hasRestaurant && hasCustomer) {
        const arcPoints = buildCurvedArc([restaurantLat!, restaurantLng!], [customerLat!, customerLng!]);
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [70, 70], maxZoom: 16 });
        if (routeRef.current) {
          routeRef.current.setLatLngs(arcPoints);
          routeRef.current.setStyle({
            color: '#24231F',
            weight: 2.8,
            opacity: 0.72,
            dashArray: '1, 8',
            lineCap: 'round',
          });
        } else {
          routeRef.current = L.polyline(arcPoints, {
            color: '#24231F',
            weight: 2.8,
            opacity: 0.72,
            dashArray: '1, 8',
            lineCap: 'round',
          }).addTo(map);
        }
        lastRouteKeyRef.current = 'arc';
      } else if (boundsPoints.length === 1) {
        map.setView(boundsPoints[0], 15);
      }
      return;
    }

    // IMAGE 2 STYLE: Rider accepted / picked up / out for delivery -> solid orange OSRM road route
    let origin: [number, number] | null = null;
    let destination: [number, number] | null = null;

    if ((orderStatus === 'OUT_FOR_DELIVERY' || orderStatus === 'PICKED_UP') && hasRider && hasCustomer) {
      origin = [riderLat!, riderLng!];
      destination = [customerLat!, customerLng!];
    } else if (orderStatus === 'RIDER_ASSIGNED' && hasRider && hasRestaurant) {
      origin = [riderLat!, riderLng!];
      destination = [restaurantLat!, restaurantLng!];
    } else if (orderStatus === 'RIDER_ASSIGNED' && hasRider && hasCustomer) {
      origin = [riderLat!, riderLng!];
      destination = [customerLat!, customerLng!];
    } else if (hasRestaurant && hasCustomer) {
      origin = [restaurantLat!, restaurantLng!];
      destination = [customerLat!, customerLng!];
    } else if (hasRider && hasCustomer) {
      origin = [riderLat!, riderLng!];
      destination = [customerLat!, customerLng!];
    }

    if (origin && destination) {
      const routePoints: [number, number][] = boundsPoints.length >= 2 ? boundsPoints : [origin, destination];
      map.fitBounds(L.latLngBounds(routePoints), { padding: [64, 64], maxZoom: 16 });

      const routeKey = `road:${origin[0].toFixed(4)},${origin[1].toFixed(4)}->${destination[0].toFixed(4)},${destination[1].toFixed(4)}`;
      if (lastRouteKeyRef.current === routeKey && routeRef.current) {
        return;
      }
      lastRouteKeyRef.current = routeKey;

      let cancelled = false;
      const [oLat, oLng] = origin;
      const [dLat, dLng] = destination;

      // Free OSRM road route polyline (solid orange)
      fetch(`https://router.project-osrm.org/route/v1/driving/${oLng},${oLat};${dLng},${dLat}?overview=full&geometries=geojson`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { routes?: Array<{ geometry?: { coordinates?: [number, number][] } }> } | null) => {
          if (cancelled || !mapRef.current) return;
          const coords = data?.routes?.[0]?.geometry?.coordinates;
          const latlngs: [number, number][] = coords
            ? coords.map(([lng, lat]) => [lat, lng])
            : [origin!, destination!];
          if (routeRef.current) {
            routeRef.current.setLatLngs(latlngs);
            routeRef.current.setStyle({
              color: '#D95326',
              weight: 4.5,
              opacity: 0.96,
              dashArray: coords ? '' : '6, 8',
              lineCap: 'round',
              lineJoin: 'round',
            });
          } else {
            routeRef.current = L.polyline(latlngs, {
              color: '#D95326',
              weight: 4.5,
              opacity: 0.96,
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
            routeRef.current.setStyle({ color: '#D95326', dashArray: '6, 8', weight: 3.5 });
          } else {
            routeRef.current = L.polyline([origin!, destination!], {
              color: '#D95326',
              weight: 3.5,
              dashArray: '6, 8',
            }).addTo(mapRef.current);
          }
        });

      return () => {
        cancelled = true;
      };
    } else if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [56, 56], maxZoom: 16 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 15);
    }
  }, [
    customerLat,
    customerLng,
    restaurantLat,
    restaurantLng,
    riderLat,
    riderLng,
    hasCustomer,
    hasRestaurant,
    hasRider,
    restaurantName,
    orderStatus,
    isCompleted,
    isPreRider,
    isRiderStage,
    shouldShowRoute,
  ]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts = lastBoundsPointsRef.current;
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [64, 64], maxZoom: 16, animate: true });
    } else if (pts.length === 1) {
      map.setView(pts[0], 15, { animate: true });
    }
  };

  return (
    <div className={`relative ${className}`}>
      <div ref={containerRef} className="w-full h-full decuise-clean-map z-0" aria-label="Live delivery tracking map" />
      <button
        type="button"
        onClick={handleRecenter}
        title="Recenter map"
        aria-label="Recenter map"
        className="absolute bottom-3 left-3 z-[400] w-10 h-10 rounded-full bg-white border border-brand-light shadow-md inline-flex items-center justify-center text-brand-orange hover:bg-orange-tint transition-colors"
      >
        <span className="material-symbols-outlined text-[20px]">my_location</span>
      </button>
    </div>
  );
};
