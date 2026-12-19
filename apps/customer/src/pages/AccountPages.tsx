import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NotificationItem, PaymentRecord, Restaurant, SupportTicket, UserAddress } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useAuth } from '../context/AuthContext';
import { DetectedLocation, useLocationContext } from '../context/LocationContext';

export const ProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [marketing, setMarketing] = useState(false);
  const [dataSharing, setDataSharing] = useState(false);
  const [saved, setSaved] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.put('/api/v1/auth/profile', {
      full_name: fullName,
      phone,
      marketing_opt_in: marketing,
      data_sharing_opt_in: dataSharing,
    });
    await refreshUser();
    setSaved('Profile and privacy preferences updated.');
  };

  return (
    <div className="max-w-3xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">My Profile &amp; Privacy</h1>
      <form onSubmit={handleSave} className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">Full Name</label>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
        </div>
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">Email</label>
          <input value={user?.email || ''} disabled className="w-full rounded-DEFAULT bg-surface-muted border border-brand-light px-3.5 py-2.5 text-body-md text-muted-text" />
        </div>
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">Phone</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
        </div>
        <label className="flex items-center gap-2 font-body text-body-md">
          <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
          Receive promotional offers and coupons
        </label>
        <label className="flex items-center gap-2 font-body text-body-md">
          <input type="checkbox" checked={dataSharing} onChange={(e) => setDataSharing(e.target.checked)} />
          Allow personalized restaurant recommendations
        </label>
        {saved && <p className="font-label text-label-md text-success">{saved}</p>}
        <button type="submit" className="self-start px-6 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">
          Save Changes
        </button>
      </form>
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
