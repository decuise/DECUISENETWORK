import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NotificationItem, Order, PaymentRecord, Restaurant, SupportTicket, UserAddress } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useAuth } from '../context/AuthContext';
import { DetectedLocation, useLocationContext } from '../context/LocationContext';

export const ProfilePage: React.FC = () => {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [marketing, setMarketing] = useState(false);
  const [dataSharing, setDataSharing] = useState(false);
  const [saved, setSaved] = useState('');
  const [saving, setSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  useEffect(() => {
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
  }, [user]);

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved('');
    try {
      await apiClient.put('/api/v1/auth/profile', {
        full_name: fullName.trim(),
        phone: phone.trim(),
        marketing_opt_in: marketing,
        data_sharing_opt_in: dataSharing,
      });
      await refreshUser();
      setSaved('Profile updated successfully.');
      setTimeout(() => {
        setEditOpen(false);
        setSaved('');
      }, 600);
    } finally {
      setSaving(false);
    }
  };

  const quickActions = [
    { label: 'Saved Address', icon: 'location_on', to: '/addresses' },
    { label: 'Payment Modes', icon: 'credit_card', to: '/payments' },
    { label: 'My Orders', icon: 'receipt_long', to: '/orders' },
    { label: 'Notifications', icon: 'notifications', to: '/notifications' },
  ];

  const menuItems = [
    { label: 'Edit Profile & Privacy', icon: 'person', action: () => setEditOpen(true) },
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
                onClick={() => setEditOpen(true)}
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
          {/* decuIse One Banner Card */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full text-left bg-brand-white border border-brand-light rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3 hover:border-brand-orange/40 transition-colors"
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-display text-[18px] font-bold text-brand-orange tracking-tight">
                  decuIse <span className="text-brand-purple">One</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-brand-yellow text-brand-dark font-label text-[10px] font-bold uppercase tracking-wide">
                  Coming Soon
                </span>
              </div>
              <p className="font-body text-body-sm text-muted-text">
                Unlimited free deliveries, extra discounts &amp; more!
              </p>
            </div>
            <span className="material-symbols-outlined text-[20px] text-muted-text shrink-0">chevron_right</span>
          </button>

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

      {/* Edit Profile & Privacy Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 bg-brand-dark/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full sm:max-w-md bg-brand-white rounded-t-3xl sm:rounded-2xl p-6 flex flex-col gap-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-brand-dark">Edit Profile &amp; Privacy</h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="w-8 h-8 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="flex flex-col gap-3.5">
              <div>
                <label className="block font-label text-label-md text-brand-dark mb-1">Full Name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md focus:border-brand-orange focus:ring-0"
                />
              </div>
              <div>
                <label className="block font-label text-label-md text-brand-dark mb-1">Email</label>
                <input
                  value={user?.email || ''}
                  disabled
                  className="w-full rounded-xl bg-surface-muted border border-brand-light px-3.5 py-2.5 text-body-md text-muted-text"
                />
              </div>
              <div>
                <label className="block font-label text-label-md text-brand-dark mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md focus:border-brand-orange focus:ring-0"
                />
              </div>
              <label className="flex items-center gap-2 font-body text-body-sm text-brand-dark cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="rounded border-brand-light text-brand-orange focus:ring-brand-orange"
                />
                Receive promotional offers and coupons
              </label>
              <label className="flex items-center gap-2 font-body text-body-sm text-brand-dark cursor-pointer">
                <input
                  type="checkbox"
                  checked={dataSharing}
                  onChange={(e) => setDataSharing(e.target.checked)}
                  className="rounded border-brand-light text-brand-orange focus:ring-brand-orange"
                />
                Allow personalized restaurant recommendations
              </label>
              {saved && <p className="font-label text-label-sm text-success">{saved}</p>}
              <button
                type="submit"
                disabled={saving}
                className="w-full py-3 rounded-xl bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-lg transition-colors disabled:opacity-60 mt-1"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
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
  const [suggestions, setSuggestions] = useState<DetectedLocation[]>([]);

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
    await apiClient.post('/api/v1/customers/addresses', {
      label,
      line1,
      city,
      state,
      postal_code: postalCode,
      latitude,
      longitude,
      is_default: isDefault,
    });
    setLine1('');
    await load();
  };

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Saved Addresses</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm text-brand-dark">Your Addresses</h2>
          {addresses.length === 0 ? (
            <p className="font-body text-body-md text-muted-text">No saved addresses yet.</p>
          ) : (
            addresses.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-3 border-b border-brand-light">
                <div>
                  <div className="font-label text-label-lg text-brand-dark">{a.label} {a.is_default ? '• Default' : ''}</div>
                  <div className="font-body text-body-sm text-muted-text">{a.line1}, {a.city}, {a.state} {a.postal_code}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void apiClient.delete(`/api/v1/customers/addresses/${a.id}`).then(load)}
                  className="font-label text-label-sm text-error hover:underline"
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAdd} className="bg-surface-subtle border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-brand-dark">Add New Address</h2>
            <button
              type="button"
              disabled={detecting}
              onClick={() => void handleDetectLocation()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-brand-light font-label text-label-sm text-brand-dark hover:border-brand-dark disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px] text-brand-orange">my_location</span>
              <span>{detecting ? 'Locating...' : 'Use Current Location'}</span>
            </button>
          </div>
          {locationError && <p className="font-body text-body-sm text-error">{locationError}</p>}
          {approxNotice && !locationError && (
            <p className="font-body text-body-xs text-muted-text bg-surface border border-brand-light rounded-DEFAULT px-3 py-2">
              Approximate location from your internet provider. Enable Windows/browser Location Services for exact GPS/Wi-Fi, or search your address below.
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-2">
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
                className="flex-1 rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md"
              />
              <button
                type="button"
                disabled={searching || searchQuery.trim().length < 3}
                onClick={() => void handleSearchAddress()}
                className="px-3.5 py-2 rounded-DEFAULT bg-surface border border-brand-light font-label text-label-sm text-brand-dark hover:border-brand-dark disabled:opacity-50"
              >
                {searching ? '...' : 'Find'}
              </button>
            </div>
            {suggestions.length > 0 && (
              <div className="bg-surface border border-brand-light rounded-DEFAULT divide-y divide-brand-light max-h-48 overflow-y-auto">
                {suggestions.map((s, idx) => (
                  <button
                    key={`${s.latitude}-${s.longitude}-${idx}`}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="w-full text-left px-3 py-2 text-body-sm text-brand-dark hover:bg-surface-subtle transition-colors"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <input placeholder="Label (Home, Work)" value={label} onChange={(e) => setLabel(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
          <input placeholder="Street Address" value={line1} onChange={(e) => setLine1(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
          <div className="grid grid-cols-3 gap-2">
            <input placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md" />
            <input placeholder="State" value={state} onChange={(e) => setState(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md" />
            <input placeholder="ZIP" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-2 text-body-md" />
          </div>
          <label className="flex items-center gap-2 font-body text-body-sm">
            <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
            Set as default delivery address
          </label>
          <button type="submit" className="self-start px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">
            Save Address
          </button>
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
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  useEffect(() => {
    apiClient.get<PaymentRecord[]>('/api/v1/payments').then((r) => setPayments(r.data ?? []));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Payment History</h1>
      <div className="bg-surface border border-brand-light rounded-xl overflow-x-auto">
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-4">Payment ID</th><th className="p-4">Order</th><th className="p-4">Method</th><th className="p-4">Amount</th><th className="p-4">Status</th></tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-b border-brand-light">
                <td className="p-4 font-mono text-mono-sm">{p.id}</td>
                <td className="p-4">{p.order_id}</td>
                <td className="p-4">{p.method}</td>
                <td className="p-4 tabular-nums">{formatMoney(p.amount_minor)}</td>
                <td className="p-4">{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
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

export const SupportPage: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const load = () => apiClient.get<SupportTicket[]>('/api/v1/support/tickets').then((r) => setTickets(r.data ?? []));
  useEffect(() => { void load(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/api/v1/support/tickets', { subject, message });
    setSubject('');
    setMessage('');
    await load();
  };

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Support &amp; Help</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
          <h2 className="font-headline text-headline-sm text-brand-dark mb-3">My Tickets</h2>
          {tickets.map((t) => (
            <div key={t.id} className="py-3 border-b border-brand-light">
              <div className="flex justify-between"><strong className="font-label text-label-md">{t.subject}</strong><span className="font-label text-label-sm text-on-orange-tint">{t.status}</span></div>
              <p className="font-body text-body-sm text-muted-text mt-1">{t.message}</p>
            </div>
          ))}
        </div>
        <form onSubmit={submit} className="bg-surface-subtle border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3">
          <h2 className="font-headline text-headline-sm text-brand-dark">Submit a Request</h2>
          <input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
          <textarea rows={4} placeholder="Describe your issue..." value={message} onChange={(e) => setMessage(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
          <button type="submit" className="self-start px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">
            Submit Ticket
          </button>
        </form>
      </div>
    </div>
  );
};
