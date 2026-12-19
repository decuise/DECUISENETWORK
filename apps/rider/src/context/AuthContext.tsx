import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@decuise/shared-types';
import { apiClient, firebaseService, setRiderToken } from '../lib/env';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (fullName: string, phone: string, riderCode: string) => Promise<void>;
  registerSelf: (fullName: string, phone: string, riderCode: string, vehicleType: string) => Promise<string>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const loadRider = async () => {
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      if (res.data?.role === 'RIDER') {
        setUser(res.data);
      } else {
        setRiderToken(null);
        setUser(null);
      }
    } catch {
      setRiderToken(null);
      setUser(null);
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
      setUser({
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
      });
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
    setRiderToken(null);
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
