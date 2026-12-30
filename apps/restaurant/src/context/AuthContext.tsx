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
    setPartnerToken(null);
    try {
      const token = firebaseService.isConfigured ? await firebaseService.getIdToken() : null;
      if (!token) {
        setUser(null);
        return;
      }
      const res = await apiClient.get<User>('/api/v1/auth/me');
      const u = res.data;
      if (u && (u.role === 'RESTAURANT_OWNER' || u.role === 'RESTAURANT_STAFF')) {
        setUser(u);
      } else {
        await firebaseService.logout().catch(() => {});
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  };

  useEffect(() => {
    void loadPartner().finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    setPartnerToken(null);
    await firebaseService.login(email.trim().toLowerCase(), password.trim());
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      const u = res.data;
      if (!u || (u.role !== 'RESTAURANT_OWNER' && u.role !== 'RESTAURANT_STAFF')) {
        await firebaseService.logout().catch(() => {});
        throw new Error('This account is not a DECuise Restaurant Partner account.');
      }
      setUser(u);
    } catch (err) {
      await firebaseService.logout().catch(() => {});
      throw err;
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
