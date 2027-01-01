import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MenuItem, NotificationItem, Order, PaymentRecord, Restaurant, SupportTicket, UserAddress } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { DetectedLocation, useLocationContext } from '../context/LocationContext';
import { AddressPickerMap } from '../components/OsmMap';

export const ProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoadingOrders(false);
      return;
    }
    apiClient
      .get<Order[]>('/api/v1/orders')
      .then((res) => setOrders(res.data ?? []))
      .catch(() => {})
      .finally(() => setLoadingOrders(false));
  }, [user]);

  const activeOrders = orders.filter((o) =>
    ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'RIDER_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'].includes(
      o.status
    )
  );
  const pastOrders = orders.filter((o) => !activeOrders.includes(o));
  const deliveredCount = pastOrders.filter((o) => o.status === 'DELIVERED').length;

  const displayName = user?.full_name?.trim() || 'decuIse Member';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'D';

  const appVersion = (import.meta.env.VITE_APP_VERSION as string | undefined) || '1.0.11';

  const quickActions = [
    { label: 'Addresses', icon: 'location_on', to: '/addresses', iconBg: 'bg-orange-tint text-brand-orange' },
    { label: 'Payments', icon: 'credit_card', to: '/payments', iconBg: 'bg-purple-tint text-brand-purple' },
    {
      label: 'Orders',
      icon: 'receipt_long',
      to: '/orders',
      iconBg: 'bg-emerald-50 text-emerald-600',
      badge: activeOrders.length > 0 ? activeOrders.length : undefined,
    },
    { label: 'Alerts', icon: 'notifications', to: '/notifications', iconBg: 'bg-amber-50 text-amber-600' },
  ];

  const accountItems = [
    {
      label: 'Edit Profile & Privacy',
      subtitle: 'Name, phone number & preferences',
      icon: 'person',
      iconBg: 'bg-orange-tint text-brand-orange',
      action: () => navigate('/profile/edit'),
    },
    {
      label: 'Favourites',
      subtitle: 'Your saved restaurants & dishes',
      icon: 'favorite',
      iconBg: 'bg-rose-50 text-rose-500',
      action: () => navigate('/favourites'),
    },
    {
      label: 'Saved Addresses',
      subtitle: 'Manage home, work & pinned spots',
      icon: 'home',
      iconBg: 'bg-sky-50 text-sky-600',
      action: () => navigate('/addresses'),
    },
  ];

  const supportItems = [
    {
      label: 'Payments & Refunds',
      subtitle: 'Transaction history & refund status',
      icon: 'account_balance_wallet',
      iconBg: 'bg-purple-tint text-brand-purple',
      action: () => navigate('/payments'),
    },
    {
      label: 'Help & Support',
      subtitle: 'Live assistance, tickets & FAQs',
      icon: 'support_agent',
      iconBg: 'bg-emerald-50 text-emerald-600',
      action: () => navigate('/support'),
    },
  ];

  const formatOrderDate = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="min-h-screen bg-surface-subtle pb-12">
      <div className="max-w-5xl mx-auto md:px-6 md:pt-6">
        {/* Hero Profile Banner */}
        <section className="relative overflow-hidden bg-[#FFF9F4] border-b border-brand-light/70 md:border px-5 sm:px-7 pt-[max(1.25rem,env(safe-area-inset-top))] md:pt-5 pb-14 md:pb-8 text-[#1E1C1A] md:rounded-3xl shadow-sm">
          {/* Mobile hero background (square crop) */}
          <img
            src="/profile-hero-bg.jpg"
            alt=""
            aria-hidden="true"
            className="md:hidden pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-right-bottom"
          />
          {/* Laptop/Desktop wide banner background (edge-to-edge) */}
          <img
            src="/profile-hero-banner-wide.png"
            alt=""
            aria-hidden="true"
            className="hidden md:block pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
          />
          {/* Soft cream scrim so text stays readable while the artwork shines */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FFF9F4]/90 via-[#FFF9F4]/45 to-transparent md:from-[#FFF9F4]/30 md:via-transparent md:to-transparent" />

          {/* Top Bar */}
          <div className="relative flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/80 hover:bg-white border border-brand-light/80 backdrop-blur-sm text-[#1E1C1A] shadow-sm transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/support')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/95 hover:bg-white border border-brand-light/80 text-[#1E1C1A] font-label text-xs font-bold shadow-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[15px] text-brand-orange">support_agent</span>
                Help
              </button>
              <button
                type="button"
                onClick={() => navigate('/profile/edit')}
                aria-label="Edit profile"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 hover:bg-white border border-brand-light/80 backdrop-blur-sm text-[#1E1C1A] font-label text-xs font-semibold shadow-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[15px] text-brand-orange">edit</span>
                <span className="hidden sm:inline">Edit</span>
              </button>
            </div>
          </div>

          {/* User Identity + Stats Row */}
          <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/profile/edit')}
                className="relative w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-gradient-to-br from-[#EE3E14] to-[#FF7A45] border-2 border-white flex items-center justify-center text-white font-display text-2xl sm:text-[28px] font-bold shadow-[0_8px_22px_rgba(238,62,20,0.32)] shrink-0 hover:scale-[1.03] transition-transform"
                aria-label="Edit profile"
              >
                {initials}
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-white text-[#1E1C1A] inline-flex items-center justify-center shadow border border-brand-light">
                  <span className="material-symbols-outlined text-[13px]">edit</span>
                </span>
              </button>

              <div className="min-w-0 flex flex-col gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="font-display text-2xl sm:text-[28px] leading-tight font-bold tracking-tight text-[#1E1C1A] truncate">
                    {displayName}
                  </h1>
                  {user?.email_verified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50/95 border border-emerald-200 text-emerald-700 backdrop-blur-sm text-[10px] font-label font-semibold uppercase tracking-wide">
                      <span className="material-symbols-outlined text-[12px]">verified</span>
                      Verified
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4A4640] font-body font-medium">
                  {user?.phone ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px] text-brand-orange">call</span>
                      {user.phone}
                    </span>
                  ) : (
                    <span>Complete your profile details</span>
                  )}
                </div>
              </div>
            </div>

            {/* Summary Stat Pills */}
            <div className="grid grid-cols-3 gap-2 sm:gap-2.5 md:min-w-[270px]">
              {[
                { label: 'Orders', value: loadingOrders ? '–' : orders.length },
                { label: 'Active', value: loadingOrders ? '–' : activeOrders.length },
                { label: 'Delivered', value: loadingOrders ? '–' : deliveredCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl bg-white/80 border border-white/95 backdrop-blur-md shadow-sm px-3 py-2 text-center"
                >
                  <div className="font-display text-lg sm:text-xl font-bold leading-none tabular-nums text-[#1E1C1A]">
                    {stat.value}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-label text-[#6E6A63] mt-1 tracking-wide font-medium">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Main Content Grid */}
        <div className="px-4 md:px-0 -mt-8 md:mt-5 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
          {/* Left Column: Quick Actions & Settings */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* 4 Quick Action Tiles */}
            <section className="grid grid-cols-4 gap-2 sm:gap-2.5">
              {quickActions.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="relative bg-brand-white border border-brand-light rounded-2xl p-2.5 sm:p-3 flex flex-col items-center justify-center gap-1.5 text-center shadow-sm hover:border-brand-orange/40 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] transition-all"
                >
                  {item.badge !== undefined && (
                    <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-orange text-white text-[10px] font-bold inline-flex items-center justify-center shadow-sm">
                      {item.badge}
                    </span>
                  )}
                  <span className={`w-10 h-10 rounded-xl inline-flex items-center justify-center ${item.iconBg}`}>
                    <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                  </span>
                  <span className="font-label text-[11px] font-semibold leading-tight text-brand-dark">
                    {item.label}
                  </span>
                </button>
              ))}
            </section>

            {/* My Account Group */}
            <section className="bg-brand-white border border-brand-light rounded-2xl overflow-hidden shadow-sm">
              <div className="px-4 pt-3.5 pb-1.5">
                <h2 className="font-label text-[10px] font-bold uppercase tracking-[0.12em] text-muted-text">
                  My Account
                </h2>
              </div>
              <div className="divide-y divide-brand-light/70">
                {accountItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.action}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors group"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${item.iconBg}`}>
                        <span className="material-symbols-outlined text-[19px]">{item.icon}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block font-label text-sm text-brand-dark font-semibold leading-tight truncate">
                          {item.label}
                        </span>
                        <span className="block font-body text-[11px] text-muted-text mt-0.5 truncate">
                          {item.subtitle}
                        </span>
                      </span>
                    </span>
                    <span className="material-symbols-outlined text-[19px] text-muted-text group-hover:text-brand-orange group-hover:translate-x-0.5 transition-all shrink-0">
                      chevron_right
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Payments & Support Group */}
            <section className="bg-brand-white border border-brand-light rounded-2xl overflow-hidden shadow-sm">
              <div className="px-4 pt-3.5 pb-1.5">
                <h2 className="font-label text-[10px] font-bold uppercase tracking-[0.12em] text-muted-text">
                  Payments &amp; Support
                </h2>
              </div>
              <div className="divide-y divide-brand-light/70">
                {supportItems.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.action}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors group"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${item.iconBg}`}>
                        <span className="material-symbols-outlined text-[19px]">{item.icon}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block font-label text-sm text-brand-dark font-semibold leading-tight truncate">
                          {item.label}
                        </span>
                        <span className="block font-body text-[11px] text-muted-text mt-0.5 truncate">
                          {item.subtitle}
                        </span>
                      </span>
                    </span>
                    <span className="material-symbols-outlined text-[19px] text-muted-text group-hover:text-brand-orange group-hover:translate-x-0.5 transition-all shrink-0">
                      chevron_right
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Sign Out Card */}
            <button
              type="button"
              onClick={() => void logout().then(() => navigate('/login'))}
              className="w-full bg-brand-white border border-red-100 hover:border-error/40 rounded-2xl px-4 py-3 shadow-sm flex items-center justify-between gap-3 text-left hover:bg-red-50/50 transition-all group"
            >
              <span className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-red-50 text-error inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[19px]">logout</span>
                </span>
                <span className="font-label text-sm text-error font-semibold">Sign Out</span>
              </span>
              <span className="material-symbols-outlined text-[19px] text-error/60 group-hover:translate-x-0.5 transition-transform">
                chevron_right
              </span>
            </button>
          </div>

          {/* Right Column: Active & Past Orders */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            {/* Active Orders */}
            {activeOrders.length > 0 && (
              <section className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="font-label text-[11px] font-bold uppercase tracking-[0.12em] text-brand-dark inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-brand-orange animate-pulse" />
                    Active Orders ({activeOrders.length})
                  </h2>
                </div>
                {activeOrders.map((o) => (
                  <div
                    key={o.id}
                    className="bg-brand-white border border-brand-orange/30 rounded-2xl p-4 shadow-sm flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[20px]">restaurant</span>
                        </span>
                        <div className="min-w-0">
                          <div className="font-headline text-base font-bold text-brand-dark truncate">
                            {o.restaurant_name || 'Restaurant Order'}
                          </div>
                          <div className="font-mono text-[11px] text-muted-text mt-0.5">
                            {o.order_number}
                            {o.created_at ? ` • ${formatOrderDate(o.created_at)}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-purple-tint text-on-purple-tint font-label text-[11px] font-bold shrink-0">
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2.5 border-t border-brand-light/70 gap-3 flex-wrap">
                      <span className="font-body text-xs text-muted-text tabular-nums">
                        Total: <strong className="text-sm text-brand-dark">{formatMoney(o.total_minor)}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => navigate('/support')}
                          className="px-3.5 py-2 rounded-full bg-surface-subtle border border-brand-light text-brand-dark font-label text-xs font-semibold hover:border-brand-orange/50 transition-colors"
                        >
                          Help
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/orders/${o.id}/track`)}
                          className="px-4 py-2 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-xs font-bold inline-flex items-center gap-1 shadow-sm transition-colors"
                        >
                          <span className="material-symbols-outlined text-[15px]">location_searching</span>
                          Track Order
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Past Orders */}
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-label text-[11px] font-bold uppercase tracking-[0.12em] text-muted-text">
                  Past Orders
                </h2>
                {pastOrders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate('/orders')}
                    className="font-label text-xs font-semibold text-brand-orange hover:underline inline-flex items-center gap-0.5"
                  >
                    View All
                    <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                  </button>
                )}
              </div>

              {loadingOrders ? (
                <div className="flex flex-col gap-2.5">
                  {[1, 2].map((k) => (
                    <div
                      key={k}
                      className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm animate-pulse flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-surface-subtle" />
                          <div className="space-y-1.5">
                            <div className="h-3.5 w-32 rounded bg-surface-subtle" />
                            <div className="h-2.5 w-24 rounded bg-surface-subtle" />
                          </div>
                        </div>
                        <div className="h-5 w-16 rounded-full bg-surface-subtle" />
                      </div>
                      <div className="h-8 w-full rounded-xl bg-surface-subtle" />
                    </div>
                  ))}
                </div>
              ) : pastOrders.length === 0 ? (
                <div className="bg-brand-white border border-brand-light rounded-2xl p-6 shadow-sm flex flex-col items-center text-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-purple-tint text-brand-purple inline-flex items-center justify-center">
                    <span className="material-symbols-outlined text-[30px]">restaurant</span>
                  </div>
                  <div>
                    <h3 className="font-headline text-base font-bold text-brand-dark">
                      You haven&apos;t ordered yet
                    </h3>
                    <p className="font-body text-xs text-muted-text mt-1 max-w-xs">
                      Fresh meals from top local kitchens delivered hot to your doorstep.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="mt-1 px-6 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <span>Explore Restaurants</span>
                    <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                  </button>
                </div>
              ) : (
                pastOrders.slice(0, 4).map((o) => (
                  <div
                    key={o.id}
                    className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm hover:border-brand-orange/35 transition-colors flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-surface-subtle text-brand-dark/70 inline-flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[20px]">fastfood</span>
                        </span>
                        <div className="min-w-0">
                          <div className="font-headline text-[15px] font-bold text-brand-dark truncate">
                            {o.restaurant_name || 'Restaurant Order'}
                          </div>
                          <div className="font-mono text-[11px] text-muted-text mt-0.5">
                            {o.order_number}
                            {o.created_at ? ` • ${formatOrderDate(o.created_at)}` : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-[11px] font-semibold shrink-0 ${
                          o.status === 'DELIVERED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                            : 'bg-surface-subtle text-muted-text border border-brand-light'
                        }`}
                      >
                        {o.status === 'DELIVERED' && (
                          <span className="material-symbols-outlined text-[13px]">check_circle</span>
                        )}
                        {o.status === 'DELIVERED' ? 'Delivered' : o.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-2.5 border-t border-brand-light/70">
                      <span className="font-body text-xs text-muted-text tabular-nums">
                        Bill Total:{' '}
                        <strong className="text-sm text-brand-dark">{formatMoney(o.total_minor)}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate(`/restaurants/${o.restaurant_id}`)}
                        className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-orange-tint text-brand-orange font-label text-xs font-bold hover:bg-brand-orange hover:text-white transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]">replay</span>
                        Reorder
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        </div>

        <p className="text-center font-label text-[11px] text-muted-text pt-8">
          decuIse Customer App • Version {appVersion}
        </p>
      </div>
    </div>
  );
};

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}

const PrivacyToggleRow: React.FC<ToggleRowProps> = ({ title, description, checked, onChange, disabled }) => (
  <div className="flex items-start justify-between gap-4 py-3.5 border-b border-brand-light/70 last:border-b-0">
    <div className="min-w-0">
      <div className="font-label text-label-md text-brand-dark">{title}</div>
      <div className="font-body text-xs text-muted-text mt-0.5 leading-relaxed">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none disabled:opacity-50 ${
        checked ? 'bg-brand-orange' : 'bg-brand-light'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

export const EditProfilePrivacyPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [marketing, setMarketing] = useState(true);
  const [orderPush, setOrderPush] = useState(true);
  const [paymentPush, setPaymentPush] = useState(true);
  const [dataSharing, setDataSharing] = useState(false);

  const [saving, setSaving] = useState(false);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Email OTP gate before opening /delete-account
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpSentMsg, setOtpSentMsg] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const sendDeleteOtp = async () => {
    if (!user?.email) {
      setOtpError('No registered email found for this account.');
      return;
    }
    setOtpSending(true);
    setOtpError('');
    setOtpSentMsg('');
    try {
      await apiClient.post('/api/v1/auth/send-email-otp', { email: user.email });
      setOtpSentMsg(`A 6-digit verification code was sent to ${user.email}.`);
      setResendCooldown(30);
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Unable to send OTP. Please try again.');
    } finally {
      setOtpSending(false);
    }
  };

  const openDeleteOtpModal = () => {
    setOtpCode('');
    setOtpError('');
    setOtpSentMsg('');
    setOtpModalOpen(true);
    void sendDeleteOtp();
  };

  const verifyDeleteOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.email || otpCode.trim().length < 6) {
      setOtpError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setOtpVerifying(true);
    setOtpError('');
    try {
      await apiClient.post('/api/v1/auth/verify-email-otp', {
        email: user.email,
        code: otpCode.trim(),
      });
      try {
        sessionStorage.setItem('decuise_delete_otp_verified', String(Date.now()));
      } catch {
        // ignore storage errors
      }
      setOtpModalOpen(false);
      navigate('/delete-account');
    } catch (err) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired OTP. Please try again.');
    } finally {
      setOtpVerifying(false);
    }
  };

  useEffect(() => {
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
  }, [user]);

  useEffect(() => {
    apiClient
      .get<{ app_type: string; preferences: Record<string, boolean> }>('/api/v1/notifications/preferences')
      .then((res) => {
        const prefs = res.data?.preferences;
        if (!prefs) return;
        if (typeof prefs.ORDER === 'boolean') setOrderPush(prefs.ORDER);
        if (typeof prefs.PAYMENT === 'boolean') setPaymentPush(prefs.PAYMENT);
        if (typeof prefs.PROMO === 'boolean') setMarketing(prefs.PROMO);
      })
      .catch(() => {})
      .finally(() => setLoadingPrefs(false));
  }, []);

  const updatePushPref = async (category: 'ORDER' | 'DELIVERY' | 'PAYMENT' | 'PROMO', enabled: boolean) => {
    try {
      await apiClient.put('/api/v1/notifications/preferences', {
        app_type: 'customer',
        category,
        push_enabled: enabled,
      });
    } catch {
      // keep UI responsive; profile save will report any real error
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setErrorMsg('');

    try {
      await apiClient.put('/api/v1/auth/profile', {
        full_name: fullName.trim(),
        phone: phone.trim(),
        marketing_opt_in: marketing,
        data_sharing_opt_in: dataSharing,
      });
      await Promise.allSettled([
        updatePushPref('ORDER', orderPush),
        updatePushPref('DELIVERY', orderPush),
        updatePushPref('PAYMENT', paymentPush),
        updatePushPref('PROMO', marketing),
      ]);
      await refreshUser();
      setSavedMsg('Your profile and privacy settings have been saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const initial = (fullName || user?.email || 'D').trim().charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-surface-subtle pb-12">
      <div className="max-w-2xl mx-auto px-4 md:px-6 pt-5 flex flex-col gap-5">
        {/* Official Page Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/profile')}
            aria-label="Back to profile"
            className="w-10 h-10 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:bg-surface-subtle inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-headline text-headline-md text-brand-dark">Edit Profile &amp; Privacy</h1>
            <p className="font-body text-xs text-muted-text">
              Manage your personal details, notification choices, and privacy settings.
            </p>
          </div>
        </div>

        {/* Account Identity Summary Card */}
        <div className="bg-brand-white rounded-2xl border border-brand-light p-5 flex items-center gap-4 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-brand-orange to-brand-purple text-white font-headline text-xl font-bold flex items-center justify-center shrink-0">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-headline text-base text-brand-dark font-bold truncate">
              {user?.full_name || 'DECuise Member'}
            </div>
            <div className="font-body text-xs text-muted-text truncate mt-0.5">{user?.email}</div>
            <div className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-label text-[11px]">
              <span className="material-symbols-outlined text-[13px]">verified</span>
              <span>Verified Account</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="flex flex-col gap-5">
          {/* Personal Information */}
          <section className="bg-brand-white rounded-2xl border border-brand-light p-5 md:p-6 shadow-sm flex flex-col gap-4">
            <div className="flex items-center gap-2 pb-2 border-b border-brand-light/70">
              <span className="material-symbols-outlined text-[20px] text-brand-orange">badge</span>
              <h2 className="font-headline text-headline-sm text-brand-dark">Personal Information</h2>
            </div>

            <div>
              <label htmlFor="profile-full-name" className="block font-label text-label-md text-brand-dark mb-1.5">
                Full Name
              </label>
              <input
                id="profile-full-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                placeholder="Enter your full name"
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-4 py-3 text-body-md text-brand-dark focus:border-brand-orange focus:bg-brand-white focus:outline-none transition-colors"
              />
            </div>

            <div>
              <label htmlFor="profile-email" className="block font-label text-label-md text-brand-dark mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <input
                  id="profile-email"
                  value={user?.email || ''}
                  disabled
                  className="w-full rounded-xl bg-surface-muted border border-brand-light px-4 py-3 pr-10 text-body-md text-muted-text cursor-not-allowed"
                />
                <span className="material-symbols-outlined text-[18px] text-muted-text absolute right-3 top-1/2 -translate-y-1/2">
                  lock
                </span>
              </div>
              <p className="text-[11px] text-muted-text mt-1">
                Your email address is linked to your login and cannot be changed here.
              </p>
            </div>

            <div>
              <label htmlFor="profile-phone" className="block font-label text-label-md text-brand-dark mb-1.5">
                Mobile Number
              </label>
              <input
                id="profile-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-4 py-3 text-body-md text-brand-dark focus:border-brand-orange focus:bg-brand-white focus:outline-none transition-colors"
              />
            </div>
          </section>

          {/* Notification & Privacy Controls */}
          <section className="bg-brand-white rounded-2xl border border-brand-light p-5 md:p-6 shadow-sm">
            <div className="flex items-center gap-2 pb-2 border-b border-brand-light/70">
              <span className="material-symbols-outlined text-[20px] text-brand-orange">shield_person</span>
              <h2 className="font-headline text-headline-sm text-brand-dark">Notifications &amp; Privacy</h2>
            </div>

            <div className="mt-1">
              <PrivacyToggleRow
                title="Order & Delivery Alerts"
                description="Get instant phone notifications when your order is accepted, picked up, or delivered."
                checked={orderPush}
                disabled={loadingPrefs}
                onChange={(next) => {
                  setOrderPush(next);
                  void updatePushPref('ORDER', next);
                  void updatePushPref('DELIVERY', next);
                }}
              />
              <PrivacyToggleRow
                title="Payment & Refund Updates"
                description="Receive confirmation notifications for successful payments, failures, and refunds."
                checked={paymentPush}
                disabled={loadingPrefs}
                onChange={(next) => {
                  setPaymentPush(next);
                  void updatePushPref('PAYMENT', next);
                }}
              />
              <PrivacyToggleRow
                title="Promotional Offers & Coupons"
                description="Receive special discounts, festival deals, and coupon notifications from DECuise."
                checked={marketing}
                disabled={loadingPrefs}
                onChange={(next) => {
                  setMarketing(next);
                  void updatePushPref('PROMO', next);
                }}
              />
              <PrivacyToggleRow
                title="Personalized Recommendations"
                description="Allow DECuise to suggest restaurants and dishes based on your order history."
                checked={dataSharing}
                onChange={setDataSharing}
              />
            </div>
          </section>

          {/* Feedback */}
          {errorMsg && (
            <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">error</span>
              <span>{errorMsg}</span>
            </div>
          )}
          {savedMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
              <span>{savedMsg}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-brand-white border border-brand-light text-brand-dark font-label text-label-lg hover:bg-surface-subtle transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3.5 rounded-xl bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-lg shadow-sm transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving Changes...' : 'Save Changes'}
            </button>
          </div>
        </form>

        {/* Data & Legal */}
        <section className="bg-brand-white rounded-2xl border border-brand-light overflow-hidden shadow-sm">
          <div className="px-5 py-3.5 border-b border-brand-light/70 flex items-center gap-2">
            <span className="material-symbols-outlined text-[19px] text-muted-text">gavel</span>
            <h2 className="font-label text-label-sm uppercase tracking-wider text-muted-text">Data &amp; Legal</h2>
          </div>
          <a
            href="/privacy.html"
            className="flex items-center justify-between px-5 py-3.5 hover:bg-surface-subtle transition-colors border-b border-brand-light/60"
          >
            <span className="font-body text-sm text-brand-dark">Privacy Policy</span>
            <span className="material-symbols-outlined text-[18px] text-muted-text">chevron_right</span>
          </a>
          <button
            type="button"
            onClick={openDeleteOtpModal}
            className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-error/5 transition-colors text-error text-left"
          >
            <span className="font-body text-sm">Delete Account &amp; Data</span>
            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
        </section>

        {/* Email OTP Verification Modal before Delete Account */}
        {otpModalOpen && (
          <div
            className="fixed inset-0 z-50 bg-brand-dark/50 flex items-center justify-center p-4"
            onClick={() => !otpVerifying && setOtpModalOpen(false)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="w-full max-w-md bg-brand-white rounded-2xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-full bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]">verified_user</span>
                  </span>
                  <div>
                    <h3 className="font-headline text-lg font-bold text-brand-dark">Verify Your Identity</h3>
                    <p className="font-body text-xs text-muted-text mt-0.5 leading-relaxed">
                      Enter the 6-digit OTP sent to your registered email to continue to account deletion.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOtpModalOpen(false)}
                  aria-label="Close OTP verification"
                  className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>

              {otpSentMsg && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  {otpSentMsg}
                </div>
              )}

              <form onSubmit={verifyDeleteOtp} className="flex flex-col gap-3.5">
                <div>
                  <label htmlFor="delete-otp-input" className="block font-label text-xs text-brand-dark mb-1.5">
                    6-Digit OTP Code
                  </label>
                  <input
                    id="delete-otp-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    autoFocus
                    className="w-full rounded-xl bg-surface-subtle border border-brand-light px-4 py-3 text-center font-mono text-xl tracking-[0.4em] text-brand-dark focus:outline-none focus:border-brand-orange"
                  />
                </div>

                {otpError && (
                  <div className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error">
                    {otpError}
                  </div>
                )}

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <span className="text-muted-text">Didn&apos;t receive the code?</span>
                  <button
                    type="button"
                    disabled={otpSending || resendCooldown > 0}
                    onClick={() => void sendDeleteOtp()}
                    className="font-label text-brand-orange hover:underline disabled:opacity-50"
                  >
                    {otpSending ? 'Sending...' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setOtpModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-brand-light bg-brand-white text-brand-dark font-label text-xs hover:bg-surface-subtle"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={otpVerifying || otpCode.trim().length < 6}
                    className="px-5 py-2.5 rounded-xl bg-brand-orange text-on-brand-orange font-label text-xs hover:opacity-95 disabled:opacity-50"
                  >
                    {otpVerifying ? 'Verifying...' : 'Verify & Continue'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const DeleteAccountPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isConfirmed = acknowledged && confirmText.trim().toUpperCase() === 'DELETE';
  const initial = (user?.full_name || user?.email || 'D').trim().charAt(0).toUpperCase();

  useEffect(() => {
    try {
      const ts = Number(sessionStorage.getItem('decuise_delete_otp_verified') || 0);
      // Allow access for 15 minutes after OTP verification
      if (!ts || Date.now() - ts > 15 * 60 * 1000) {
        navigate('/profile/edit', { replace: true });
      }
    } catch {
      navigate('/profile/edit', { replace: true });
    }
  }, [navigate]);

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      await apiClient.delete('/api/v1/auth/account');
      try {
        sessionStorage.removeItem('decuise_delete_otp_verified');
      } catch {
        // ignore
      }
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete your account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  const deletedItems = [
    { icon: 'person_off', label: 'Profile details', desc: 'Name, email address, and mobile number' },
    { icon: 'location_off', label: 'Saved addresses & favourites', desc: 'All delivery pins and liked restaurants' },
    { icon: 'notifications_off', label: 'Notifications & device tokens', desc: 'Push preferences and alert history' },
    { icon: 'confirmation_number', label: 'Support tickets', desc: 'Open and previous support conversations' },
  ];

  const reasonOptions = [
    { value: 'not_using', label: 'I no longer use DECuise', icon: 'pause_circle' },
    { value: 'privacy', label: 'Privacy concerns', icon: 'shield' },
    { value: 'duplicate', label: 'Duplicate account', icon: 'content_copy' },
    { value: 'other', label: 'Other reason', icon: 'more_horiz' },
  ];

  return (
    <div className="min-h-screen bg-surface-subtle pb-14">
      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-6 flex flex-col gap-6">
        {/* Page Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/profile/edit')}
            aria-label="Back to Edit Profile & Privacy"
            className="w-10 h-10 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:bg-surface-subtle inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-headline text-headline-md text-brand-dark">Delete Account &amp; Data</h1>
            <p className="font-body text-xs text-muted-text">
              Review what will be removed and confirm permanent account deletion.
            </p>
          </div>
        </div>

        {/* Account Identity Banner */}
        <div className="bg-brand-white rounded-2xl border border-brand-light p-5 md:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-brand-orange to-brand-purple text-white font-headline text-xl font-bold flex items-center justify-center shrink-0">
              {initial}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-headline text-base font-bold text-brand-dark truncate">
                  {user?.full_name || 'DECuise Member'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-error/10 text-error font-label text-[10px] font-semibold uppercase tracking-wide">
                  Permanent Action
                </span>
              </div>
              <div className="font-body text-xs text-muted-text truncate mt-0.5">{user?.email}</div>
            </div>
          </div>
          <a
            href="/privacy.html"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-brand-light bg-surface-subtle text-brand-dark font-label text-xs hover:border-brand-orange/60 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">policy</span>
            <span>Privacy Policy</span>
          </a>
        </div>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
          {/* Left: Impact Summary */}
          <div className="lg:col-span-2 flex flex-col gap-4">
            <section className="bg-brand-white rounded-2xl border border-error/25 p-5 shadow-sm flex flex-col gap-4">
              <div className="flex items-center gap-2 text-error">
                <span className="material-symbols-outlined text-[20px]">warning</span>
                <h2 className="font-headline text-sm font-bold">What gets deleted</h2>
              </div>
              <div className="flex flex-col gap-3">
                {deletedItems.map((item) => (
                  <div key={item.label} className="flex items-start gap-3">
                    <span className="w-8 h-8 rounded-lg bg-error/10 text-error inline-flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-[17px]">{item.icon}</span>
                    </span>
                    <div className="min-w-0">
                      <div className="font-label text-xs font-bold text-brand-dark">{item.label}</div>
                      <div className="font-body text-[11px] text-muted-text leading-snug">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-surface-subtle border border-brand-light p-3.5 text-[11px] text-muted-text leading-relaxed flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-brand-dark shrink-0 mt-0.5">info</span>
                <span>
                  Accounts with active orders cannot be deleted until delivered or cancelled. Completed order receipts
                  may be kept in anonymized form for legal compliance.
                </span>
              </div>
            </section>

            <div className="bg-brand-white rounded-2xl border border-brand-light p-4 shadow-sm flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-label text-xs font-bold text-brand-dark">Having an issue instead?</div>
                <div className="text-[11px] text-muted-text">Our support team can help before you leave.</div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/support')}
                className="px-3.5 py-2 rounded-full border border-brand-orange text-brand-orange font-label text-xs hover:bg-brand-orange/5 shrink-0 transition-colors"
              >
                Get Help
              </button>
            </div>
          </div>

          {/* Right: Confirmation Form */}
          <form
            onSubmit={handleDelete}
            className="lg:col-span-3 bg-brand-white rounded-2xl border border-brand-light p-5 md:p-6 shadow-sm flex flex-col gap-5"
          >
            <div>
              <div className="flex items-center gap-2 mb-2.5">
                <span className="w-5 h-5 rounded-full bg-brand-dark text-white text-[11px] font-bold inline-flex items-center justify-center">
                  1
                </span>
                <span className="font-label text-xs font-bold text-brand-dark uppercase tracking-wide">
                  Reason for leaving <span className="text-muted-text font-normal normal-case">(optional)</span>
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {reasonOptions.map((opt) => {
                  const selected = reason === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setReason(selected ? '' : opt.value)}
                      className={`rounded-xl border px-3.5 py-3 text-left transition-all flex items-center gap-2.5 ${
                        selected
                          ? 'border-brand-orange bg-brand-orange/5 text-brand-dark shadow-sm'
                          : 'border-brand-light bg-surface-subtle text-brand-dark hover:border-brand-orange/60'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[18px] shrink-0 ${
                          selected ? 'text-brand-orange' : 'text-muted-text'
                        }`}
                      >
                        {selected ? 'radio_button_checked' : 'radio_button_unchecked'}
                      </span>
                      <span className="font-label text-xs">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
              {reason === 'other' && (
                <textarea
                  rows={2}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Tell us how we can improve (optional)..."
                  className="mt-2.5 w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-xs text-brand-dark focus:outline-none focus:border-brand-orange resize-none"
                />
              )}
            </div>

            <div className="border-t border-brand-light pt-4">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="w-5 h-5 rounded-full bg-brand-dark text-white text-[11px] font-bold inline-flex items-center justify-center">
                  2
                </span>
                <span className="font-label text-xs font-bold text-brand-dark uppercase tracking-wide">
                  Confirm permanent deletion
                </span>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl bg-surface-subtle border border-brand-light p-3.5 cursor-pointer mb-3">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                  className="mt-0.5 rounded border-brand-light text-error focus:ring-error"
                />
                <span className="font-body text-xs text-brand-dark leading-relaxed">
                  I understand that deleting my account is permanent and all personal data listed on the left cannot be
                  recovered.
                </span>
              </label>

              <label htmlFor="delete-confirm-text" className="block font-label text-xs text-brand-dark mb-1.5">
                Type <strong>DELETE</strong> below to unlock the button
              </label>
              <div className="relative">
                <input
                  id="delete-confirm-text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Type DELETE"
                  autoComplete="off"
                  className={`w-full rounded-xl border px-4 py-3 pr-10 text-sm font-mono tracking-wider text-brand-dark focus:outline-none transition-colors ${
                    confirmText.trim().toUpperCase() === 'DELETE'
                      ? 'border-emerald-500 bg-emerald-50/40'
                      : 'border-brand-light bg-surface-subtle focus:border-error'
                  }`}
                />
                {confirmText.trim().toUpperCase() === 'DELETE' && (
                  <span className="material-symbols-outlined text-[20px] text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2">
                    check_circle
                  </span>
                )}
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-xs text-error flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">error</span>
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate('/profile/edit')}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl border border-brand-light bg-brand-white text-brand-dark font-label text-xs hover:bg-surface-subtle transition-colors"
              >
                Keep My Account
              </button>
              <button
                type="submit"
                disabled={deleting || !isConfirmed}
                className="flex-1 py-3.5 rounded-xl bg-error text-white font-label text-sm shadow-sm hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity inline-flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">delete_forever</span>
                <span>{deleting ? 'Deleting Account...' : 'Permanently Delete Account'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export const AddressesPage: React.FC = () => {
  const { detected, detecting, locationError, enableLocationAccess, searchAddress, setManualLocation } =
    useLocationContext();
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [label, setLabel] = useState('Home');
  const [line1, setLine1] = useState(detected?.line1 || '');
  const [city, setCity] = useState(detected?.city || '');
  const [state, setState] = useState(detected?.state || '');
  const [postalCode, setPostalCode] = useState(detected?.postal_code || '');
  const [latitude, setLatitude] = useState<number | undefined>(detected?.latitude);
  const [longitude, setLongitude] = useState<number | undefined>(detected?.longitude);
  const [isDefault, setIsDefault] = useState(true);
  const [approxNotice, setApproxNotice] = useState(Boolean(detected?.isApproximate));
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [suggestions, setSuggestions] = useState<DetectedLocation[]>([]);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [pickerLat, setPickerLat] = useState<number>(detected?.latitude || 16.5449);
  const [pickerLng, setPickerLng] = useState<number>(detected?.longitude || 81.5212);
  const [resolvingPin, setResolvingPin] = useState(false);

  const openMapPicker = () => {
    const startLat =
      typeof latitude === 'number' && Number.isFinite(latitude) && latitude !== 0
        ? latitude
        : detected?.latitude || 16.5449;
    const startLng =
      typeof longitude === 'number' && Number.isFinite(longitude) && longitude !== 0
        ? longitude
        : detected?.longitude || 81.5212;
    setPickerLat(startLat);
    setPickerLng(startLng);
    setMapPickerOpen(true);
  };

  const confirmMapPin = async () => {
    setResolvingPin(true);
    try {
      setLatitude(pickerLat);
      setLongitude(pickerLng);
      setApproxNotice(false);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(pickerLat)}&lon=${encodeURIComponent(pickerLng)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          display_name?: string;
          address?: {
            road?: string;
            neighbourhood?: string;
            suburb?: string;
            residential?: string;
            city?: string;
            town?: string;
            village?: string;
            county?: string;
            state?: string;
            postcode?: string;
          };
        };
        const a = data.address || {};
        const nextLine1 =
          [a.road, a.neighbourhood || a.suburb || a.residential].filter(Boolean).join(', ') ||
          (data.display_name ? data.display_name.split(',').slice(0, 2).join(', ').trim() : '');
        const nextCity = a.city || a.town || a.village || a.county || city;
        const nextState = a.state || state;
        const nextPin = a.postcode || postalCode;
        if (nextLine1) setLine1(nextLine1);
        if (nextCity) setCity(nextCity);
        if (nextState) setState(nextState);
        if (nextPin) setPostalCode(nextPin);
        setManualLocation({
          label: nextLine1 || `${nextCity}`,
          line1: nextLine1 || line1,
          city: nextCity,
          state: nextState,
          postal_code: nextPin,
          country: 'India',
          latitude: pickerLat,
          longitude: pickerLng,
          isApproximate: false,
        });
      }
      setMapPickerOpen(false);
    } catch {
      setMapPickerOpen(false);
    } finally {
      setResolvingPin(false);
    }
  };

  const load = async () => {
    const res = await apiClient.get<UserAddress[]>('/api/v1/customers/addresses');
    setAddresses(res.data ?? []);
  };
  useEffect(() => { void load(); }, []);

  const applyDetected = (loc: DetectedLocation) => {
    setLine1(loc.line1);
    setCity(loc.city);
    setState(loc.state);
    setPostalCode(loc.postal_code);
    setLatitude(loc.latitude);
    setLongitude(loc.longitude);
    setApproxNotice(Boolean(loc.isApproximate));
  };

  const handleDetectLocation = async () => {
    const loc = await enableLocationAccess();
    if (loc) applyDetected(loc);
  };

  const handleSearchAddress = async () => {
    if (searchQuery.trim().length < 3) return;
    setSearching(true);
    const results = await searchAddress(searchQuery);
    setSuggestions(results);
    setSearching(false);
  };

  const handleSelectSuggestion = (loc: DetectedLocation) => {
    applyDetected(loc);
    setManualLocation({
      ...loc,
      label: loc.city ? `${loc.line1}, ${loc.city}` : loc.line1,
    });
    setSuggestions([]);
    setSearchQuery('');
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    try {
      await apiClient.post('/api/v1/customers/addresses', {
        label: label.trim() || 'Home',
        line1: line1.trim(),
        city: city.trim(),
        state: state.trim(),
        postal_code: postalCode.trim(),
        latitude,
        longitude,
        is_default: isDefault,
      });
      setLine1('');
      setSaveMsg('Address saved successfully!');
      setTimeout(() => setSaveMsg(''), 3000);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const getLabelIcon = (lbl: string) => {
    const low = lbl.toLowerCase();
    if (low.includes('home')) return 'home';
    if (low.includes('work') || low.includes('office')) return 'work';
    return 'location_on';
  };

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg pb-10">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
        <div>
          <h1 className="font-display text-headline-lg text-brand-dark tracking-tight">Saved Addresses</h1>
          <p className="font-body text-body-sm text-muted-text mt-0.5">
            Manage your delivery spots for faster checkout and accurate live tracking.
          </p>
        </div>
        <span className="w-fit px-3 py-1 rounded-full bg-orange-tint text-brand-orange font-label text-label-sm font-semibold tabular-nums">
          {addresses.length} {addresses.length === 1 ? 'saved' : 'saved'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Saved Address Cards */}
        <section className="lg:col-span-5 flex flex-col gap-3">
          <h2 className="font-headline text-title-md text-brand-dark px-0.5">Your Addresses</h2>

          {addresses.length === 0 ? (
            <div className="bg-surface-subtle border border-dashed border-brand-light rounded-2xl p-8 text-center flex flex-col items-center gap-2">
              <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center mb-1">
                <span className="material-symbols-outlined text-[24px]">location_off</span>
              </span>
              <p className="font-headline text-title-sm text-brand-dark">No saved addresses yet</p>
              <p className="font-body text-body-sm text-muted-text">
                Use the form to save your first delivery address.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {addresses.map((a) => {
                const hasGps =
                  typeof a.latitude === 'number' &&
                  typeof a.longitude === 'number' &&
                  (a.latitude !== 0 || a.longitude !== 0);
                return (
                  <article
                    key={a.id}
                    className={`bg-surface rounded-2xl p-4 border transition-all flex items-start gap-3.5 ${
                      a.is_default
                        ? 'border-brand-orange/40 ring-1 ring-brand-orange/15 shadow-sm'
                        : 'border-brand-light hover:border-brand-dark/30'
                    }`}
                  >
                    <span
                      className={`w-11 h-11 rounded-xl inline-flex items-center justify-center shrink-0 ${
                        a.is_default
                          ? 'bg-orange-tint text-brand-orange'
                          : 'bg-surface-subtle text-brand-dark'
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-[22px]"
                        style={{ fontVariationSettings: a.is_default ? "'FILL' 1" : "'FILL' 0" }}
                      >
                        {getLabelIcon(a.label)}
                      </span>
                    </span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-headline text-title-sm text-brand-dark font-bold">
                          {a.label}
                        </span>
                        {a.is_default && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-bold uppercase tracking-wide">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="font-body text-body-sm text-muted-text leading-snug mt-1">
                        {a.line1}
                        <br />
                        {a.city}, {a.state} {a.postal_code}
                      </p>
                      {hasGps && (
                        <span className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-full bg-surface-subtle border border-brand-light font-label text-[10px] text-muted-text">
                          <span className="material-symbols-outlined text-[12px] text-brand-orange">my_location</span>
                          GPS pin saved
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void apiClient.delete(`/api/v1/customers/addresses/${a.id}`).then(load)}
                      title="Delete address"
                      aria-label={`Delete ${a.label}`}
                      className="w-9 h-9 rounded-full bg-surface-subtle hover:bg-error/10 text-muted-text hover:text-error inline-flex items-center justify-center shrink-0 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Add New Address Form Card */}
        <form
          onSubmit={handleAdd}
          className="lg:col-span-7 bg-surface border border-brand-light rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col gap-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-brand-light">
            <div>
              <h2 className="font-headline text-title-md text-brand-dark">Add New Address</h2>
              <p className="font-body text-[12px] text-muted-text mt-0.5">
                Search your area or use GPS for accurate delivery fees &amp; tracking.
              </p>
            </div>
            <button
              type="button"
              disabled={detecting}
              onClick={() => void handleDetectLocation()}
              className="w-fit inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-orange-tint border border-brand-orange/25 font-label text-label-sm font-semibold text-brand-orange hover:bg-brand-orange hover:text-white transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[17px]">my_location</span>
              <span>{detecting ? 'Locating...' : 'Use Current Location'}</span>
            </button>
          </div>

          {locationError && (
            <div className="p-3 rounded-xl bg-error/10 border border-error/20 font-body text-body-sm text-error">
              {locationError}
            </div>
          )}
          {approxNotice && !locationError && (
            <div className="p-3 rounded-xl bg-surface-subtle border border-brand-light font-body text-[12px] text-muted-text flex items-start gap-2">
              <span className="material-symbols-outlined text-[16px] text-brand-orange mt-0.5 shrink-0">info</span>
              <span>
                Approximate location detected from your network. Enable GPS or search your street below for exact pin accuracy.
              </span>
            </div>
          )}

          {/* Address Search */}
          <div className="flex flex-col gap-1.5">
            <label className="font-label text-label-sm text-brand-dark">Search Location</label>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center gap-2 rounded-xl bg-surface-subtle border border-brand-light focus-within:border-brand-orange px-3.5 py-2.5 transition-colors">
                <span className="material-symbols-outlined text-[18px] text-muted-text shrink-0">search</span>
                <input
                  type="text"
                  placeholder="Search street, area, or landmark..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchAddress();
                    }
                  }}
                  className="w-full bg-transparent border-0 p-0 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={openMapPicker}
                title="Set address from map"
                className="px-3.5 py-2.5 rounded-xl bg-orange-tint border border-brand-orange/30 text-brand-orange font-label text-label-sm font-semibold hover:bg-brand-orange hover:text-white transition-colors shrink-0 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-[18px]">add_location_alt</span>
                <span className="hidden sm:inline">Set Address from Map</span>
                <span className="sm:hidden">Map</span>
              </button>
              <button
                type="button"
                disabled={searching || searchQuery.trim().length < 3}
                onClick={() => void handleSearchAddress()}
                className="px-4 py-2.5 rounded-xl bg-brand-dark text-white font-label text-label-sm font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
              >
                {searching ? '...' : 'Find'}
              </button>
            </div>
            {mapPickerOpen && (
              <div
                className="fixed inset-0 z-50 bg-brand-dark/50 flex items-center justify-center p-4"
                onClick={() => setMapPickerOpen(false)}
                role="dialog"
                aria-modal="true"
                aria-label="Set address from map"
              >
                <div
                  className="w-full max-w-lg rounded-2xl bg-brand-white border border-brand-light shadow-2xl p-5 flex flex-col gap-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-headline text-headline-sm font-bold text-brand-dark">
                        Set Address from Map
                      </h3>
                      <p className="font-body text-[12px] text-muted-text mt-0.5">
                        Tap on the map or drag the pin to your exact delivery location.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMapPickerOpen(false)}
                      className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center"
                      aria-label="Close map picker"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>

                  <AddressPickerMap
                    latitude={pickerLat}
                    longitude={pickerLng}
                    onChange={(lat, lng) => {
                      setPickerLat(lat);
                      setPickerLng(lng);
                    }}
                    className="w-full h-[300px] sm:h-[340px] rounded-xl overflow-hidden border border-brand-light"
                  />

                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <span className="font-mono text-[11px] text-muted-text">
                      {pickerLat.toFixed(6)}, {pickerLng.toFixed(6)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMapPickerOpen(false)}
                        className="px-4 py-2 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm text-brand-dark"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={resolvingPin}
                        onClick={() => void confirmMapPin()}
                        className="px-5 py-2 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-label-sm font-semibold disabled:opacity-60"
                      >
                        {resolvingPin ? 'Setting...' : 'Confirm Address'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            {suggestions.length > 0 && (
              <div className="bg-surface border border-brand-light rounded-xl divide-y divide-brand-light max-h-48 overflow-y-auto shadow-md">
                {suggestions.map((s, idx) => (
                  <button
                    key={`${s.latitude}-${s.longitude}-${idx}`}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="w-full text-left px-3.5 py-2.5 text-body-sm text-brand-dark hover:bg-surface-subtle flex items-center gap-2 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px] text-brand-orange shrink-0">location_on</span>
                    <span className="truncate">{s.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick Save-As Label Chips */}
          <div className="flex flex-col gap-2">
            <label className="font-label text-label-sm text-brand-dark">Save As</label>
            <div className="flex flex-wrap gap-2">
              {[
                { name: 'Home', icon: 'home' },
                { name: 'Work', icon: 'work' },
                { name: 'Other', icon: 'location_on' },
              ].map((opt) => {
                const active = label.toLowerCase() === opt.name.toLowerCase();
                return (
                  <button
                    key={opt.name}
                    type="button"
                    onClick={() => setLabel(opt.name)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full border font-label text-label-sm font-semibold transition-all ${
                      active
                        ? 'bg-brand-orange text-white border-brand-orange shadow-sm'
                        : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-brand-orange/50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">{opt.icon}</span>
                    {opt.name}
                  </button>
                );
              })}
            </div>
            {!['home', 'work'].includes(label.toLowerCase()) && (
              <input
                placeholder="Custom label (e.g., Hostel, Mom's House)"
                value={label === 'Other' ? '' : label}
                onChange={(e) => setLabel(e.target.value)}
                required
                className="mt-1 rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark focus:ring-0"
              />
            )}
          </div>

          {/* Street Address */}
          <div className="flex flex-col gap-1.5">
            <label className="font-label text-label-sm text-brand-dark">Street / Area / Landmark</label>
            <input
              placeholder="House no., street, area..."
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              required
              className="rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-md text-brand-dark focus:ring-0"
            />
          </div>

          {/* City / State / Pincode */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-brand-dark">City</label>
              <input
                placeholder="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                className="rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-md text-brand-dark focus:ring-0"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-brand-dark">State</label>
              <input
                placeholder="State"
                value={state}
                onChange={(e) => setState(e.target.value)}
                required
                className="rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-md text-brand-dark focus:ring-0"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-brand-dark">Pincode</label>
              <input
                placeholder="Pincode"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                required
                className="rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-md text-brand-dark focus:ring-0 tabular-nums"
              />
            </div>
          </div>

          {/* Default Checkbox + Save Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-brand-light">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded accent-brand-orange"
              />
              <span className="font-body text-body-sm text-brand-dark">
                Set as default delivery address
              </span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-md font-semibold shadow-sm transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]">check</span>
              {saving ? 'Saving...' : 'Save Address'}
            </button>
          </div>

          {saveMsg && (
            <p className="font-label text-label-sm text-emerald-700 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              {saveMsg}
            </p>
          )}
        </form>
      </div>
    </div>
  );
};

interface FavouriteEntry {
  id: string;
  target_type: string;
  target_id: string;
  created_at?: string;
}

interface SavedMenuItem extends MenuItem {
  restaurant_name?: string;
}

type FavouriteSort = 'RECENT' | 'RATING' | 'FASTEST';
type FavouriteScope = 'ALL' | 'RESTAURANTS' | 'DISHES';

export const FavouritesPage: React.FC = () => {
  const navigate = useNavigate();
  const { addItem } = useCart();
  const [favs, setFavs] = useState<FavouriteEntry[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [savedItemsMap, setSavedItemsMap] = useState<Record<string, SavedMenuItem>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [scope, setScope] = useState<FavouriteScope>('ALL');
  const [openOnly, setOpenOnly] = useState(false);
  const [selectedCuisine, setSelectedCuisine] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<FavouriteSort>('RECENT');
  const [togglingIds, setTogglingIds] = useState<Record<string, boolean>>({});
  const [undoToast, setUndoToast] = useState<{
    targetType: 'RESTAURANT' | 'MENU_ITEM';
    targetId: string;
    label: string;
    entry: FavouriteEntry;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const loadFavourites = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const [fRes, rRes] = await Promise.all([
        apiClient.get<FavouriteEntry[]>('/api/v1/customers/favourites'),
        apiClient.get<Restaurant[]>('/api/v1/restaurants'),
      ]);
      const favList = fRes.data ?? [];
      const restList = rRes.data ?? [];
      setFavs(favList);
      setRestaurants(restList);

      const savedDishIds = favList
        .filter((f) => f.target_type === 'MENU_ITEM')
        .map((f) => f.target_id);

      if (savedDishIds.length > 0) {
        const restNameById = new Map(restList.map((r) => [r.id, r.name]));
        const nextDishMap: Record<string, SavedMenuItem> = {};
        const needed = new Set(savedDishIds);

        try {
          const searchRes = await apiClient.get<SavedMenuItem[]>('/api/v1/menu/search', { q: '' });
          for (const item of searchRes.data ?? []) {
            if (needed.has(item.id)) {
              nextDishMap[item.id] = {
                ...item,
                variants: item.variants ?? [],
                addons: item.addons ?? [],
                restaurant_name: item.restaurant_name || restNameById.get(item.restaurant_id),
              };
            }
          }
        } catch {
          // fall through to restaurant menu fallback
        }

        const missingIds = savedDishIds.filter((id) => !nextDishMap[id]);
        if (missingIds.length > 0 && restList.length > 0) {
          const menuResults = await Promise.allSettled(
            restList.slice(0, 12).map((r) =>
              apiClient
                .get<{ items: MenuItem[] }>(`/api/v1/restaurants/${r.id}/menu`)
                .then((res) => ({ restaurant: r, items: res.data?.items ?? [] }))
            )
          );
          for (const result of menuResults) {
            if (result.status !== 'fulfilled') continue;
            for (const item of result.value.items) {
              if (needed.has(item.id) && !nextDishMap[item.id]) {
                nextDishMap[item.id] = {
                  ...item,
                  variants: item.variants ?? [],
                  addons: item.addons ?? [],
                  restaurant_name: result.value.restaurant.name,
                };
              }
            }
          }
        }

        setSavedItemsMap(nextDishMap);
      } else {
        setSavedItemsMap({});
      }
    } catch {
      setErrorMsg('Unable to load your saved favourites right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadFavourites(false);
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, [loadFavourites]);

  const favOrderIndex = useMemo(() => {
    const map = new Map<string, number>();
    favs.forEach((f, idx) => {
      if (f.target_type === 'RESTAURANT') map.set(f.target_id, idx);
    });
    return map;
  }, [favs]);

  const favDishOrderIndex = useMemo(() => {
    const map = new Map<string, number>();
    favs.forEach((f, idx) => {
      if (f.target_type === 'MENU_ITEM') map.set(f.target_id, idx);
    });
    return map;
  }, [favs]);

  const favRests = useMemo(() => {
    return restaurants
      .filter((r) => favOrderIndex.has(r.id))
      .sort((a, b) => (favOrderIndex.get(a.id) ?? 999) - (favOrderIndex.get(b.id) ?? 999));
  }, [restaurants, favOrderIndex]);

  const favDishes = useMemo(() => {
    return Object.values(savedItemsMap)
      .filter((item) => favDishOrderIndex.has(item.id))
      .sort((a, b) => (favDishOrderIndex.get(a.id) ?? 999) - (favDishOrderIndex.get(b.id) ?? 999));
  }, [savedItemsMap, favDishOrderIndex]);

  const totalSavedCount = favRests.length + favDishes.length;
  const openFavCount = useMemo(() => favRests.filter((r) => r.is_open).length, [favRests]);

  const topCuisines = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of favRests) {
      for (const c of r.cuisine_types ?? []) {
        const clean = c.trim();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);
  }, [favRests]);

  const filteredFavs = useMemo(() => {
    if (scope === 'DISHES') return [];
    const q = searchQuery.trim().toLowerCase();
    const list = favRests.filter((r) => {
      if (openOnly && !r.is_open) return false;
      if (selectedCuisine && !(r.cuisine_types ?? []).some((c) => c.trim().toLowerCase() === selectedCuisine.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      const hay = [r.name, r.city, r.address_line1, ...(r.cuisine_types ?? [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    if (sortBy === 'RATING') {
      return [...list].sort((a, b) => (b.rating_avg || 0) - (a.rating_avg || 0));
    }
    if (sortBy === 'FASTEST') {
      return [...list].sort((a, b) => (a.estimated_prep_minutes || 99) - (b.estimated_prep_minutes || 99));
    }
    return list;
  }, [favRests, scope, openOnly, selectedCuisine, searchQuery, sortBy]);

  const filteredDishes = useMemo(() => {
    if (scope === 'RESTAURANTS') return [];
    const q = searchQuery.trim().toLowerCase();
    const restById = new Map(restaurants.map((r) => [r.id, r]));
    const list = favDishes.filter((d) => {
      const parentRest = restById.get(d.restaurant_id);
      if (openOnly && parentRest && !parentRest.is_open) return false;
      if (selectedCuisine && parentRest) {
        const hasCuisine = (parentRest.cuisine_types ?? []).some(
          (c) => c.trim().toLowerCase() === selectedCuisine.toLowerCase()
        );
        if (!hasCuisine) return false;
      }
      if (!q) return true;
      const hay = [d.name, d.description, d.restaurant_name, parentRest?.name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    if (sortBy === 'FASTEST') {
      return [...list].sort((a, b) => (a.prep_time_minutes || 99) - (b.prep_time_minutes || 99));
    }
    return list;
  }, [favDishes, scope, openOnly, selectedCuisine, searchQuery, sortBy, restaurants]);

  const recommendedRestaurants = useMemo(() => {
    const savedSet = new Set(favOrderIndex.keys());
    return [...restaurants]
      .filter((r) => !savedSet.has(r.id))
      .sort((a, b) => {
        if (a.is_open !== b.is_open) return a.is_open ? -1 : 1;
        return (b.rating_avg || 0) - (a.rating_avg || 0);
      })
      .slice(0, 4);
  }, [restaurants, favOrderIndex]);

  const showUndoBanner = (
    targetType: 'RESTAURANT' | 'MENU_ITEM',
    targetId: string,
    label: string,
    entry: FavouriteEntry
  ) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ targetType, targetId, label, entry });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 5000);
  };

  const toggleTargetFavourite = async (
    targetType: 'RESTAURANT' | 'MENU_ITEM',
    targetId: string,
    label: string,
    options?: { suppressUndo?: boolean }
  ) => {
    const toggleKey = `${targetType}:${targetId}`;
    if (togglingIds[toggleKey]) return;
    const existing = favs.find((f) => f.target_type === targetType && f.target_id === targetId);
    const wasSaved = Boolean(existing);

    setTogglingIds((prev) => ({ ...prev, [toggleKey]: true }));

    if (wasSaved) {
      setFavs((prev) => prev.filter((f) => !(f.target_type === targetType && f.target_id === targetId)));
      if (!options?.suppressUndo && existing) {
        showUndoBanner(targetType, targetId, label, existing);
      }
    } else {
      const optimisticEntry: FavouriteEntry = {
        id: `temp_${targetId}`,
        target_type: targetType,
        target_id: targetId,
        created_at: new Date().toISOString(),
      };
      setFavs((prev) => [optimisticEntry, ...prev]);
      if (undoToast?.targetId === targetId && undoToast?.targetType === targetType) {
        setUndoToast(null);
      }
    }

    try {
      const res = await apiClient.post<{ favourited: boolean }>('/api/v1/customers/favourites/toggle', {
        target_type: targetType,
        target_id: targetId,
      });
      const favourited = res.data?.favourited;
      if (favourited === false) {
        setFavs((prev) => prev.filter((f) => !(f.target_type === targetType && f.target_id === targetId)));
      } else if (favourited === true) {
        setFavs((prev) => {
          if (prev.some((f) => f.target_type === targetType && f.target_id === targetId)) return prev;
          return [
            {
              id: `fav_${targetId}`,
              target_type: targetType,
              target_id: targetId,
              created_at: new Date().toISOString(),
            },
            ...prev,
          ];
        });
      }
    } catch {
      if (wasSaved && existing) {
        setFavs((prev) => [existing, ...prev]);
        setUndoToast(null);
      } else {
        setFavs((prev) => prev.filter((f) => !(f.target_type === targetType && f.target_id === targetId)));
      }
    } finally {
      setTogglingIds((prev) => {
        const next = { ...prev };
        delete next[toggleKey];
        return next;
      });
    }
  };

  const handleToggleFavourite = async (restaurant: Restaurant, options?: { suppressUndo?: boolean }) => {
    await toggleTargetFavourite('RESTAURANT', restaurant.id, restaurant.name, options);
  };

  const handleToggleDishFavourite = async (dish: SavedMenuItem, options?: { suppressUndo?: boolean }) => {
    await toggleTargetFavourite('MENU_ITEM', dish.id, dish.name, options);
  };

  const handleQuickAddDish = (dish: SavedMenuItem) => {
    const hasCustom = (dish.variants?.length ?? 0) > 0 || (dish.addons?.length ?? 0) > 0;
    if (hasCustom) {
      navigate(`/restaurants/${dish.restaurant_id}`);
      return;
    }
    addItem(dish.restaurant_id, dish.restaurant_name || 'Restaurant', {
      menu_item_id: dish.id,
      variant_id: null,
      addon_ids: [],
      quantity: 1,
      instructions: null,
      name: dish.name,
      unit_price_minor: dish.price_minor,
    });
    navigate('/cart');
  };

  const hasActiveFilters = Boolean(searchQuery.trim() || openOnly || selectedCuisine || scope !== 'ALL');

  return (
    <div className="min-h-screen bg-surface-subtle">
      {/* Sticky Header Band */}
      <div className="sticky top-0 md:top-16 z-30 bg-surface/95 backdrop-blur-md border-b border-brand-light pt-[max(0.875rem,env(safe-area-inset-top))] md:pt-5 pb-3.5">
        <div className="max-w-5xl mx-auto px-4 md:px-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-[24px] sm:text-[28px] leading-tight font-bold text-brand-dark tracking-tight">
                  Saved Favourites
                </h1>
                {!loading && totalSavedCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-tint border border-brand-orange/25 font-label text-[11px] font-bold text-brand-orange tabular-nums">
                    <span
                      className="material-symbols-outlined text-[13px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      favorite
                    </span>
                    {totalSavedCount}
                  </span>
                )}
              </div>
              <p className="font-body text-[12px] sm:text-[13px] text-muted-text mt-0.5">
                {loading
                  ? 'Loading your saved kitchens & dishes…'
                  : totalSavedCount === 0
                    ? 'Your curated shortlist of go-to kitchens & dishes'
                    : [
                        favRests.length > 0
                          ? `${favRests.length} kitchen${favRests.length === 1 ? '' : 's'}${openFavCount > 0 ? ` (${openFavCount} open)` : ''}`
                          : null,
                        favDishes.length > 0
                          ? `${favDishes.length} dish${favDishes.length === 1 ? '' : 'es'}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadFavourites(true)}
                disabled={refreshing || loading}
                aria-label="Refresh saved favourites"
                className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:border-brand-orange/40 hover:text-brand-orange transition-colors disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-[19px] ${refreshing ? 'animate-spin' : ''}`}>
                  refresh
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/search')}
                className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:border-brand-orange/40 font-label text-[12px] font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-brand-orange">explore</span>
                Explore
              </button>
            </div>
          </div>

          {/* Search, Filter Chips & Sort (shown when user has any saved items) */}
          {!loading && totalSavedCount > 0 && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    search
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search saved kitchens, dishes, or cuisines"
                    className="w-full h-11 pl-10 pr-9 rounded-xl bg-surface-subtle border border-brand-light text-[13px] text-brand-dark placeholder:text-muted-text focus:bg-brand-white focus:border-brand-orange focus:ring-0 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full inline-flex items-center justify-center text-muted-text hover:text-brand-dark hover:bg-brand-light/60"
                    >
                      <span className="material-symbols-outlined text-[17px]">close</span>
                    </button>
                  )}
                </div>

                <label className="sr-only" htmlFor="fav-sort-select">
                  Sort favourites
                </label>
                <select
                  id="fav-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as FavouriteSort)}
                  className="h-11 rounded-xl bg-brand-white border border-brand-light pl-3 pr-8 text-[12px] font-label font-semibold text-brand-dark focus:border-brand-orange focus:ring-0 shrink-0"
                >
                  <option value="RECENT">Recent</option>
                  <option value="RATING">Top Rated</option>
                  <option value="FASTEST">Fastest</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setScope('ALL');
                    setOpenOnly(false);
                    setSelectedCuisine(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full font-label text-[12px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                    scope === 'ALL' && !openOnly && !selectedCuisine
                      ? 'bg-brand-dark text-brand-white shadow-sm'
                      : 'bg-brand-white text-muted-text border border-brand-light hover:border-brand-dark/30 hover:text-brand-dark'
                  }`}
                >
                  All
                  <span
                    className={`text-[10px] px-1.5 rounded-full tabular-nums ${
                      scope === 'ALL' && !openOnly && !selectedCuisine
                        ? 'bg-white/20 text-white'
                        : 'bg-surface-subtle text-muted-text'
                    }`}
                  >
                    {totalSavedCount}
                  </span>
                </button>

                {favRests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setScope(scope === 'RESTAURANTS' ? 'ALL' : 'RESTAURANTS')}
                    className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full font-label text-[12px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                      scope === 'RESTAURANTS'
                        ? 'bg-brand-dark text-brand-white shadow-sm'
                        : 'bg-brand-white text-muted-text border border-brand-light hover:border-brand-dark/30 hover:text-brand-dark'
                    }`}
                  >
                    Kitchens ({favRests.length})
                  </button>
                )}

                {favDishes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setScope(scope === 'DISHES' ? 'ALL' : 'DISHES')}
                    className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full font-label text-[12px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                      scope === 'DISHES'
                        ? 'bg-brand-dark text-brand-white shadow-sm'
                        : 'bg-brand-white text-muted-text border border-brand-light hover:border-brand-dark/30 hover:text-brand-dark'
                    }`}
                  >
                    Dishes ({favDishes.length})
                  </button>
                )}

                {favRests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOpenOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full font-label text-[12px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                      openOnly
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-brand-white text-muted-text border border-brand-light hover:border-emerald-300 hover:text-emerald-700'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${openOnly ? 'bg-white' : 'bg-emerald-500'}`} />
                    Open Now ({openFavCount})
                  </button>
                )}

                {topCuisines.map((cuisine) => {
                  const active = selectedCuisine === cuisine;
                  return (
                    <button
                      key={cuisine}
                      type="button"
                      onClick={() => setSelectedCuisine(active ? null : cuisine)}
                      className={`inline-flex items-center px-3.5 h-9 rounded-full font-label text-[12px] font-semibold whitespace-nowrap transition-all shrink-0 ${
                        active
                          ? 'bg-brand-orange text-white shadow-sm'
                          : 'bg-brand-white text-muted-text border border-brand-light hover:border-brand-orange/40 hover:text-brand-dark'
                      }`}
                    >
                      {cuisine}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-4 pb-10 flex flex-col gap-6">
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="bg-brand-white border border-brand-light rounded-2xl overflow-hidden shadow-sm animate-pulse"
              >
                <div className="h-40 bg-surface-muted/70" />
                <div className="p-4 flex flex-col gap-3">
                  <div className="space-y-1.5">
                    <div className="h-4 w-2/3 rounded bg-surface-subtle" />
                    <div className="h-3 w-1/2 rounded bg-surface-subtle" />
                  </div>
                  <div className="flex gap-1.5">
                    <div className="h-6 w-16 rounded-full bg-surface-subtle" />
                    <div className="h-6 w-20 rounded-full bg-surface-subtle" />
                  </div>
                  <div className="h-10 rounded-xl bg-surface-subtle" />
                </div>
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="bg-brand-white border border-red-200 rounded-2xl p-8 text-center shadow-sm flex flex-col items-center gap-3">
            <span className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">cloud_off</span>
            </span>
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">Couldn&apos;t load favourites</h2>
              <p className="font-body text-body-sm text-muted-text mt-1">{errorMsg}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadFavourites(false)}
              className="mt-1 px-6 min-h-[44px] rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-label-md font-bold shadow-sm transition-colors"
            >
              Try Again
            </button>
          </div>
        ) : totalSavedCount === 0 ? (
          <>
            {/* Compact Empty State Banner */}
            <section className="relative overflow-hidden bg-brand-white border border-brand-light rounded-2xl p-4 sm:p-5 shadow-sm">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-8 w-40 h-40 rounded-full bg-gradient-to-br from-[#FFE6DC]/75 to-transparent blur-2xl"
              />

              <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#FA2F01] to-[#FF6A3D] text-white inline-flex items-center justify-center shadow-[0_6px_14px_rgba(250,47,1,0.22)]">
                      <span
                        className="material-symbols-outlined text-[22px]"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        favorite
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <h2 className="font-display text-[16px] sm:text-[18px] leading-tight font-bold text-brand-dark">
                      Build your food shortlist
                    </h2>
                    <p className="font-body text-[12px] text-muted-text mt-0.5 leading-snug">
                      Tap the heart on any kitchen to jump straight to its menu anytime.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="inline-flex items-center justify-center gap-1 px-4 h-10 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-[12px] font-bold shadow-sm active:scale-[0.98] transition-all whitespace-nowrap"
                  >
                    <span>Discover</span>
                    <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/orders')}
                    className="inline-flex items-center justify-center gap-1 px-3.5 h-10 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light text-brand-dark font-label text-[12px] font-semibold transition-colors whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[15px] text-muted-text">receipt_long</span>
                    <span>Past Orders</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Quick-Save Discovery Shelf (lets user start saving in 1 tap!) */}
            {recommendedRestaurants.length > 0 && (
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <h3 className="font-label text-[11px] font-bold uppercase tracking-[0.12em] text-brand-dark">
                      Popular Kitchens to Save
                    </h3>
                    <p className="font-body text-[12px] text-muted-text mt-0.5">
                      Tap the heart to add any of these straight to your shortlist
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="font-label text-[12px] font-semibold text-brand-orange hover:underline inline-flex items-center gap-0.5 shrink-0"
                  >
                    See all
                    <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {recommendedRestaurants.map((r) => {
                    const thumb = r.logo_url || r.cover_url;
                    const busy = Boolean(togglingIds[`RESTAURANT:${r.id}`]);
                    return (
                      <div
                        key={r.id}
                        className="bg-brand-white border border-brand-light hover:border-brand-orange/35 rounded-2xl p-3 flex items-center gap-3 shadow-[0_1px_4px_rgba(36,35,31,0.04)] transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => navigate(`/restaurants/${r.id}`)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={r.name}
                              className="w-14 h-14 rounded-xl object-cover border border-brand-light/80 shrink-0 bg-surface-subtle"
                            />
                          ) : (
                            <span className="w-14 h-14 rounded-xl bg-orange-tint text-brand-orange border border-brand-orange/20 inline-flex items-center justify-center shrink-0">
                              <span className="material-symbols-outlined text-[24px]">restaurant</span>
                            </span>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <h4 className="font-headline text-[15px] font-bold text-brand-dark group-hover:text-brand-orange transition-colors truncate">
                                {r.name}
                              </h4>
                              {!r.is_open && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-label font-semibold bg-surface-subtle text-muted-text shrink-0">
                                  Closed
                                </span>
                              )}
                            </div>
                            <p className="font-body text-[12px] text-muted-text truncate mt-0.5">
                              {(r.cuisine_types ?? []).slice(0, 2).join(' · ') || r.city || 'Fresh local kitchen'}
                            </p>
                            <div className="flex items-center gap-2.5 mt-1 text-[11px] font-label">
                              {r.rating_avg > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-700 font-bold">
                                  <span
                                    className="material-symbols-outlined text-[13px] text-amber-500"
                                    style={{ fontVariationSettings: "'FILL' 1" }}
                                  >
                                    star
                                  </span>
                                  {r.rating_avg.toFixed(1)}
                                </span>
                              )}
                              {r.estimated_prep_minutes > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-muted-text">
                                  <span className="material-symbols-outlined text-[13px]">schedule</span>
                                  {r.estimated_prep_minutes} min
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleFavourite(r)}
                          aria-label={`Save ${r.name} to favourites`}
                          className="w-11 h-11 rounded-full bg-orange-tint hover:bg-brand-orange text-brand-orange hover:text-white border border-brand-orange/20 inline-flex items-center justify-center shrink-0 active:scale-95 transition-all disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[21px]">favorite</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : filteredFavs.length === 0 && filteredDishes.length === 0 ? (
          <div className="bg-brand-white border border-brand-light rounded-2xl p-8 text-center shadow-sm flex flex-col items-center gap-3">
            <span className="w-14 h-14 rounded-2xl bg-surface-subtle text-muted-text inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[28px]">filter_alt_off</span>
            </span>
            <div>
              <h2 className="font-headline text-headline-sm text-brand-dark">No saved items match</h2>
              <p className="font-body text-body-sm text-muted-text mt-1">
                Try clearing your search or filter chips to see all {totalSavedCount} saved items.
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setScope('ALL');
                  setOpenOnly(false);
                  setSelectedCuisine(null);
                }}
                className="mt-1 px-5 min-h-[44px] rounded-full bg-surface-subtle border border-brand-light hover:border-brand-dark font-label text-label-md text-brand-dark transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {filteredFavs.length > 0 && (
              <section className="flex flex-col gap-3">
                {filteredDishes.length > 0 && (
                  <h2 className="font-label text-[11px] font-bold uppercase tracking-[0.12em] text-muted-text px-1">
                    Saved Restaurants ({filteredFavs.length})
                  </h2>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredFavs.map((r) => {
                    const cover = r.cover_url || r.logo_url || null;
                    const logo = r.logo_url && r.logo_url !== r.cover_url ? r.logo_url : null;
                    const busy = Boolean(togglingIds[`RESTAURANT:${r.id}`]);
                    const cuisines = (r.cuisine_types ?? []).filter(Boolean);

                    return (
                      <article
                        key={r.id}
                        className="bg-brand-white border border-brand-light hover:border-brand-orange/40 rounded-2xl overflow-hidden shadow-[0_1px_4px_rgba(36,35,31,0.04)] hover:shadow-md transition-all flex flex-col"
                      >
                        {/* Visual Media Header */}
                        <div className="relative h-40 bg-gradient-to-br from-[#FFF1EB] via-[#FCE6DC] to-[#F4E7E0] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => navigate(`/restaurants/${r.id}`)}
                            aria-label={`Open ${r.name} menu`}
                            className="block w-full h-full text-left focus:outline-none"
                          >
                            {cover ? (
                              <img
                                src={cover}
                                alt={r.name}
                                className={`w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03] ${
                                  !r.is_open ? 'grayscale opacity-75' : ''
                                }`}
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-brand-orange/65">
                                <span className="material-symbols-outlined text-[40px]">restaurant</span>
                                <span className="font-label text-[11px] uppercase tracking-wider font-semibold">
                                  {cuisines[0] || 'Local Kitchen'}
                                </span>
                              </div>
                            )}
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
                          </button>

                          {/* Open / Closed Badge */}
                          <div className="absolute top-3 left-3 pointer-events-none">
                            {r.is_open ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-sm text-emerald-700 font-label text-[11px] font-bold shadow-sm">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Open
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-dark/85 backdrop-blur-sm text-white font-label text-[11px] font-semibold shadow-sm">
                                <span className="material-symbols-outlined text-[13px]">schedule</span>
                                Closed
                              </span>
                            )}
                          </div>

                          {/* Interactive Unsave Heart Button (44px touch target) */}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleFavourite(r);
                            }}
                            aria-label={`Remove ${r.name} from favourites`}
                            className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-3 h-9 rounded-full bg-white/95 hover:bg-white text-brand-orange shadow-md font-label text-[11px] font-bold active:scale-95 transition-all disabled:opacity-60"
                          >
                            <span
                              className="material-symbols-outlined text-[17px]"
                              style={{ fontVariationSettings: "'FILL' 1" }}
                            >
                              favorite
                            </span>
                            <span>Saved</span>
                          </button>

                          {/* Bottom Overlay Meta: Rating & Prep Time */}
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                            <div className="flex items-center gap-1.5">
                              {r.rating_avg > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-600 text-white font-label text-[11px] font-bold shadow-sm tabular-nums">
                                  <span
                                    className="material-symbols-outlined text-[13px]"
                                    style={{ fontVariationSettings: "'FILL' 1" }}
                                  >
                                    star
                                  </span>
                                  {r.rating_avg.toFixed(1)}
                                  {r.rating_count > 0 && (
                                    <span className="opacity-85 font-normal">({r.rating_count})</span>
                                  )}
                                </span>
                              )}
                              {r.estimated_prep_minutes > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/55 backdrop-blur-sm text-white font-label text-[11px] font-semibold tabular-nums">
                                  <span className="material-symbols-outlined text-[13px]">schedule</span>
                                  {r.estimated_prep_minutes} min
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Card Details */}
                        <div className="p-4 flex flex-col gap-3 flex-1">
                          <div className="flex items-start gap-2.5">
                            {logo && (
                              <img
                                src={logo}
                                alt=""
                                aria-hidden="true"
                                className="w-10 h-10 rounded-xl object-cover border border-brand-light shrink-0 bg-surface-subtle"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <h2 className="font-headline text-[16px] leading-snug font-bold text-brand-dark truncate">
                                {r.name}
                              </h2>
                              <p className="font-body text-[12px] text-muted-text truncate mt-0.5 inline-flex items-center gap-1 max-w-full">
                                <span className="material-symbols-outlined text-[14px] text-muted-text shrink-0">
                                  location_on
                                </span>
                                <span className="truncate">
                                  {[r.address_line1, r.city].filter(Boolean).join(', ') || 'Local delivery'}
                                </span>
                              </p>
                            </div>
                          </div>

                          {/* Cuisine Tags */}
                          {cuisines.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {cuisines.slice(0, 3).map((c) => (
                                <span
                                  key={c}
                                  className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-brand-light/80 font-label text-[11px] text-muted-text"
                                >
                                  {c}
                                </span>
                              ))}
                              {cuisines.length > 3 && (
                                <span className="font-label text-[11px] text-muted-text px-1">
                                  +{cuisines.length - 3}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Footer Row */}
                          <div className="mt-auto pt-3 border-t border-brand-light/70 flex items-center justify-between gap-3">
                            <span className="font-body text-[12px] text-muted-text tabular-nums">
                              {r.min_order_minor > 0 ? `Min ${formatMoney(r.min_order_minor)}` : 'No min order'}
                            </span>
                            <button
                              type="button"
                              onClick={() => navigate(`/restaurants/${r.id}`)}
                              className="inline-flex items-center justify-center gap-1 px-4 min-h-[40px] rounded-xl bg-brand-orange hover:bg-orange-hover text-white font-label text-[12px] font-bold shadow-sm active:scale-[0.98] transition-all"
                            >
                              <span>View Menu</span>
                              <span className="material-symbols-outlined text-[15px]">arrow_forward</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Saved Food Items Section */}
            {filteredDishes.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="font-label text-[11px] font-bold uppercase tracking-[0.12em] text-muted-text px-1">
                  Saved Dishes ({filteredDishes.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredDishes.map((dish) => {
                    const busy = Boolean(togglingIds[`MENU_ITEM:${dish.id}`]);
                    return (
                      <article
                        key={dish.id}
                        className="bg-brand-white border border-brand-light hover:border-brand-orange/35 rounded-2xl p-3.5 shadow-[0_1px_4px_rgba(36,35,31,0.04)] flex items-center gap-3.5 transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => navigate(`/restaurants/${dish.restaurant_id}`)}
                          className="w-20 h-20 rounded-xl overflow-hidden bg-surface-subtle border border-brand-light/80 shrink-0 flex items-center justify-center"
                        >
                          {dish.image_url ? (
                            <img src={dish.image_url} alt={dish.name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="material-symbols-outlined text-[28px] text-muted-text">
                              lunch_dining
                            </span>
                          )}
                        </button>

                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                aria-label={dish.is_veg ? 'Veg' : 'Non-Veg'}
                                className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-sm border shrink-0 ${
                                  dish.is_veg ? 'border-success' : 'border-error'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    dish.is_veg ? 'bg-success' : 'bg-error'
                                  }`}
                                />
                              </span>
                              <button
                                type="button"
                                onClick={() => navigate(`/restaurants/${dish.restaurant_id}`)}
                                className="font-body text-[11px] text-muted-text hover:text-brand-orange truncate"
                              >
                                {dish.restaurant_name || 'Restaurant'}
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleDishFavourite(dish)}
                              aria-label={`Remove ${dish.name} from saved dishes`}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-tint border border-brand-orange/30 text-brand-orange font-label text-[11px] font-bold shrink-0 active:scale-95 transition-all disabled:opacity-60"
                            >
                              <span
                                className="material-symbols-outlined text-[13px]"
                                style={{ fontVariationSettings: "'FILL' 1" }}
                              >
                                favorite
                              </span>
                              <span>Saved</span>
                            </button>
                          </div>

                          <h3 className="font-headline text-[15px] leading-snug font-bold text-brand-dark truncate">
                            {dish.name}
                          </h3>

                          <div className="flex items-center justify-between gap-2 mt-1">
                            <span className="font-display text-[15px] font-bold text-brand-dark tabular-nums">
                              {formatMoney(dish.price_minor)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleQuickAddDish(dish)}
                              className="inline-flex items-center gap-1 px-3.5 h-8 rounded-lg bg-brand-orange hover:bg-orange-hover text-white font-label text-[11px] font-bold shadow-xs active:scale-95 transition-all"
                            >
                              <span className="material-symbols-outlined text-[14px]">add_shopping_cart</span>
                              <span>Order</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Undo Unsave Toast (positioned safely above mobile bottom navigation) */}
      {undoToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-4 sm:left-auto sm:right-6 sm:w-auto sm:min-w-[320px] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-6 z-50"
        >
          <div className="bg-brand-dark text-brand-white rounded-2xl px-4 py-3 shadow-xl border border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="material-symbols-outlined text-[19px] text-brand-orange shrink-0">
                heart_broken
              </span>
              <span className="font-body text-[13px] truncate">
                Removed <strong className="font-semibold">{undoToast.label}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const { targetType, targetId, label } = undoToast;
                setUndoToast(null);
                void toggleTargetFavourite(targetType, targetId, label, { suppressUndo: true });
              }}
              className="px-3 py-1.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-[12px] font-bold shrink-0 transition-colors"
            >
              Undo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const PaymentsHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ALL' | 'PAID' | 'PENDING' | 'CANCELLED' | 'FAILED' | 'REFUNDS'>('ALL');

  useEffect(() => {
    setLoading(true);
    apiClient
      .get<PaymentRecord[]>('/api/v1/payments')
      .then((r) => setPayments(r.data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const paidTotalMinor = payments
    .filter((p) => p.status === 'PAID')
    .reduce((acc, p) => acc + (p.amount_minor || 0), 0);
  const pendingTotalMinor = payments
    .filter((p) => p.status === 'PENDING')
    .reduce((acc, p) => acc + (p.amount_minor || 0), 0);
  const refundsList = payments.filter((p) => p.status === 'REFUNDED' || p.status === 'PARTIALLY_REFUNDED');
  const refundsTotalMinor = refundsList.reduce((acc, p) => acc + (p.amount_minor || 0), 0);

  const filtered = payments.filter((p) => {
    if (tab === 'ALL') return true;
    if (tab === 'REFUNDS') return p.status === 'REFUNDED' || p.status === 'PARTIALLY_REFUNDED';
    return p.status === tab;
  });

  const formatMethod = (m: string) => {
    const upper = (m || '').toUpperCase();
    if (upper.includes('CASH')) return { label: 'Cash on Delivery', icon: 'payments' };
    if (upper.includes('UPI')) return { label: 'Direct UPI', icon: 'qr_code_2' };
    if (upper.includes('CARD')) return { label: 'Online Card', icon: 'credit_card' };
    return { label: m.replace(/_/g, ' ') || 'Online Payment', icon: 'account_balance_wallet' };
  };

  const statusBadge = (s: string) => {
    switch ((s || '').toUpperCase()) {
      case 'PAID':
        return { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      case 'PENDING':
        return { label: 'Pending', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
      case 'CANCELLED':
        return { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
      case 'FAILED':
        return { label: 'Failed', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
      case 'REFUNDED':
        return { label: 'Refunded', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
      case 'PARTIALLY_REFUNDED':
        return { label: 'Partial Refund', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
      default:
        return { label: s || 'Unknown', cls: 'bg-surface-subtle text-muted-text border-brand-light' };
    }
  };

  const tabs: Array<{ key: typeof tab; label: string; count: number }> = [
    { key: 'ALL', label: 'All', count: payments.length },
    { key: 'PAID', label: 'Paid', count: payments.filter((p) => p.status === 'PAID').length },
    { key: 'PENDING', label: 'Pending', count: payments.filter((p) => p.status === 'PENDING').length },
    { key: 'CANCELLED', label: 'Cancelled', count: payments.filter((p) => p.status === 'CANCELLED').length },
    { key: 'FAILED', label: 'Failed', count: payments.filter((p) => p.status === 'FAILED').length },
    { key: 'REFUNDS', label: 'Refunds', count: refundsList.length },
  ];

  const shortRef = (id: string) => (id && id.length > 10 ? `#${id.slice(-8).toUpperCase()}` : id || '—');

  return (
    <div className="min-h-screen bg-surface-subtle pb-12">
      <div className="max-w-3xl mx-auto px-4 md:px-6 pt-5 flex flex-col gap-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/profile')}
            aria-label="Back to profile"
            className="w-10 h-10 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:bg-surface-subtle inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-headline text-headline-md text-brand-dark">Payments &amp; Refunds</h1>
            <p className="font-body text-xs text-muted-text">
              View your order payment history, pending transactions, and refund status.
            </p>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-brand-white rounded-2xl border border-brand-light p-4 shadow-sm">
            <div className="text-[11px] font-label text-muted-text uppercase tracking-wide">Total Paid</div>
            <div className="font-headline text-lg md:text-xl font-bold text-brand-dark tabular-nums mt-1">
              {formatMoney(paidTotalMinor)}
            </div>
          </div>
          <div className="bg-brand-white rounded-2xl border border-brand-light p-4 shadow-sm">
            <div className="text-[11px] font-label text-muted-text uppercase tracking-wide">Pending</div>
            <div className="font-headline text-lg md:text-xl font-bold text-amber-700 tabular-nums mt-1">
              {formatMoney(pendingTotalMinor)}
            </div>
          </div>
          <div className="bg-brand-white rounded-2xl border border-brand-light p-4 shadow-sm">
            <div className="text-[11px] font-label text-muted-text uppercase tracking-wide">Refunds</div>
            <div className="font-headline text-lg md:text-xl font-bold text-purple-700 tabular-nums mt-1">
              {formatMoney(refundsTotalMinor)}
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-4 py-2 rounded-full font-label text-xs whitespace-nowrap transition-colors border ${
                  active
                    ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                    : 'bg-brand-white text-brand-dark border-brand-light hover:bg-surface-subtle'
                }`}
              >
                {t.label} <span className={active ? 'opacity-90' : 'text-muted-text'}>({t.count})</span>
              </button>
            );
          })}
        </div>

        {/* Transactions List */}
        {loading ? (
          <div className="bg-brand-white rounded-2xl border border-brand-light p-10 text-center text-sm text-muted-text">
            Loading transactions...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-brand-white rounded-2xl border border-brand-light p-10 text-center flex flex-col items-center gap-2">
            <span className="w-12 h-12 rounded-full bg-surface-subtle text-muted-text inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">
                {tab === 'REFUNDS' ? 'currency_exchange' : 'receipt_long'}
              </span>
            </span>
            <div className="font-headline text-base text-brand-dark font-bold mt-1">
              {tab === 'REFUNDS' ? 'No refunds yet' : 'No transactions found'}
            </div>
            <p className="text-xs text-muted-text max-w-xs">
              {tab === 'REFUNDS'
                ? 'When an order is refunded, the refund status and details will appear here.'
                : 'Transactions matching this filter will appear here once placed.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filtered.map((p) => {
              const method = formatMethod(p.method);
              const badge = statusBadge(p.status);
              const dateStr = p.created_at
                ? new Date(p.created_at).toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : '';

              return (
                <div
                  key={p.id}
                  onClick={() => navigate(`/orders/${p.order_id}/track`)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') navigate(`/orders/${p.order_id}/track`);
                  }}
                  className="bg-brand-white rounded-2xl border border-brand-light p-4 shadow-sm hover:border-brand-orange/60 transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-11 h-11 rounded-xl bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[22px]">{method.icon}</span>
                    </span>
                    <div className="min-w-0">
                      <div className="font-label text-sm font-bold text-brand-dark truncate">{method.label}</div>
                      <div className="font-body text-xs text-muted-text truncate mt-0.5">
                        Order {shortRef(p.order_id)}
                        {dateStr ? ` · ${dateStr}` : ''}
                      </div>
                      <div className="font-mono text-[10px] text-muted-text/80 mt-0.5 truncate">
                        Ref: {shortRef(p.id)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="font-headline text-base font-bold text-brand-dark tabular-nums">
                      {formatMoney(p.amount_minor)}
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-[11px] font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Billing Help Footer */}
        <div className="bg-brand-white rounded-2xl border border-brand-light p-4 flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-surface-subtle text-brand-dark inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[19px]">support_agent</span>
            </span>
            <div className="min-w-0">
              <div className="font-label text-xs font-bold text-brand-dark">Need help with a payment or refund?</div>
              <div className="text-[11px] text-muted-text truncate">
                Refunds typically settle within 5–7 business days to your original payment method.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/support')}
            className="px-3.5 py-2 rounded-full border border-brand-orange text-brand-orange font-label text-xs hover:bg-brand-orange/5 shrink-0 transition-colors"
          >
            Get Help
          </button>
        </div>
      </div>
    </div>
  );
};

export const NotificationsPage: React.FC = () => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const load = () => apiClient.get<NotificationItem[]>('/api/v1/notifications').then((r) => setItems(r.data ?? []));
  useEffect(() => { void load(); }, []);

  return (
    <div className="max-w-4xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Notifications</h1>
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-md flex flex-col gap-3">
        {items.length === 0 ? <p className="text-muted-text">No notifications.</p> : items.map((n) => (
          <div key={n.id} className="flex justify-between items-center py-3 border-b border-brand-light">
            <div>
              <div className="font-label text-label-lg text-brand-dark">{n.title}</div>
              <div className="font-body text-body-sm text-muted-text">{n.body}</div>
            </div>
            {!n.is_read && (
              <button type="button" onClick={() => void apiClient.post(`/api/v1/notifications/${n.id}/read`).then(load)} className="px-3 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
                Mark Read
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

const SUPPORT_TOPICS = [
  { label: 'Order Issue', icon: 'receipt_long', subject: 'Issue with my order', requiresOrder: true },
  { label: 'Payment & Refund', icon: 'payments', subject: 'Payment or refund inquiry', requiresOrder: true },
  { label: 'Delivery Delay', icon: 'two_wheeler', subject: 'Order delivery delay', requiresOrder: true },
  { label: 'Account & Login', icon: 'person', subject: 'Account or login help', requiresOrder: false },
  { label: 'Food Quality', icon: 'restaurant', subject: 'Food quality or missing item', requiresOrder: true },
  { label: 'Other', icon: 'help', subject: 'General support request', requiresOrder: false },
];

const SUPPORT_FAQS = [
  {
    q: 'How long do refunds take?',
    a: 'Once a refund is processed, it typically reflects in your original payment method within 5–7 business days. Cash on Delivery orders cancelled before delivery are marked as Cancelled with no charge.',
  },
  {
    q: 'How can I cancel my order?',
    a: 'Open the order from My Orders and tap Cancel Order before the restaurant starts preparing your food.',
  },
  {
    q: 'Why is my order taking longer than expected?',
    a: 'Restaurants may adjust preparation times during peak hours. You can track live updates and your rider’s location from the order tracking page.',
  },
  {
    q: 'How do I enable or manage phone notifications?',
    a: 'Go to Profile → Edit Profile & Privacy to toggle Order, Payment, and Promotional notifications anytime.',
  },
];

export const SupportPage: React.FC = () => {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTopic, setSelectedTopic] = useState<string>('');
  const [orderId, setOrderId] = useState('');
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const showOrderPicker =
    SUPPORT_TOPICS.find((t) => t.label === selectedTopic)?.requiresOrder ??
    /order|payment|refund|delivery|food|quality/i.test(subject);

  const load = () => {
    setLoading(true);
    return apiClient
      .get<SupportTicket[]>('/api/v1/support/tickets')
      .then((r) => setTickets(r.data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    void load();
    apiClient
      .get<Order[]>('/api/v1/orders')
      .then((r) => setOrders(r.data ?? []))
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      await apiClient.post('/api/v1/support/tickets', {
        subject: subject.trim(),
        message: message.trim(),
        order_id: showOrderPicker && orderId ? orderId : undefined,
      });
      setSubject('');
      setMessage('');
      setOrderId('');
      setOrderPickerOpen(false);
      setSelectedTopic('');
      setSuccessMsg('Your support ticket has been submitted. Our team will get back to you soon.');
      await load();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const ticketBadge = (status: string) => {
    switch ((status || '').toUpperCase()) {
      case 'RESOLVED':
      case 'CLOSED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'IN_PROGRESS':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-brand-orange/10 text-brand-orange border-brand-orange/25';
    }
  };

  return (
    <div className="min-h-screen bg-surface-subtle pb-12">
      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-5 flex flex-col gap-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/profile')}
            aria-label="Back to profile"
            className="w-10 h-10 rounded-full bg-brand-white border border-brand-light text-brand-dark hover:bg-surface-subtle inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>
          <div>
            <h1 className="font-headline text-headline-md text-brand-dark">Support &amp; Help</h1>
            <p className="font-body text-xs text-muted-text">
              Get help with orders, payments, refunds, or your DECuise account.
            </p>
          </div>
        </div>

        {/* Quick Help Shortcuts */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {SUPPORT_TOPICS.map((topic) => (
            <button
              key={topic.label}
              type="button"
              onClick={() => {
                setSelectedTopic(topic.label);
                setSubject(topic.subject);
                if (!topic.requiresOrder) setOrderId('');
                document.getElementById('support-subject')?.focus();
              }}
              className={`bg-brand-white rounded-2xl border p-3.5 flex flex-col items-center text-center gap-1.5 transition-colors shadow-sm ${
                selectedTopic === topic.label || subject === topic.subject
                  ? 'border-brand-orange bg-brand-orange/5'
                  : 'border-brand-light hover:border-brand-orange/60'
              }`}
            >
              <span className="w-9 h-9 rounded-full bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[19px]">{topic.icon}</span>
              </span>
              <span className="font-label text-xs text-brand-dark leading-tight">{topic.label}</span>
            </button>
          ))}
        </div>

        {/* Main Grid: Tickets + Submit Form */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* My Tickets */}
          <section className="lg:col-span-3 bg-brand-white border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-brand-light/70">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-brand-orange">confirmation_number</span>
                <h2 className="font-headline text-headline-sm text-brand-dark">My Tickets</h2>
              </div>
              <button
                type="button"
                onClick={() => void load()}
                className="font-label text-xs text-brand-orange hover:underline"
              >
                Refresh
              </button>
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-muted-text">Loading tickets...</div>
            ) : tickets.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center gap-2">
                <span className="w-12 h-12 rounded-full bg-surface-subtle text-muted-text inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[24px]">support_agent</span>
                </span>
                <div className="font-headline text-sm font-bold text-brand-dark mt-1">No support tickets yet</div>
                <p className="font-body text-xs text-muted-text max-w-xs">
                  Select a quick topic above or submit a request and we’ll track it right here.
                </p>
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-brand-light/70 mt-1">
                {tickets.map((t) => {
                  const dateStr = t.created_at
                    ? new Date(t.created_at).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                      })
                    : '';
                  return (
                    <div key={t.id} className="py-4 first:pt-3 last:pb-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-label text-sm font-bold text-brand-dark break-words">{t.subject}</div>
                          {dateStr && <div className="text-[11px] text-muted-text mt-0.5">{dateStr}</div>}
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase shrink-0 ${ticketBadge(
                            t.status
                          )}`}
                        >
                          {t.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="font-body text-xs text-muted-text mt-2 leading-relaxed break-words">{t.message}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Submit a Request */}
          <form
            onSubmit={submit}
            className="lg:col-span-2 bg-brand-white border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm flex flex-col gap-4 h-fit"
          >
            <div className="flex items-center gap-2 pb-2 border-b border-brand-light/70">
              <span className="material-symbols-outlined text-[20px] text-brand-orange">edit_note</span>
              <h2 className="font-headline text-headline-sm text-brand-dark">Submit a Request</h2>
            </div>

            <div>
              <label htmlFor="support-subject" className="block font-label text-xs text-brand-dark mb-1.5">
                Subject
              </label>
              <input
                id="support-subject"
                placeholder="Brief summary of your issue"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
                maxLength={120}
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:border-brand-orange focus:bg-brand-white focus:outline-none transition-colors"
              />
            </div>

            {showOrderPicker && (
              <div className="relative">
                <label className="block font-label text-xs text-brand-dark mb-1.5">
                  Select Order
                </label>
                {orders.length === 0 ? (
                  <div className="rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-xs text-muted-text">
                    No recent orders found.
                  </div>
                ) : (
                  (() => {
                    const selectedOrder = orders.find((o) => o.id === orderId);
                    const orderBadge = (st: string) => {
                      if (st === 'DELIVERED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
                      if (st === 'CANCELLED') return 'bg-slate-100 text-slate-600 border-slate-200';
                      return 'bg-brand-orange/10 text-brand-orange border-brand-orange/25';
                    };
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => setOrderPickerOpen((prev) => !prev)}
                          className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors flex items-center justify-between gap-2 ${
                            orderPickerOpen
                              ? 'border-brand-orange bg-brand-white ring-2 ring-brand-orange/15'
                              : 'border-brand-light bg-surface-subtle hover:border-brand-orange/60'
                          }`}
                        >
                          {selectedOrder ? (
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-label text-xs font-bold text-brand-dark truncate">
                                  {selectedOrder.restaurant_name || 'Restaurant'}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full border font-label text-[10px] font-semibold shrink-0 ${orderBadge(
                                    selectedOrder.status
                                  )}`}
                                >
                                  {selectedOrder.status.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <div className="text-[11px] text-muted-text mt-0.5 truncate tabular-nums">
                                {selectedOrder.order_number || selectedOrder.id.slice(-8).toUpperCase()} ·{' '}
                                {formatMoney(selectedOrder.total_minor)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-sm text-muted-text">Choose an order (optional)</span>
                          )}
                          <span
                            className={`material-symbols-outlined text-[20px] text-muted-text shrink-0 transition-transform ${
                              orderPickerOpen ? 'rotate-180' : ''
                            }`}
                          >
                            expand_more
                          </span>
                        </button>

                        {orderPickerOpen && (
                          <div className="absolute left-0 right-0 z-30 mt-2 rounded-2xl border border-brand-light bg-brand-white shadow-xl overflow-hidden">
                            <div className="max-h-64 overflow-y-auto divide-y divide-brand-light/60">
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderId('');
                                  setOrderPickerOpen(false);
                                }}
                                className="w-full px-3.5 py-2.5 text-left text-xs font-label text-muted-text hover:bg-surface-subtle flex items-center justify-between"
                              >
                                <span>No specific order</span>
                                {!orderId && (
                                  <span className="material-symbols-outlined text-[16px] text-brand-orange">check</span>
                                )}
                              </button>
                              {orders.map((o) => {
                                const isSel = o.id === orderId;
                                const dt = o.created_at
                                  ? new Date(o.created_at).toLocaleDateString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                    })
                                  : '';
                                return (
                                  <button
                                    key={o.id}
                                    type="button"
                                    onClick={() => {
                                      setOrderId(o.id);
                                      setOrderPickerOpen(false);
                                    }}
                                    className={`w-full px-3.5 py-3 text-left transition-colors flex items-center justify-between gap-2 ${
                                      isSel ? 'bg-brand-orange/5' : 'hover:bg-surface-subtle'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-label text-xs font-bold text-brand-dark truncate">
                                        {o.restaurant_name || 'Restaurant'}
                                      </div>
                                      <div className="text-[11px] text-muted-text mt-0.5 truncate">
                                        {o.order_number || o.id.slice(-8).toUpperCase()}
                                        {dt ? ` · ${dt}` : ''}
                                      </div>
                                    </div>
                                    <div className="flex flex-col items-end gap-1 shrink-0">
                                      <span className="font-label text-xs font-bold text-brand-dark tabular-nums">
                                        {formatMoney(o.total_minor)}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded-full border font-label text-[10px] font-semibold ${orderBadge(
                                          o.status
                                        )}`}
                                      >
                                        {o.status.replace(/_/g, ' ')}
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
            )}

            <div>
              <label htmlFor="support-message" className="block font-label text-xs text-brand-dark mb-1.5">
                Describe your issue
              </label>
              <textarea
                id="support-message"
                rows={4}
                placeholder="Share order number, payment details, or what went wrong..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                maxLength={1000}
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:border-brand-orange focus:bg-brand-white focus:outline-none transition-colors resize-none"
              />
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-error/30 bg-error/10 px-3.5 py-2.5 text-xs text-error">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                {successMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-sm shadow-sm transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">send</span>
              <span>{submitting ? 'Submitting...' : 'Submit Ticket'}</span>
            </button>
          </form>
        </div>

        {/* Frequently Asked Questions */}
        <section className="bg-brand-white border border-brand-light rounded-2xl overflow-hidden shadow-sm">
          <div className="px-5 md:px-6 py-4 border-b border-brand-light/70 flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-brand-orange">quiz</span>
            <h2 className="font-headline text-headline-sm text-brand-dark">Frequently Asked Questions</h2>
          </div>
          <div className="divide-y divide-brand-light/70">
            {SUPPORT_FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 md:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors"
                  >
                    <span className="font-label text-sm text-brand-dark">{faq.q}</span>
                    <span
                      className={`material-symbols-outlined text-[20px] text-muted-text transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    >
                      expand_more
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-5 md:px-6 pb-4 font-body text-xs text-muted-text leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Quick Links Footer */}
        <div className="flex flex-wrap gap-2.5 justify-center">
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className="px-4 py-2 rounded-full bg-brand-white border border-brand-light font-label text-xs text-brand-dark hover:border-brand-orange/60 transition-colors"
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => navigate('/payments')}
            className="px-4 py-2 rounded-full bg-brand-white border border-brand-light font-label text-xs text-brand-dark hover:border-brand-orange/60 transition-colors"
          >
            Payments &amp; Refunds
          </button>
          <a
            href="/privacy.html"
            className="px-4 py-2 rounded-full bg-brand-white border border-brand-light font-label text-xs text-brand-dark hover:border-brand-orange/60 transition-colors"
          >
            Privacy Policy
          </a>
        </div>
      </div>
    </div>
  );
};
