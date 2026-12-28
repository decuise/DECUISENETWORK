import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  IncomingPushPayload,
  initializeCustomerPush,
  setPushHandlers,
} from '../lib/pushNotifications';

export const PushNotificationBridge: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [banner, setBanner] = useState<IncomingPushPayload | null>(null);

  useEffect(() => {
    setPushHandlers({
      onForegroundNotification: (n) => {
        setBanner(n);
      },
      onNavigate: (route) => {
        setBanner(null);
        navigate(route);
      },
    });
  }, [navigate]);

  useEffect(() => {
    if (!user?.id) return;
    void initializeCustomerPush();
  }, [user?.id]);

  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 5500);
    return () => window.clearTimeout(t);
  }, [banner]);

  if (!banner) return null;

  return (
    <div className="fixed top-3 left-3 right-3 z-[120] flex justify-center pointer-events-none">
      <div
        role="alert"
        className="pointer-events-auto w-full max-w-md rounded-2xl bg-brand-dark text-white shadow-2xl border border-white/10 p-3.5 flex items-start gap-3"
      >
        <span className="w-9 h-9 rounded-full bg-brand-orange text-white inline-flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[20px]">notifications_active</span>
        </span>
        <button
          type="button"
          onClick={() => {
            const target = banner.route;
            setBanner(null);
            navigate(target);
          }}
          className="flex-1 min-w-0 text-left"
        >
          <div className="font-label text-[13px] font-bold truncate">{banner.title}</div>
          {banner.body && (
            <div className="font-body text-[12px] text-white/80 line-clamp-2 mt-0.5">{banner.body}</div>
          )}
        </button>
        <button
          type="button"
          onClick={() => setBanner(null)}
          aria-label="Dismiss notification"
          className="text-white/60 hover:text-white p-1 shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
    </div>
  );
};
