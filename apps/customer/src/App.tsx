import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { CartProvider } from './context/CartContext';
import { CustomerShell } from './components/CustomerShell';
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
import { CartAndCheckoutPage } from './pages/CartCheckoutPages';
import { OrderHistoryPage, OrderTrackingPage } from './pages/OrderPages';
import { AddressesPage, FavouritesPage, NotificationsPage, PaymentsHistoryPage, ProfilePage, SupportPage } from './pages/AccountPages';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-12 text-center text-muted-text">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => {
  const [showNativeIntro, setShowNativeIntro] = useState(() => Capacitor.isNativePlatform());

  useEffect(() => {
    if (!showNativeIntro) return;
    const t = setTimeout(() => setShowNativeIntro(false), 2100);
    return () => clearTimeout(t);
  }, [showNativeIntro]);

  return (
    <BrowserRouter>
      {showNativeIntro && (
        <div
          className="fixed inset-0 z-[100] bg-brand-white flex items-center justify-center"
          role="status"
          aria-label="Loading Decuise"
        >
          <DecuiseWritingAnimation showWelcome />
        </div>
      )}
      <AuthProvider>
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
            <Route path="/discover" element={<Navigate to="/" replace />} />
            <Route path="/restaurants/:id" element={<CustomerShell><RestaurantMenuPage /></CustomerShell>} />
            <Route path="/cart" element={<CustomerShell><CartAndCheckoutPage /></CustomerShell>} />
            <Route path="/favourites" element={<ProtectedRoute><CustomerShell><FavouritesPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/orders" element={<ProtectedRoute><CustomerShell><OrderHistoryPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/orders/:id/track" element={<ProtectedRoute><CustomerShell><OrderTrackingPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/addresses" element={<ProtectedRoute><CustomerShell><AddressesPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/payments" element={<ProtectedRoute><CustomerShell><PaymentsHistoryPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><CustomerShell><NotificationsPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/support" element={<ProtectedRoute><CustomerShell><SupportPage /></CustomerShell></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><CustomerShell><ProfilePage /></CustomerShell></ProtectedRoute>} />
          </Routes>
          </CartProvider>
        </LocationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
};
