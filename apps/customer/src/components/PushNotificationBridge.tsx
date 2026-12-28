import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { initializeCustomerPush, setPushHandlers } from '../lib/pushNotifications';

/**
 * Registers FCM and routes taps from native Android system notifications.
 * Foreground pushes are posted directly to the Android notification tray via LocalNotifications.
 */
export const PushNotificationBridge: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    setPushHandlers({
      onForegroundNotification: () => {
        // Handled natively via Android system notification shade
      },
      onNavigate: (route) => {
        navigate(route);
      },
    });
  }, [navigate]);

  useEffect(() => {
    if (!user?.id) return;
    void initializeCustomerPush();
  }, [user?.id]);

  return null;
};
