import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';

function createKitchenPinIcon() {
  return L.divIcon({
    className: 'decuise-map-pin',
    html: `<div style="position:relative;width:40px;height:48px;display:flex;align-items:center;justify-content:center;">
      <svg viewBox="0 0 36 44" width="40" height="48" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 10px rgba(217,83,38,0.38));">
        <path d="M18 2C9.16 2 2 9.16 2 18c0 12 16 24 16 24s16-12 16-24C34 9.16 26.84 2 18 2z" fill="#D95326" stroke="#FFFFFF" stroke-width="2.5"/>
        <circle cx="18" cy="17.5" r="7" fill="#FFFFFF"/>
      </svg>
    </div>`,
    iconSize: [40, 48],
    iconAnchor: [20, 46],
  });
}

export const PartnerMapPickerModal: React.FC<{
  initialLat?: string;
  initialLng?: string;
  onConfirm: (lat: string, lng: string, address: string) => void;
  onClose: () => void;
}> = ({ initialLat, initialLng, onConfirm, onClose }) => {
  const parsedLat = Number(initialLat);
  const parsedLng = Number(initialLng);
  const hasInitial = Number.isFinite(parsedLat) && Number.isFinite(parsedLng) && (parsedLat !== 0 || parsedLng !== 0);
  const startLat = hasInitial ? parsedLat : 16.5449;
  const startLng = hasInitial ? parsedLng : 81.5212;

  const [lat, setLat] = useState(startLat);
  const [lng, setLng] = useState(startLng);
  const [address, setAddress] = useState('');
  const [loadingAddr, setLoadingAddr] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const reverseGeocode = async (nextLat: number, nextLng: number) => {
    setLoadingAddr(true);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${nextLat}&lon=${nextLng}`
      );
      if (resp.ok) {
        const data = (await resp.json()) as { display_name?: string };
        if (data.display_name) setAddress(data.display_name);
      }
    } catch {
      // Keep coordinates even if reverse lookup fails
    } finally {
      setLoadingAddr(false);
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [startLat, startLng],
      zoom: hasInitial ? 17 : 14,
      zoomControl: false,
    });
    L.control.zoom({ position: 'topright' }).addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([startLat, startLng], {
      draggable: true,
      icon: createKitchenPinIcon(),
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setLat(pos.lat);
      setLng(pos.lng);
      void reverseGeocode(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      setLat(e.latlng.lat);
      setLng(e.latlng.lng);
      void reverseGeocode(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;
    void reverseGeocode(startLat, startLng);

    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-brand-dark/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-2xl bg-brand-white border border-brand-light rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-brand-light flex items-center justify-between gap-3">
          <div>
            <h3 className="font-headline text-title-md font-bold text-brand-dark">Set Kitchen Pin on Map</h3>
            <p className="font-body text-[12px] text-muted-text">
              Drag the orange pin or tap anywhere on the map to set your exact kitchen entrance.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div ref={containerRef} className="w-full h-[360px] decuise-clean-map z-0" />

        <div className="px-5 py-4 border-t border-brand-light flex flex-col gap-3 bg-surface">
          <div className="text-body-sm">
            <div className="font-mono text-[11px] text-muted-text">
              {lat.toFixed(6)}, {lng.toFixed(6)}
            </div>
            <div className="text-brand-dark mt-0.5 line-clamp-2">
              {loadingAddr ? 'Finding address...' : address || 'Selected coordinates ready to confirm.'}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(lat.toFixed(6), lng.toFixed(6), address)}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-sm font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              <span>Confirm Pin</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
