import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminShell } from './components/AdminShell';
import {
  AdminAssignmentsPage,
  AdminAuditLogsPage,
  AdminConfigPage,
  AdminCustomersPage,
  AdminDashboardPage,
  AdminFinancePage,
  AdminLoginPage,
  AdminOrdersAndCustomersPage,
  AdminPricingCommissionPage,
  AdminRefundsPage,
  AdminRestaurantsPage,
  AdminRidersPage,
  AdminRolesPage,
  AdminSupportTicketsPage,
} from './pages/AdminPages';
import { NotificationManagementPage } from './pages/NotificationManagementPage';

const ProtectedAdmin: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-12 text-center text-muted-text">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <AdminShell title={title}>{children}</AdminShell>;
};

export const App: React.FC = () => (
  <BrowserRouter>
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<AdminLoginPage />} />
        <Route path="/" element={<ProtectedAdmin title="Dashboard Overview"><AdminDashboardPage /></ProtectedAdmin>} />
        <Route path="/customers" element={<ProtectedAdmin title="Customer Management"><AdminCustomersPage /></ProtectedAdmin>} />
        <Route path="/restaurants" element={<ProtectedAdmin title="Restaurant Management"><AdminRestaurantsPage /></ProtectedAdmin>} />
        <Route path="/riders" element={<ProtectedAdmin title="Rider Management"><AdminRidersPage /></ProtectedAdmin>} />
        <Route path="/orders" element={<ProtectedAdmin title="Order Management"><AdminOrdersAndCustomersPage /></ProtectedAdmin>} />
        <Route path="/assignments" element={<ProtectedAdmin title="Delivery Assignments"><AdminAssignmentsPage /></ProtectedAdmin>} />
        <Route path="/notifications" element={<ProtectedAdmin title="Notification Management"><NotificationManagementPage /></ProtectedAdmin>} />
        <Route path="/pricing-commission" element={<ProtectedAdmin title="Pricing & Commission Algorithm"><AdminPricingCommissionPage /></ProtectedAdmin>} />
        <Route path="/finance" element={<ProtectedAdmin title="Finance"><AdminFinancePage /></ProtectedAdmin>} />
        <Route path="/config" element={<ProtectedAdmin title="Platform Config"><AdminConfigPage /></ProtectedAdmin>} />
        <Route path="/refunds" element={<ProtectedAdmin title="Refunds & Reports"><AdminRefundsPage /></ProtectedAdmin>} />
        <Route path="/support" element={<ProtectedAdmin title="Support Tickets"><AdminSupportTicketsPage /></ProtectedAdmin>} />
        <Route path="/audit" element={<ProtectedAdmin title="Audit Logs"><AdminAuditLogsPage /></ProtectedAdmin>} />
        <Route path="/roles" element={<ProtectedAdmin title="Roles & Admin Users"><AdminRolesPage /></ProtectedAdmin>} />
        <Route path="/monitoring" element={<Navigate to="/" replace />} />
        <Route path="/restaurant-applications" element={<Navigate to="/restaurants" replace />} />
        <Route path="/rider-applications" element={<Navigate to="/riders" replace />} />
        <Route path="/settlements" element={<Navigate to="/finance" replace />} />
        <Route path="/coupons" element={<Navigate to="/config" replace />} />
        <Route path="/settings" element={<Navigate to="/config" replace />} />
        <Route path="/governance" element={<Navigate to="/support" replace />} />
        <Route path="/profile" element={<Navigate to="/support" replace />} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>
);
