import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { User } from '@decuise/shared-types';
import { DecuiseApiError } from '@decuise/api-client';
import { apiClient, firebaseService } from '../lib/env';
import { unregisterCustomerPushToken } from '../lib/pushNotifications';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<boolean>;
  loginWithApple: () => Promise<boolean>;
  register: (fullName: string, email: string, phone: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const pendingProfileRef = useRef<{ full_name: string; phone?: string } | null>(null);

  const syncUserWithBackend = async (fallbackName?: string, fallbackEmail?: string, fallbackPhone?: string) => {
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      setUser(res.data ?? null);
    } catch (err) {
      if (err instanceof DecuiseApiError && err.code === 'USER_NOT_REGISTERED' && fallbackEmail) {
        await apiClient.post('/api/v1/auth/register-customer', {
          full_name: fallbackName || fallbackEmail.split('@')[0],
          email: fallbackEmail,
          phone: fallbackPhone || '',
        });
        const res = await apiClient.get<User>('/api/v1/auth/me');
        setUser(res.data ?? null);
      } else {
        setUser(null);
      }
    }
  };

  const refreshUser = async () => {
    const fbUser = firebaseService.getAuthInstance()?.currentUser;
    await syncUserWithBackend(
      fbUser?.displayName || undefined,
      fbUser?.email || undefined
    );
  };

  useEffect(() => {
    if (firebaseService.isConfigured) {
      // Complete any pending native redirect sign-in (Google / Apple on Android APK)
      void firebaseService.getRedirectLoginResult().then(async (cred) => {
        if (cred?.user) {
          await syncUserWithBackend(
            cred.user.displayName || undefined,
            cred.user.email || undefined
          );
        }
      });
      return firebaseService.onAuthChange(async (fbUser) => {
        if (fbUser) {
          const pending = pendingProfileRef.current;
          await syncUserWithBackend(
            pending?.full_name || fbUser.displayName || undefined,
            fbUser.email || undefined,
            pending?.phone
          );
          pendingProfileRef.current = null;
        } else {
          setUser(null);
        }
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
    const cred = await firebaseService.login(email, password);
    await syncUserWithBackend(
      cred.user.displayName || undefined,
      cred.user.email || email
    );
  };

  const loginWithGoogle = async (): Promise<boolean> => {
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase Auth is not configured.');
    }
    const cred = await firebaseService.loginWithGoogle();
    if (!cred) return false; // Redirect flow started on native Android
    await syncUserWithBackend(
      cred.user.displayName || undefined,
      cred.user.email || undefined
    );
    return true;
  };

  const loginWithApple = async (): Promise<boolean> => {
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase Auth is not configured.');
    }
    const cred = await firebaseService.loginWithApple();
    if (!cred) return false; // Redirect flow started on native Android
    await syncUserWithBackend(
      cred.user.displayName || undefined,
      cred.user.email || undefined
    );
    return true;
  };

  const register = async (fullName: string, email: string, phone: string, password: string) => {
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase Auth is not configured.');
    }
    pendingProfileRef.current = { full_name: fullName, phone };
    await firebaseService.register(email, password);
    await apiClient.post('/api/v1/auth/register-customer', { full_name: fullName, email, phone });
    await refreshUser();
  };

  const logout = async () => {
    await unregisterCustomerPushToken();
    if (firebaseService.isConfigured) {
      await firebaseService.logout();
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, loginWithApple, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
