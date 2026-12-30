import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { CartProvider } from './context/CartContext';
import { CustomerShell } from './components/CustomerShell';
import { PushNotificationBridge } from './components/PushNotificationBridge';
import { AppUpdateChecker } from './components/AppUpdateChecker';
import { DecuiseWritingAnimation } from './components/DecuiseWritingAnimation';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from './pages/AuthPages';
import {
  OnboardingConfirmAddressPage,
  OnboardingLocationPage,
  OnboardingManualAddressPage,
  OnboardingNamePage,
  OnboardingSetPasswordPage,
  OnboardingWelcomePage,
} from './pages/OnboardingPages';
import { HomeDiscoveryPage, RestaurantMenuPage } from './pages/DiscoveryPages';
import { SearchPage } from './pages/SearchPage';
import { CartAndCheckoutPage } from './pages/CartCheckoutPages';
import { OrderHistoryPage, OrderTrackingPage } from './pages/OrderPages';
import { PaymentStatusPage } from './pages/PaymentStatusPage';
import { AddressesPage, DeleteAccountPage, EditProfilePrivacyPage, FavouritesPage, NotificationsPage, PaymentsHistoryPage, ProfilePage, SupportPage } from './pages/AccountPages';
import { ComingSoonPage } from './pages/ComingSoonPage';

const DEV_UNLOCK_KEY = 'decuise_dev_unlocked';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-12 text-center text-muted-text">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  const [showNativeIntro, setShowNativeIntro] = useState(() => Capacitor.isNativePlatform());
  const [introFadingOut, setIntroFadingOut] = useState(false);
  const [devUnlocked, setDevUnlocked] = useState(() => {
    if (Capacitor.isNativePlatform()) return true;
    try {
      return localStorage.getItem(DEV_UNLOCK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.shiftKey && (e.key === 'B' || e.key === 'b' || e.code === 'KeyB')) {
        e.preventDefault();
        setDevUnlocked((prev) => {
          const next = !prev;
          try {
            if (next) {
              localStorage.setItem(DEV_UNLOCK_KEY, 'true');
            } else {
              localStorage.removeItem(DEV_UNLOCK_KEY);
            }
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!showNativeIntro) return;
    const fadeTimer = setTimeout(() => setIntroFadingOut(true), 2550);
    const hideTimer = setTimeout(() => setShowNativeIntro(false), 3000);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [showNativeIntro]);

  if (typeof window !== 'undefined' && window.location.pathname === '/privacy') {
    window.location.replace('/privacy.html');
    return null;
  }

  if (!devUnlocked) {
    return (
      <>
        {showNativeIntro && (
          <div
            className="fixed inset-0 z-[9999] bg-white flex items-center justify-center"
            role="status"
            aria-label="Loading decuise"
          >
            <DecuiseWritingAnimation fadingOut={introFadingOut} />
          </div>
        )}
        <ComingSoonPage />
      </>
    );
  }

  return (
    <BrowserRouter>
      {showNativeIntro && (
        <div
          className="fixed inset-0 z-[9999] bg-white flex items-center justify-center"
          role="status"
          aria-label="Loading decuise"
        >
          <DecuiseWritingAnimation fadingOut={introFadingOut} />
        </div>
      )}
      <AuthProvider>
        <PushNotificationBridge />
        <AppUpdateChecker />
        <LocationProvider>
          <CartProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/onboarding/set-password" element={<OnboardingSetPasswordPage />} />
            <Route path="/onboarding/name" element={<OnboardingNamePage />} />
            <Route path="/onboarding/location" element={<OnboardingLocationPage />} />
            <Route path="/onboarding/confirm-address" element={<OnboardingConfirmAddressPage />} />
            <Route path="/onboarding/manual-address" element={<OnboardingManualAddressPage />} />
            <Route path="/onboarding/welcome" element={<OnboardingWelcomePage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/" element={<CustomerShell><HomeDiscoveryPage /></CustomerShell>} />
            <Route path="/search" element={<CustomerShell hideMobileHeader><SearchPage /></CustomerShell>} />
            <Route path="/discover" element={<Navigate to="/" replace />} />
            <Route path="/restaurants/:id" element={<CustomerShell><RestaurantMenuPage /></CustomerShell>} />
            <Route path="/cart" element={<CustomerShell><CartAndCheckoutPage /></CustomerShell>} />
            <Route path="/favourites" element={<ProtectedRoute><CustomerShell><FavouritesPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/orders" element={<ProtectedRoute><CustomerShell><OrderHistoryPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/orders/:id/track" element={<ProtectedRoute><CustomerShell><OrderTrackingPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/orders/:id/payment" element={<ProtectedRoute><PaymentStatusPage /></ProtectedRoute>} />
            <Route path="/addresses" element={<ProtectedRoute><CustomerShell><AddressesPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/payments" element={<ProtectedRoute><CustomerShell><PaymentsHistoryPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><CustomerShell><NotificationsPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/support" element={<ProtectedRoute><CustomerShell><SupportPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><CustomerShell><ProfilePage /></CustomerShell></ProtectedRoute>} />
            <Route path="/profile/edit" element={<ProtectedRoute><CustomerShell><EditProfilePrivacyPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/delete-account" element={<ProtectedRoute><CustomerShell><DeleteAccountPage /></CustomerShell></ProtectedRoute>} />
          </Routes>
          </CartProvider>
        </LocationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};
