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

function portalLabelForRole(role?: string | null): string {
  switch ((role || '').toUpperCase()) {
    case 'CUSTOMER':
      return 'Customer';
    case 'RESTAURANT_OWNER':
    case 'RESTAURANT_STAFF':
      return 'Restaurant Partner';
    case 'RIDER':
      return 'Rider';
    case 'SUPER_ADMIN':
    case 'OPERATIONS_ADMIN':
    case 'RESTAURANT_MANAGER':
    case 'RIDER_MANAGER':
    case 'FINANCE_ADMIN':
    case 'SUPPORT_ADMIN':
      return 'Admin';
    default:
      return 'another DECuise';
  }
}

export class AccountAlreadyExistsError extends Error {
  public readonly existingPortal?: string;
  public readonly email?: string;

  constructor(message: string, existingPortal?: string, email?: string) {
    super(message);
    this.name = 'AccountAlreadyExistsError';
    this.existingPortal = existingPortal;
    this.email = email;
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const pendingProfileRef = useRef<{ full_name: string; phone?: string } | null>(null);
  const authFlowInProgressRef = useRef(false);

  const syncUserWithBackend = async (
    fallbackName?: string,
    fallbackEmail?: string,
    fallbackPhone?: string,
    throwOnRoleMismatch = false,
    allowAutoRegister = false
  ) => {
    try {
      const res = await apiClient.get<User>('/api/v1/auth/me');
      const u = res.data ?? null;
      if (u && u.role !== 'CUSTOMER') {
        const portal = portalLabelForRole(u.role);
        await firebaseService.logout().catch(() => {});
        setUser(null);
        if (throwOnRoleMismatch) {
          throw new AccountAlreadyExistsError(
            `This email is already registered as a ${portal} account. Each email can only be used on one DECuise portal.`,
            portal,
            u.email || fallbackEmail
          );
        }
        return;
      }
      setUser(u);
    } catch (err) {
      if (err instanceof AccountAlreadyExistsError) {
        throw err;
      }
      if (err instanceof DecuiseApiError && err.code === 'USER_NOT_REGISTERED') {
        if (!allowAutoRegister || !fallbackEmail) {
          // User was deleted from D1/Firebase or hasn't finished signup: sign out cleanly instead of re-creating them
          await firebaseService.logout().catch(() => {});
          setUser(null);
          if (throwOnRoleMismatch) {
            throw new Error('No Customer account found for this email. Please create a new account.');
          }
          return;
        }
        try {
          await apiClient.post('/api/v1/auth/register-customer', {
            full_name: fallbackName || fallbackEmail.split('@')[0],
            email: fallbackEmail,
            phone: fallbackPhone || '',
          });
          const res = await apiClient.get<User>('/api/v1/auth/me');
          const u = res.data ?? null;
          if (u && u.role !== 'CUSTOMER') {
            const portal = portalLabelForRole(u.role);
            await firebaseService.logout().catch(() => {});
            setUser(null);
            if (throwOnRoleMismatch) {
              throw new AccountAlreadyExistsError(
                `This email is already registered as a ${portal} account. Each email can only be used on one DECuise portal.`,
                portal,
                fallbackEmail
              );
            }
            return;
          }
          setUser(u);
        } catch (regErr) {
          await firebaseService.logout().catch(() => {});
          setUser(null);
          if (throwOnRoleMismatch) {
            if (regErr instanceof DecuiseApiError && regErr.code === 'EMAIL_EXISTS') {
              throw new AccountAlreadyExistsError(regErr.message, undefined, fallbackEmail);
            }
            throw regErr;
          }
        }
      } else {
        setUser(null);
        if (throwOnRoleMismatch) {
          throw err;
        }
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
        if (authFlowInProgressRef.current) {
          setLoading(false);
          return;
        }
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
    const normalized = email.trim().toLowerCase();
    authFlowInProgressRef.current = true;
    try {
      const cred = await firebaseService.login(normalized, password);
      await syncUserWithBackend(
        cred.user.displayName || undefined,
        cred.user.email || normalized,
        undefined,
        true
      );
    } finally {
      authFlowInProgressRef.current = false;
    }
  };

  const loginWithGoogle = async (): Promise<boolean> => {
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase Auth is not configured.');
    }
    authFlowInProgressRef.current = true;
    try {
      const cred = await firebaseService.loginWithGoogle();
      if (!cred) return false; // Redirect flow started on native Android
      await syncUserWithBackend(
        cred.user.displayName || undefined,
        cred.user.email || undefined,
        undefined,
        true,
        true
      );
      return true;
    } finally {
      authFlowInProgressRef.current = false;
    }
  };

  const loginWithApple = async (): Promise<boolean> => {
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase Auth is not configured.');
    }
    authFlowInProgressRef.current = true;
    try {
      const cred = await firebaseService.loginWithApple();
      if (!cred) return false; // Redirect flow started on native Android
      await syncUserWithBackend(
        cred.user.displayName || undefined,
        cred.user.email || undefined,
        undefined,
        true,
        true
      );
      return true;
    } finally {
      authFlowInProgressRef.current = false;
    }
  };

  const register = async (fullName: string, email: string, phone: string, password: string) => {
    if (!firebaseService.isConfigured) {
      throw new Error('Firebase Auth is not configured.');
    }
    const normalized = email.trim().toLowerCase();

    // Check D1 first so an existing account on any portal is rejected cleanly before creating in Firebase
    try {
      const check = await apiClient.post<{
        exists: boolean;
        role_match?: boolean;
        existing_portal?: string;
      }>('/api/v1/auth/check-email', { email: normalized, expected_role: 'CUSTOMER' });
      if (check.data?.exists) {
        const portal = check.data.existing_portal;
        throw new AccountAlreadyExistsError(
          portal && check.data.role_match === false
            ? `This email is already registered as a ${portal} account. Each email can only be used on one DECuise portal.`
            : 'An account with this email already exists. Please sign in or use a different email address.',
          portal,
          normalized
        );
      }
    } catch (err) {
      if (err instanceof AccountAlreadyExistsError) throw err;
    }

    pendingProfileRef.current = { full_name: fullName, phone };
    authFlowInProgressRef.current = true;
    try {
      try {
        await firebaseService.register(normalized, password);
      } catch (fbErr) {
        pendingProfileRef.current = null;
        const msg = fbErr instanceof Error ? fbErr.message : '';
        if (msg.toLowerCase().includes('email-already-in-use') || msg.toLowerCase().includes('already in use')) {
          throw new AccountAlreadyExistsError(
            'This email is already registered with another DECuise account. Please sign in or use a different email.',
            undefined,
            normalized
          );
        }
        throw fbErr;
      }

      try {
        await apiClient.post('/api/v1/auth/register-customer', { full_name: fullName, email: normalized, phone });
        await syncUserWithBackend(fullName, normalized, phone, true);
      } catch (regErr) {
        pendingProfileRef.current = null;
        await firebaseService.logout().catch(() => {});
        setUser(null);
        if (regErr instanceof DecuiseApiError && regErr.code === 'EMAIL_EXISTS') {
          throw new AccountAlreadyExistsError(regErr.message, undefined, normalized);
        }
        throw regErr;
      }
    } finally {
      authFlowInProgressRef.current = false;
    }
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
