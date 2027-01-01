import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@decuise/shared-types';
import { apiClient, firebaseService, setRiderToken } from '../lib/env';
import { unregisterRiderPushToken } from '../lib/pushNotifications';

const RIDER_USER_KEY = 'decuise_rider_user';

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(RIDER_USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function storeUser(u: User | null): void {
  try {
    if (u) {
      localStorage.setItem(RIDER_USER_KEY, JSON.stringify(u));
    } else {
      localStorage.removeItem(RIDER_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface RiderRegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  riderCode: string;
  vehicleType: string;
  makeModel?: string;
  plateNumber?: string;
  rcNumber?: string;
  rcImageUrl?: string;
  dlNumber?: string;
  dlImageUrl?: string;
  panNumber?: string;
  panImageUrl?: string;
  aadhaarNumber?: string;
  aadhaarImageUrl?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (emailOrPhone: string, password: string) => Promise<void>;
  registerSelf: (payload: RiderRegisterPayload) => Promise<string>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => readStoredUser());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setRiderToken(null);
    if (!firebaseService.isConfigured) {
      storeUser(null);
      setUser(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const unsubscribe = firebaseService.onAuthChange(async (fbUser) => {
      if (!fbUser) {
        if (!cancelled) {
          storeUser(null);
          setUser(null);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await apiClient.get<User>('/api/v1/auth/me');
        if (!cancelled) {
          if (res.data?.role === 'RIDER') {
            setUser(res.data);
            storeUser(res.data);
          } else {
            await firebaseService.logout().catch(() => {});
            storeUser(null);
            setUser(null);
          }
        }
      } catch (err) {
        // Only clear stored session on real 401/403 auth errors, not temporary network blips
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (
          !cancelled &&
          (msg.includes('401') ||
            msg.includes('403') ||
            msg.includes('unauthorized') ||
            msg.includes('invalid') ||
            msg.includes('expired'))
        ) {
          storeUser(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const login = async (emailOrPhone: string, password: string) => {
    const trimmed = emailOrPhone.trim().toLowerCase();
    if (!trimmed.includes('@')) {
      throw new Error('Please sign in with your registered email address and password.');
    }
    setRiderToken(null);
    await firebaseService.login(trimmed, password.trim());
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      if (!res.data || res.data.role !== 'RIDER') {
        await firebaseService.logout().catch(() => {});
        const portalName =
          res.data?.role === 'CUSTOMER'
            ? 'Customer'
            : res.data?.role === 'RESTAURANT_OWNER' || res.data?.role === 'RESTAURANT_STAFF'
              ? 'Restaurant Partner'
              : res.data?.role
                ? 'Admin'
                : 'another DECuise';
        throw new Error(
          `This email is already registered as a ${portalName} account. Each email can only be used on one DECuise portal.`
        );
      }
      storeUser(res.data);
      setUser(res.data);
    } catch (err) {
      await firebaseService.logout().catch(() => {});
      throw err;
    }
  };

  const registerSelf = async (payload: RiderRegisterPayload) => {
    setRiderToken(null);
    const normalizedEmail = payload.email.trim().toLowerCase();
    try {
      await firebaseService.register(normalizedEmail, payload.riderCode.trim());
    } catch (fbErr) {
      const msg = fbErr instanceof Error ? fbErr.message : '';
      if (msg.toLowerCase().includes('email-already-in-use') || msg.toLowerCase().includes('already in use')) {
        throw new Error(
          'This email is already registered with another DECuise account. Each email can only be used on one portal.'
        );
      }
      throw fbErr;
    }
    try {
      const res = await apiClient.post<{ message?: string }>('/api/v1/auth/rider-register', {
        full_name: payload.fullName.trim(),
        email: normalizedEmail,
        phone: payload.phone.trim(),
        vehicle_type: payload.vehicleType,
        make_model: payload.makeModel?.trim() || '',
        plate_number: payload.plateNumber?.trim().toUpperCase() || '',
        rc_number: payload.rcNumber?.trim().toUpperCase() || '',
        rc_image_url: payload.rcImageUrl || '',
        dl_number: payload.dlNumber?.trim().toUpperCase() || '',
        dl_image_url: payload.dlImageUrl || '',
        pan_number: payload.panNumber?.trim().toUpperCase() || '',
        pan_image_url: payload.panImageUrl || '',
        aadhaar_number: payload.aadhaarNumber?.trim() || '',
        aadhaar_image_url: payload.aadhaarImageUrl || '',
      });
      await firebaseService.logout().catch(() => {});
      return res.data?.message || 'Application submitted. Awaiting admin approval.';
    } catch (err) {
      await firebaseService.logout().catch(() => {});
      throw err;
    }
  };

  const logout = async () => {
    await unregisterRiderPushToken();
    setRiderToken(null);
    storeUser(null);
    await apiClient.post('/api/v1/auth/logout-session', {}).catch(() => {});
    if (firebaseService.isConfigured) await firebaseService.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, registerSelf, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
