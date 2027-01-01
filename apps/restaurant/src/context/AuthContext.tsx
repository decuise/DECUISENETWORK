import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from '@decuise/shared-types';
import { apiClient, firebaseService, setPartnerToken } from '../lib/env';
import { unregisterPartnerPushToken } from '../lib/pushNotifications';

const PARTNER_USER_KEY = 'decuise_partner_user';

function readStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(PARTNER_USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function storeUser(u: User | null): void {
  try {
    if (u) {
      localStorage.setItem(PARTNER_USER_KEY, JSON.stringify(u));
    } else {
      localStorage.removeItem(PARTNER_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => readStoredUser());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setPartnerToken(null);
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
        const u = res.data;
        if (!cancelled) {
          if (u && (u.role === 'RESTAURANT_OWNER' || u.role === 'RESTAURANT_STAFF')) {
            storeUser(u);
            setUser(u);
          } else {
            await firebaseService.logout().catch(() => {});
            storeUser(null);
            setUser(null);
          }
        }
      } catch (err) {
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

  const login = async (email: string, password: string) => {
    setPartnerToken(null);
    await firebaseService.login(email.trim().toLowerCase(), password.trim());
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      const u = res.data;
      if (!u || (u.role !== 'RESTAURANT_OWNER' && u.role !== 'RESTAURANT_STAFF')) {
        await firebaseService.logout().catch(() => {});
        storeUser(null);
        const portalName =
          u?.role === 'CUSTOMER'
            ? 'Customer'
            : u?.role === 'RIDER'
              ? 'Rider'
              : u?.role
                ? 'Admin'
                : 'another DECuise';
        throw new Error(
          `This email is already registered as a ${portalName} account. Each email can only be used on one DECuise portal.`
        );
      }
      storeUser(u);
      setUser(u);
    } catch (err) {
      await firebaseService.logout().catch(() => {});
      storeUser(null);
      throw err;
    }
  };

  const logout = async () => {
    await unregisterPartnerPushToken();
    setPartnerToken(null);
    storeUser(null);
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
