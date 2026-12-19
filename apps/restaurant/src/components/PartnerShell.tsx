import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../lib/env';

const BASE_NAV_ITEMS = [
  { label: 'Overview', path: '/', icon: 'dashboard' },
  { label: 'Orders', path: '/orders', icon: 'receipt_long' },
  { label: 'Menu & Categories', path: '/menu', icon: 'restaurant_menu' },
  { label: 'Profile & Settings', path: '/profile', icon: 'store' },
  { label: 'Operating Hours', path: '/hours', icon: 'schedule' },
  { label: 'Sales & Settlements', path: '/finance', icon: 'account_balance_wallet' },
  { label: 'Notifications', path: '/notifications', icon: 'notifications' },
  { label: 'Support', path: '/support', icon: 'help' },
];

export const PartnerShell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [commissionEnabled, setCommissionEnabled] = useState(false);

  useEffect(() => {
    let active = true;
    const check = () => {
      apiClient
        .get<{ enabled?: boolean }>('/api/v1/partner/commission-summary')
        .then((r) => {
          if (active) setCommissionEnabled(Boolean(r.data?.enabled));
        })
        .catch(() => {});
    };
    check();
    const timer = setInterval(check, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const NAV_ITEMS = commissionEnabled
    ? [
        ...BASE_NAV_ITEMS.slice(0, 6),
        { label: 'Commission & Payouts', path: '/commission', icon: 'percent' },
        ...BASE_NAV_ITEMS.slice(6),
      ]
    : BASE_NAV_ITEMS;

  return (
    <div className="min-h-screen flex bg-surface text-on-surface font-body antialiased">
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-brand-dark/30 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-surface border-r border-brand-light flex flex-col justify-between transition-transform duration-surface-enter lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col overflow-y-auto">
          <div className="h-16 px-5 border-b border-brand-light flex items-center justify-between shrink-0">
            <Link to="/" className="flex items-center gap-gutter-sm">
              <img src="/decuise-logo.png" alt="decuIse" className="w-8 h-8 rounded-full object-cover shrink-0" />
              <span className="font-headline text-headline-sm text-brand-dark tracking-tight">decuIse</span>
              <span className="px-2 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">Partner</span>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden text-brand-dark p-1"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <nav aria-label="Partner navigation" className="p-3 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2 rounded-DEFAULT font-label text-label-md transition-colors ${
                    active
                      ? 'bg-orange-tint text-on-orange-tint'
                      : 'text-muted-text hover:bg-surface-subtle hover:text-brand-dark'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-brand-light">
          <button
            type="button"
            onClick={() => void logout().then(() => navigate('/login'))}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-DEFAULT text-error hover:bg-orange-tint font-label text-label-md transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">logout</span>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-surface border-b border-brand-light px-gutter-md md:px-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-DEFAULT border border-brand-light text-brand-dark"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
            <h1 className="font-headline text-headline-sm text-brand-dark">{title}</h1>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            <span className="hidden sm:inline font-label text-label-md text-muted-text">{user?.full_name}</span>
            <Link
              to="/notifications"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-brand-light text-brand-dark hover:bg-surface-subtle"
              aria-label="Notifications"
            >
              <span className="material-symbols-outlined text-[20px]">notifications</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-gutter-md md:p-gutter-lg bg-surface-subtle">{children}</main>
      </div>
    </div>
  );
};
