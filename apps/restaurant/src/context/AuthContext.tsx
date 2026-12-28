import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@decuise/shared-types';
import { apiClient, firebaseService, setPartnerToken } from '../lib/env';
import { unregisterPartnerPushToken } from '../lib/pushNotifications';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPartner = async () => {
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      const u = res.data;
      if (u && (u.role === 'RESTAURANT_OWNER' || u.role === 'RESTAURANT_STAFF')) {
        setUser(u);
      } else {
        setPartnerToken(null);
        setUser(null);
      }
    } catch {
      setPartnerToken(null);
      setUser(null);
    }
  };

  useEffect(() => {
    void loadPartner().finally(() => setLoading(false));
  }, []);

  const login = async (email: string, loginCode: string) => {
    const res = await apiClient.post<{
      token: string;
      user_id: string;
      email: string;
      full_name: string;
      role: User['role'];
      restaurant_id: string;
      status: User['status'];
    }>('/api/v1/auth/partner-login-code', {
      email: email.trim().toLowerCase(),
      login_code: loginCode.trim(),
    });
    if (res.data) {
      setPartnerToken(res.data.token);
      setUser({
        id: res.data.user_id,
        firebase_uid: '',
        email: res.data.email,
        full_name: res.data.full_name,
        role: res.data.role,
        status: res.data.status,
        email_verified: true,
        restaurant_id: res.data.restaurant_id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  };

  const logout = async () => {
    await unregisterPartnerPushToken();
    setPartnerToken(null);
    await apiClient.post('/api/v1/auth/logout-session', {}).catch(() => {});
    if (firebaseService.isConfigured) await firebaseService.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
