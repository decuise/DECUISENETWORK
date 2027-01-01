import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@decuise/shared-types';
import { apiClient, firebaseService } from '../lib/env';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ADMIN_ROLES = new Set([
  'SUPER_ADMIN',
  'OPERATIONS_ADMIN',
  'RESTAURANT_MANAGER',
  'RIDER_MANAGER',
  'FINANCE_ADMIN',
  'SUPPORT_ADMIN',
]);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAdmin = async (throwOnError = false) => {
    const fbUser = firebaseService.getAuthInstance()?.currentUser;
    if (!fbUser) {
      setUser(null);
      if (throwOnError) throw new Error('Firebase sign-in did not return an active user.');
      return;
    }
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      if (res.data && ADMIN_ROLES.has(res.data.role)) {
        setUser(res.data);
      } else {
        await firebaseService.logout().catch(() => {});
        setUser(null);
        if (throwOnError) throw new Error(`Account role "${res.data?.role || 'UNKNOWN'}" is not authorized for Admin.`);
      }
    } catch (err) {
      setUser(null);
      if (throwOnError) throw err;
    }
  };

  useEffect(() => {
    if (firebaseService.isConfigured) {
      return firebaseService.onAuthChange(async (fb) => {
        if (fb) await loadAdmin();
        else setUser(null);
        setLoading(false);
      });
    } else {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase Auth is not configured.');
    }
    await firebaseService.login(email, password);
    await loadAdmin(true);
  };

  const logout = async () => {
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
