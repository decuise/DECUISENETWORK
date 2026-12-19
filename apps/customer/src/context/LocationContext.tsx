import React, { createContext, useContext, useEffect, useState } from 'react';
import { UserAddress } from '@decuise/shared-types';
import { apiClient } from '../lib/env';
import { useAuth } from './AuthContext';

export interface DetectedLocation {
  label: string;
  line1: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  latitude: number;
  longitude: number;
  isApproximate?: boolean;
}

interface LocationContextValue {
  locationLabel: string;
  detected: DetectedLocation | null;
  detecting: boolean;
  locationError: string;
  enableLocationAccess: () => Promise<DetectedLocation | null>;
  searchAddress: (query: string) => Promise<DetectedLocation[]>;
  setManualLocation: (loc: DetectedLocation) => void;
}

const STORAGE_KEY = 'decuise_customer_location';
const LocationContext = createContext<LocationContextValue | null>(null);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [detected, setDetected] = useState<DetectedLocation | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as DetectedLocation) : null;
    } catch {
      return null;
    }
  });
  const [defaultAddrLabel, setDefaultAddrLabel] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [locationError, setLocationError] = useState('');

  useEffect(() => {
    if (!user) {
      setDefaultAddrLabel(null);
      return;
    }
    apiClient
      .get<UserAddress[]>('/api/v1/customers/addresses')
      .then((res) => {
        const list = res.data ?? [];
        const def = list.find((a) => a.is_default) || list[0];
        if (def) {
          setDefaultAddrLabel(`${def.label} • ${def.city}`);
        }
      })
      .catch(() => {});
  }, [user]);

  const getBrowserPosition = (enableHighAccuracy: boolean, timeout: number, maximumAge: number) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy,
        timeout,
        maximumAge,
      });
    });

  const reverseGeocode = async (latitude: number, longitude: number) => {
    let line1 = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
    let city = '';
    let state = '';
    let postal_code = '';
    let country = 'US';

    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          address?: {
            house_number?: string;
            road?: string;
            neighbourhood?: string;
            suburb?: string;
            city?: string;
            town?: string;
            village?: string;
            city_district?: string;
            county?: string;
            state?: string;
            postcode?: string;
            country_code?: string;
          };
        };
        const a = data.address || {};
        const street =
          [a.house_number, a.road].filter(Boolean).join(' ') || a.neighbourhood || a.suburb;
        if (street) line1 = street;
        city = a.city || a.town || a.village || a.city_district || a.county || '';
        state = a.state || '';
        postal_code = a.postcode || '';
        if (a.country_code) country = a.country_code.toUpperCase();
      }
    } catch {
      // Reverse geocoding fallback uses coordinates
    }

    return { line1, city, state, postal_code, country };
  };

  const fetchIpLocation = async (): Promise<DetectedLocation | null> => {
    try {
      const resp = await fetch('https://ipwho.is/');
      if (resp.ok) {
        const data = (await resp.json()) as {
          success?: boolean;
          latitude?: number;
          longitude?: number;
          city?: string;
          region?: string;
          postal?: string;
          country_code?: string;
        };
        if (data.success !== false && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          const city = data.city || '';
          const state = data.region || '';
          const line1 = city || `${data.latitude.toFixed(4)}, ${data.longitude.toFixed(4)}`;
          return {
            label: city ? (state ? `${city}, ${state}` : city) : line1,
            line1,
            city,
            state,
            postal_code: data.postal || '',
            country: (data.country_code || 'US').toUpperCase(),
            latitude: data.latitude,
            longitude: data.longitude,
            isApproximate: true,
          };
        }
      }
    } catch {
      // Try secondary IP geolocation provider
    }

    try {
      const resp = await fetch('https://ipapi.co/json/');
      if (resp.ok) {
        const data = (await resp.json()) as {
          latitude?: number;
          longitude?: number;
          city?: string;
          region?: string;
          postal?: string;
          country_code?: string;
        };
        if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          const city = data.city || '';
          const state = data.region || '';
          const line1 = city || `${data.latitude.toFixed(4)}, ${data.longitude.toFixed(4)}`;
          return {
            label: city ? (state ? `${city}, ${state}` : city) : line1,
            line1,
            city,
            state,
            postal_code: data.postal || '',
            country: (data.country_code || 'US').toUpperCase(),
            latitude: data.latitude,
            longitude: data.longitude,
            isApproximate: true,
          };
        }
      }
    } catch {
      // Both IP fallbacks failed
    }
    return null;
  };

  const enableLocationAccess = async (): Promise<DetectedLocation | null> => {
    setLocationError('');
    setDetecting(true);
    try {
      let pos: GeolocationPosition | null = null;
      let permissionDenied = false;

      if ('geolocation' in navigator) {
        try {
          pos = await getBrowserPosition(true, 10000, 60000);
        } catch (err) {
          const geoErr = err as GeolocationPositionError;
          if (geoErr?.code === 1) {
            permissionDenied = true;
          } else {
            try {
              pos = await getBrowserPosition(false, 12000, 300000);
            } catch (err2) {
              const geoErr2 = err2 as GeolocationPositionError;
              if (geoErr2?.code === 1) {
                permissionDenied = true;
              }
            }
          }
        }
      }

      if (permissionDenied) {
        setLocationError('Location permission was denied. Allow location access in your browser settings.');
        return null;
      }

      if (pos) {
        const latitude = pos.coords.latitude;
        const longitude = pos.coords.longitude;
        const geo = await reverseGeocode(latitude, longitude);
        const next: DetectedLocation = {
          label: geo.city ? `${geo.line1}, ${geo.city}` : geo.line1,
          ...geo,
          latitude,
          longitude,
          isApproximate: false,
        };
        setDetected(next);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        return next;
      }

      // Browser GPS/Wi-Fi timed out or was unavailable; fall back to IP-based location
      const ipLoc = await fetchIpLocation();
      if (ipLoc) {
        setDetected(ipLoc);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(ipLoc));
        return ipLoc;
      }

      setLocationError('Unable to determine your location. Please enter your address manually.');
      return null;
    } finally {
      setDetecting(false);
    }
  };

  const searchAddress = async (query: string): Promise<DetectedLocation[]> => {
    const trimmed = query.trim();
    if (trimmed.length < 3) return [];
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(trimmed)}`
      );
      if (!resp.ok) return [];
      const items = (await resp.json()) as Array<{
        display_name?: string;
        lat: string;
        lon: string;
        address?: {
          house_number?: string;
          road?: string;
          neighbourhood?: string;
          suburb?: string;
          city?: string;
          town?: string;
          village?: string;
          city_district?: string;
          county?: string;
          state?: string;
          postcode?: string;
          country_code?: string;
        };
      }>;
      return items.map((item) => {
        const a = item.address || {};
        const street =
          [a.house_number, a.road].filter(Boolean).join(' ') ||
          a.neighbourhood ||
          a.suburb ||
          (item.display_name ? item.display_name.split(',')[0].trim() : '');
        const city = a.city || a.town || a.village || a.city_district || a.county || '';
        const state = a.state || '';
        return {
          label: item.display_name || (city ? `${street}, ${city}` : street),
          line1: street,
          city,
          state,
          postal_code: a.postcode || '',
          country: (a.country_code || 'US').toUpperCase(),
          latitude: parseFloat(item.lat),
          longitude: parseFloat(item.lon),
          isApproximate: false,
        };
      });
    } catch {
      return [];
    }
  };

  const setManualLocation = (loc: DetectedLocation) => {
    setDetected(loc);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
  };

  const locationLabel = detecting
    ? 'Detecting location...'
    : detected?.label || defaultAddrLabel || 'Enable Location';

  return (
    <LocationContext.Provider
      value={{
        locationLabel,
        detected,
        detecting,
        locationError,
        enableLocationAccess,
        searchAddress,
        setManualLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export function useLocationContext() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocationContext must be used inside LocationProvider');
  return ctx;
}
