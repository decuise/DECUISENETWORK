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
        <div className="flex flex-col overflow-y-auto flex-1">
          <div className="h-16 px-5 border-b border-brand-light/70 flex items-center justify-between shrink-0">
            <Link to="/" className="flex items-center gap-2">
              <img src="/decuise-logo.png" alt="decuIse" className="w-8 h-8 rounded-full object-cover shrink-0" />
              <span className="font-headline text-headline-sm text-brand-dark font-bold tracking-tight">decuIse</span>
              <span className="px-2 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-[11px] font-semibold">Partner</span>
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
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-label text-label-md transition-all ${
                    active
                      ? 'bg-orange-tint text-brand-orange font-semibold shadow-[inset_3px_0_0_#D95326]'
                      : 'text-muted-text hover:bg-surface-subtle hover:text-brand-dark'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Sidebar Kitchen Tips Card */}
          <div className="mt-auto mx-3 mb-3 rounded-2xl bg-gradient-to-br from-orange-tint to-[#FFF7F0] border border-brand-orange/15 p-4 text-center flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-full bg-brand-white shadow-sm flex items-center justify-center text-brand-orange">
              <span className="material-symbols-outlined text-[22px]">skillet</span>
            </div>
            <p className="font-headline text-[13px] leading-snug font-semibold text-brand-dark">
              Keep your kitchen running smoothly!
            </p>
            <p className="font-body text-[11px] leading-snug text-muted-text">
              Manage orders efficiently and grow your business.
            </p>
            <Link
              to="/hours"
              className="mt-1 inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-[11px] font-semibold transition-colors"
            >
              <span>Manage Hours</span>
              <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </Link>
          </div>
        </div>

        <div className="p-3 border-t border-brand-light/70">
          <button
            type="button"
            onClick={() => void logout().then(() => navigate('/login'))}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-error hover:bg-error/5 font-label text-label-md transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">logout</span>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 relative bg-gradient-to-b from-[#FFF3EC] via-surface-subtle to-surface-subtle">
        <div className="pointer-events-none absolute top-0 right-0 w-[420px] h-[220px] rounded-full bg-brand-orange/10 blur-3xl" />

        <header className="sticky top-0 z-30 h-16 bg-surface/85 backdrop-blur-md border-b border-brand-light/60 px-gutter-md md:px-gutter-lg flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-xl border border-brand-light bg-brand-white text-brand-dark"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
            <div>
              <h1 className="font-display text-[20px] leading-tight font-bold text-brand-dark tracking-tight">{title}</h1>
              {location.pathname === '/' && (
                <p className="hidden sm:block font-body text-[12px] text-muted-text leading-tight">
                  Manage your incoming orders in real-time
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/notifications"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:bg-orange-tint hover:text-brand-orange transition-colors shadow-sm"
              aria-label="Notifications"
            >
              <span className="material-symbols-outlined text-[19px]">notifications</span>
            </Link>
            <div className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-brand-white border border-brand-light shadow-sm">
              <span className="w-7 h-7 rounded-full bg-orange-tint text-brand-orange font-label text-label-sm font-bold inline-flex items-center justify-center">
                {(user?.full_name || 'P').charAt(0).toUpperCase()}
              </span>
              <span className="hidden sm:inline font-label text-label-sm text-brand-dark max-w-[140px] truncate">
                {user?.full_name || 'Partner'}
              </span>
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-1 p-gutter-md md:p-gutter-lg">{children}</main>
      </div>
    </div>
  );
};
