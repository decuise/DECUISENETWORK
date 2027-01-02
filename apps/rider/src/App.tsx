import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PushNotificationBridge } from './components/PushNotificationBridge';
import { AppUpdateChecker } from './components/AppUpdateChecker';
import { DecuiseSplashScreen } from './components/DecuiseSplashScreen';
import {
  RiderDashboardPage,
  RiderEarningsPage,
  RiderEditProfilePage,
  RiderHistoryPage,
  RiderLoginPage,
  RiderNotificationsPage,
  RiderPayoutAccountPage,
  RiderProfilePage,
  RiderSupportPage,
  RiderVehiclePage,
} from './pages/RiderPages';
import { RiderMapPage } from './pages/RiderMapPage';

const ProtectedRider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-12 text-center text-muted-text">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => (
  <BrowserRouter>
    <AuthProvider>
      <PushNotificationBridge />
      <AppUpdateChecker />
      <DecuiseSplashScreen />
      <Routes>
        <Route path="/login" element={<RiderLoginPage />} />
        <Route path="/" element={<ProtectedRider><RiderDashboardPage /></ProtectedRider>} />
        <Route path="/map" element={<ProtectedRider><RiderMapPage /></ProtectedRider>} />
        <Route path="/active" element={<Navigate to="/" replace />} />
        <Route path="/history" element={<ProtectedRider><RiderHistoryPage /></ProtectedRider>} />
        <Route path="/earnings" element={<ProtectedRider><RiderEarningsPage /></ProtectedRider>} />
        <Route path="/profile" element={<ProtectedRider><RiderProfilePage /></ProtectedRider>} />
        <Route path="/profile/edit" element={<ProtectedRider><RiderEditProfilePage /></ProtectedRider>} />
        <Route path="/profile/vehicle" element={<ProtectedRider><RiderVehiclePage /></ProtectedRider>} />
        <Route path="/profile/payout" element={<ProtectedRider><RiderPayoutAccountPage /></ProtectedRider>} />
        <Route path="/profile/notifications" element={<ProtectedRider><RiderNotificationsPage /></ProtectedRider>} />
        <Route path="/profile/support" element={<ProtectedRider><RiderSupportPage /></ProtectedRider>} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>
);
