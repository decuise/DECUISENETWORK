import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@decuise/shared-types';
import { apiClient, firebaseService, getRiderToken, setRiderToken } from '../lib/env';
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

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (fullName: string, phone: string, riderCode: string) => Promise<void>;
  registerSelf: (fullName: string, phone: string, riderCode: string, vehicleType: string) => Promise<string>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => (getRiderToken() ? readStoredUser() : null));
  const [loading, setLoading] = useState(() => Boolean(getRiderToken() && !readStoredUser()));

  const loadRider = async () => {
    const token = getRiderToken();
    if (!token) {
      storeUser(null);
      setUser(null);
      return;
    }
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      if (res.data?.role === 'RIDER') {
        setUser(res.data);
        storeUser(res.data);
      } else {
        setRiderToken(null);
        storeUser(null);
        setUser(null);
      }
    } catch (err) {
      // Only clear stored session on real 401/403 auth errors, not temporary network blips
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('401') || msg.includes('403') || msg.includes('unauthorized') || msg.includes('invalid') || msg.includes('expired')) {
        setRiderToken(null);
        storeUser(null);
        setUser(null);
      }
    }
  };

  useEffect(() => {
    void loadRider().finally(() => setLoading(false));
  }, []);

  const login = async (fullName: string, phone: string, riderCode: string) => {
    const res = await apiClient.post<{
      token: string;
      user_id: string;
      email: string;
      phone: string;
      full_name: string;
      role: User['role'];
      rider_id: string;
      status: User['status'];
    }>('/api/v1/auth/rider-login-code', {
      full_name: fullName.trim(),
      phone: phone.trim(),
      rider_code: riderCode.trim(),
    });
    if (res.data) {
      setRiderToken(res.data.token);
      const nextUser: User = {
        id: res.data.user_id,
        firebase_uid: '',
        email: res.data.email,
        phone: res.data.phone,
        full_name: res.data.full_name,
        role: res.data.role,
        status: res.data.status,
        email_verified: true,
        rider_id: res.data.rider_id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      storeUser(nextUser);
      setUser(nextUser);
    }
  };

  const registerSelf = async (fullName: string, phone: string, riderCode: string, vehicleType: string) => {
    const res = await apiClient.post<{ message?: string }>('/api/v1/auth/rider-register', {
      full_name: fullName.trim(),
      phone: phone.trim(),
      rider_code: riderCode.trim(),
      vehicle_type: vehicleType,
    });
    return res.data?.message || 'Application submitted. Awaiting admin approval.';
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
