import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NotificationItem, Order, PaymentRecord, Restaurant, SupportTicket, UserAddress } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useAuth } from '../context/AuthContext';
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

  const quickActions = [
    { label: 'Saved Address', icon: 'location_on', to: '/addresses' },
    { label: 'Payment Modes', icon: 'credit_card', to: '/payments' },
    { label: 'My Orders', icon: 'receipt_long', to: '/orders' },
    { label: 'Notifications', icon: 'notifications', to: '/notifications' },
  ];

  const menuItems = [
    { label: 'Edit Profile & Privacy', icon: 'person', action: () => navigate('/profile/edit') },
    { label: 'Favourites', icon: 'favorite', action: () => navigate('/favourites') },
    { label: 'Saved Addresses', icon: 'home', action: () => navigate('/addresses') },
    { label: 'Payments & Refunds', icon: 'account_balance_wallet', action: () => navigate('/payments') },
    { label: 'Help & Support', icon: 'support_agent', action: () => navigate('/support') },
  ];

  return (
    <div className="min-h-screen bg-surface-subtle pb-10">
      <div className="max-w-2xl mx-auto">
        {/* Top Warm Brand Header */}
        <section className="relative overflow-hidden bg-gradient-to-br from-brand-orange via-[#C94A22] to-brand-purple px-gutter-md md:px-6 pt-4 pb-12 text-brand-white md:rounded-b-3xl">
          <div className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 rounded-full bg-brand-yellow/20 blur-2xl" />
          <div className="pointer-events-none absolute -left-8 bottom-0 w-36 h-36 rounded-full bg-brand-white/10 blur-xl" />

          {/* Top Bar */}
          <div className="relative flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="inline-flex items-center justify-center w-9 h-9 -ml-1.5 rounded-full bg-white/15 hover:bg-white/25 text-brand-white transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">arrow_back</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/support')}
                className="px-3.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-brand-orange font-label text-label-sm shadow-sm transition-colors"
              >
                Help
              </button>
              <button
                type="button"
                onClick={() => navigate('/profile/edit')}
                aria-label="Edit profile"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-brand-white transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">edit</span>
              </button>
            </div>
          </div>

          {/* User Identity */}
          <div className="relative flex flex-col gap-0.5">
            <h1 className="font-display text-[26px] leading-[32px] font-bold tracking-tight">
              {user?.full_name || 'decuIse Member'}
            </h1>
            <p className="font-body text-body-sm text-white/90">
              {[user?.phone, user?.email].filter(Boolean).join(' • ') || 'Complete your profile details'}
            </p>
          </div>
        </section>

        <div className="px-gutter-md md:px-6 -mt-6 relative z-10 flex flex-col gap-4">
          {/* 4 Quick Action Tiles */}
          <section className="grid grid-cols-4 gap-2">
            {quickActions.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.to)}
                className="bg-brand-white border border-brand-light rounded-2xl p-3 flex flex-col items-center justify-center gap-1.5 text-center shadow-sm hover:border-brand-orange/50 active:scale-[0.98] transition-all"
              >
                <span className="w-9 h-9 rounded-full bg-orange-tint text-brand-orange inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                </span>
                <span className="font-label text-[11px] leading-tight text-brand-dark line-clamp-2">
                  {item.label}
                </span>
              </button>
            ))}
          </section>

          {/* Account Menu List */}
          <section className="bg-brand-white border border-brand-light rounded-2xl overflow-hidden shadow-sm divide-y divide-brand-light">
            {menuItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-surface-subtle transition-colors"
              >
                <span className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px] text-brand-dark/80">{item.icon}</span>
                  <span className="font-label text-label-lg text-brand-dark font-medium">{item.label}</span>
                </span>
                <span className="material-symbols-outlined text-[20px] text-muted-text">chevron_right</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => void logout().then(() => navigate('/login'))}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-error/5 transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[20px] text-error">logout</span>
                <span className="font-label text-label-lg text-error font-medium">Sign Out</span>
              </span>
              <span className="material-symbols-outlined text-[20px] text-error/60">chevron_right</span>
            </button>
          </section>

          {/* Active Orders */}
          {activeOrders.length > 0 && (
            <section className="flex flex-col gap-2.5 pt-1">
              <h2 className="font-label text-label-sm uppercase tracking-wider text-muted-text px-1">
                Active Orders
              </h2>
              {activeOrders.map((o) => (
                <div
                  key={o.id}
                  className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-headline text-title-md text-brand-dark">
                        {o.restaurant_name || 'Restaurant Order'}
                      </div>
                      <div className="font-mono text-mono-sm text-muted-text mt-0.5">{o.order_number}</div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm shrink-0">
                      {o.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => navigate('/support')}
                      className="py-2.5 rounded-xl bg-orange-tint text-brand-orange font-label text-label-md hover:bg-brand-orange/15 transition-colors"
                    >
                      Help
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/orders/${o.id}/track`)}
                      className="py-2.5 rounded-xl bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover transition-colors"
                    >
                      Track Order
                    </button>
                  </div>
                  <div className="font-body text-body-sm text-muted-text tabular-nums">
                    Total: <strong className="text-brand-dark">{formatMoney(o.total_minor)}</strong>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Past Orders */}
          <section className="flex flex-col gap-2.5 pt-1">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-label text-label-sm uppercase tracking-wider text-muted-text">
                Past Orders
              </h2>
              {pastOrders.length > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/orders')}
                  className="font-label text-label-sm text-brand-orange hover:underline"
                >
                  View More Orders
                </button>
              )}
            </div>

            {loadingOrders ? (
              <div className="bg-brand-white border border-brand-light rounded-2xl p-6 text-center font-body text-body-sm text-muted-text">
                Loading your orders...
              </div>
            ) : pastOrders.length === 0 ? (
              <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-headline text-title-md text-brand-dark">You haven&apos;t ordered yet</h3>
                    <p className="font-body text-body-sm text-muted-text mt-0.5">
                      Fresh meals from local kitchens delivered fast to your doorstep.
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-purple-tint text-brand-purple inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[26px]">restaurant</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-full py-3 rounded-xl bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-lg inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Explore decuIse</span>
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            ) : (
              pastOrders.slice(0, 3).map((o) => (
                <div
                  key={o.id}
                  className="bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-headline text-title-md text-brand-dark">
                        {o.restaurant_name || 'Restaurant Order'}
                      </div>
                      <div className="font-mono text-mono-sm text-muted-text mt-0.5">{o.order_number}</div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                        o.status === 'DELIVERED'
                          ? 'bg-success/10 text-success'
                          : 'bg-surface-subtle text-muted-text'
                      }`}
                    >
                      {o.status === 'DELIVERED' ? 'Delivered' : o.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-brand-light">
                    <span className="font-body text-body-sm text-muted-text tabular-nums">
                      Bill Total: <strong className="text-brand-dark">{formatMoney(o.total_minor)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/restaurants/${o.restaurant_id}`)}
                      className="px-4 py-1.5 rounded-xl bg-orange-tint text-on-orange-tint font-label text-label-sm hover:bg-brand-orange hover:text-white transition-colors"
                    >
                      Reorder
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <p className="text-center font-label text-label-sm text-muted-text pt-2">
            decuIse App • Version 1.0.0
          </p>
        </div>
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

export const FavouritesPage: React.FC = () => {
  const navigate = useNavigate();
  const [favs, setFavs] = useState<Array<{ id: string; target_type: string; target_id: string }>>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);

  useEffect(() => {
    Promise.all([
      apiClient.get<Array<{ id: string; target_type: string; target_id: string }>>('/api/v1/customers/favourites'),
      apiClient.get<Restaurant[]>('/api/v1/restaurants'),
    ]).then(([fRes, rRes]) => {
      setFavs(fRes.data ?? []);
      setRestaurants(rRes.data ?? []);
    });
  }, []);

  const favRests = restaurants.filter((r) => favs.some((f) => f.target_type === 'RESTAURANT' && f.target_id === r.id));

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Saved Favourites</h1>
      {favRests.length === 0 ? (
        <div className="bg-surface-subtle border border-brand-light rounded-xl p-10 text-center">
          <p className="font-headline text-headline-sm text-brand-dark">No saved restaurants yet</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="mt-4 px-5 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md"
          >
            Discover Restaurants
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          {favRests.map((r) => (
            <div key={r.id} onClick={() => navigate(`/restaurants/${r.id}`)} className="cursor-pointer bg-surface border border-brand-light rounded-xl p-gutter-md hover:border-brand-dark">
              <h2 className="font-headline text-headline-sm text-brand-dark">{r.name}</h2>
              <p className="font-body text-body-sm text-muted-text mt-1">{r.cuisine_types.join(' • ')}</p>
            </div>
          ))}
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
