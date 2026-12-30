import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PartnerShell } from './components/PartnerShell';
import { PushNotificationBridge } from './components/PushNotificationBridge';
import { AppUpdateChecker } from './components/AppUpdateChecker';
import { DecuiseSplashScreen } from './components/DecuiseSplashScreen';
import {
  PartnerCommissionPage,
  PartnerDashboardPage,
  PartnerFinancePage,
  PartnerForgotPasswordPage,
  PartnerLoginPage,
  PartnerMenuPage,
  PartnerNotificationsPage,
  PartnerOperatingHoursPage,
  PartnerOrdersPage,
  PartnerRegisterPage,
  PartnerSettingsPage,
  PartnerSupportPage,
} from './pages/PartnerPages';
import { PartnerLiveOrdersPage } from './pages/LiveOrdersPage';
import { PartnerActiveRidersPage } from './pages/ActiveRidersPage';
import { PartnerOfferZonePage } from './pages/OfferZonePage';
import { PartnerAgreementPage } from './pages/PartnerAgreementPage';

const ProtectedPartner: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-12 text-center text-muted-text">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <PartnerShell title={title}>{children}</PartnerShell>;
};

export const App: React.FC = () => (
  <BrowserRouter>
    <AuthProvider>
      <PushNotificationBridge />
      <AppUpdateChecker />
      <DecuiseSplashScreen />
      <Routes>
        <Route path="/login" element={<PartnerLoginPage />} />
        <Route path="/register" element={<PartnerRegisterPage />} />
        <Route path="/agreement" element={<PartnerAgreementPage />} />
        <Route path="/forgot-password" element={<PartnerForgotPasswordPage />} />
        <Route path="/" element={<ProtectedPartner title="Overview"><PartnerDashboardPage /></ProtectedPartner>} />
        <Route path="/live-orders" element={<ProtectedPartner title="Live Orders"><PartnerLiveOrdersPage /></ProtectedPartner>} />
        <Route path="/orders" element={<ProtectedPartner title="Order Management"><PartnerOrdersPage /></ProtectedPartner>} />
        <Route path="/active-riders" element={<ProtectedPartner title="Active Riders"><PartnerActiveRidersPage /></ProtectedPartner>} />
        <Route path="/offer-zone" element={<ProtectedPartner title="Offer Zone"><PartnerOfferZonePage /></ProtectedPartner>} />
        <Route path="/menu" element={<ProtectedPartner title="Menu & Categories"><PartnerMenuPage /></ProtectedPartner>} />
        <Route path="/categories" element={<Navigate to="/menu" replace />} />
        <Route path="/profile" element={<ProtectedPartner title="Profile & Settings"><PartnerSettingsPage /></ProtectedPartner>} />
        <Route path="/hours" element={<ProtectedPartner title="Operating Hours"><PartnerOperatingHoursPage /></ProtectedPartner>} />
        <Route path="/analytics" element={<Navigate to="/finance" replace />} />
        <Route path="/finance" element={<ProtectedPartner title="Sales & Settlements"><PartnerFinancePage /></ProtectedPartner>} />
        <Route path="/commission" element={<ProtectedPartner title="Commission & Payouts"><PartnerCommissionPage /></ProtectedPartner>} />
        <Route path="/notifications" element={<ProtectedPartner title="Notifications"><PartnerNotificationsPage /></ProtectedPartner>} />
        <Route path="/support" element={<ProtectedPartner title="Partner Support"><PartnerSupportPage /></ProtectedPartner>} />
        <Route path="/settings" element={<Navigate to="/profile" replace />} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>
);
