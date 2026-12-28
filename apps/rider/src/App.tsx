import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PushNotificationBridge } from './components/PushNotificationBridge';
import {
  RiderDashboardPage,
  RiderEarningsPage,
  RiderHistoryPage,
  RiderLoginPage,
  RiderProfilePage,
} from './pages/RiderPages';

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
      <Routes>
        <Route path="/login" element={<RiderLoginPage />} />
        <Route path="/" element={<ProtectedRider><RiderDashboardPage /></ProtectedRider>} />
        <Route path="/active" element={<Navigate to="/" replace />} />
        <Route path="/history" element={<ProtectedRider><RiderHistoryPage /></ProtectedRider>} />
        <Route path="/earnings" element={<ProtectedRider><RiderEarningsPage /></ProtectedRider>} />
        <Route path="/profile" element={<ProtectedRider><RiderProfilePage /></ProtectedRider>} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>
);
