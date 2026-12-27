import React, { useEffect, useState } from 'react';
import { MenuItem } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';

interface RestaurantOffer {
  id: string;
  restaurant_id: string;
  code: string;
  title: string;
  scope: 'ORDER' | 'ITEM';
  menu_item_id?: string | null;
  menu_item_name?: string | null;
  discount_type: 'PERCENT' | 'FIXED';
  discount_value: number;
  min_order_minor: number;
  max_discount_minor?: number | null;
  is_active: number | boolean;
  created_at?: string;
}

export const PartnerOfferZonePage: React.FC = () => {
  const [offers, setOffers] = useState<RestaurantOffer[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form fields
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [scope, setScope] = useState<'ORDER' | 'ITEM'>('ORDER');
  const [menuItemId, setMenuItemId] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderRupees, setMinOrderRupees] = useState('0');
  const [maxDiscountRupees, setMaxDiscountRupees] = useState('');

  const load = async () => {
    try {
      const [offersRes, dashRes] = await Promise.all([
        apiClient.get<RestaurantOffer[]>('/api/v1/partner/offers'),
        apiClient.get<{ restaurant: { id: string } }>('/api/v1/partner/dashboard'),
      ]);
      setOffers(offersRes.data ?? []);
      const restId = dashRes.data?.restaurant?.id;
      if (restId) {
        const menuRes = await apiClient.get<{
          items?: MenuItem[];
          categories?: Array<{ items?: MenuItem[] }>;
        }>(`/api/v1/restaurants/${restId}/menu`);
        const flat: MenuItem[] = [];
        if (Array.isArray(menuRes.data?.items) && menuRes.data.items.length > 0) {
          flat.push(...menuRes.data.items);
        } else {
          for (const cat of menuRes.data?.categories ?? []) {
            for (const it of cat.items ?? []) {
              flat.push(it);
            }
          }
        }
        setMenuItems(flat);
        if (!menuItemId && flat[0]?.id) {
          setMenuItemId(flat[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load offers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '');
    const cleanTitle = title.trim();
    const numericVal = Number(discountValue);
    const minMinor = Math.max(0, Math.round((Number(minOrderRupees) || 0) * 100));
    const maxMinor = maxDiscountRupees.trim()
      ? Math.max(0, Math.round((Number(maxDiscountRupees) || 0) * 100))
      : undefined;

    if (!cleanTitle) {
      setError('Please enter an offer title.');
      return;
    }
    if (cleanCode.length < 3) {
      setError('Offer code must be at least 3 characters.');
      return;
    }
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      setError(
        discountType === 'PERCENT'
          ? 'Enter a valid percentage between 1 and 100.'
          : 'Enter a valid discount amount in ₹.'
      );
      return;
    }
    if (discountType === 'PERCENT' && numericVal > 100) {
      setError('Percentage off cannot exceed 100%.');
      return;
    }
    if (scope === 'ITEM' && !menuItemId) {
      setError('Please select a menu item for this offer.');
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/api/v1/partner/offers', {
        code: cleanCode,
        title: cleanTitle,
        scope,
        menu_item_id: scope === 'ITEM' ? menuItemId : undefined,
        discount_type: discountType,
        discount_value: discountType === 'PERCENT' ? Math.round(numericVal) : Math.round(numericVal * 100),
        min_order_minor: minMinor,
        max_discount_minor: discountType === 'PERCENT' && maxMinor ? maxMinor : undefined,
      });
      setTitle('');
      setCode('');
      setDiscountValue(discountType === 'PERCENT' ? '10' : '50');
      setMinOrderRupees('0');
      setMaxDiscountRupees('');
      setSuccess(`Offer "${cleanCode}" created and live for your customers!`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create offer');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (offer: RestaurantOffer) => {
    setError('');
    try {
      const next = !Boolean(offer.is_active);
      await apiClient.put(`/api/v1/partner/offers/${offer.id}`, { is_active: next });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update offer');
    }
  };

  const deleteOffer = async (offerId: string) => {
    setError('');
    try {
      await apiClient.delete(`/api/v1/partner/offers/${offerId}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete offer');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-5 items-start">
        {/* Create Offer Form */}
        <section className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">local_offer</span>
            </span>
            <div>
              <h2 className="font-headline text-headline-sm font-bold text-brand-dark">Create Offer</h2>
              <p className="font-body text-[12px] text-muted-text">
                Visible only to customers ordering from your restaurant.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-4">
            {/* Apply To: Whole Order vs Specific Item */}
            <div>
              <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1.5">
                Apply Offer On
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScope('ORDER')}
                  className={`py-2.5 px-3 rounded-xl border font-label text-label-sm font-semibold transition-all flex items-center justify-center gap-1.5 ${
                    scope === 'ORDER'
                      ? 'border-brand-orange bg-orange-tint text-brand-orange'
                      : 'border-brand-light bg-surface-subtle text-muted-text hover:text-brand-dark'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">storefront</span>
                  Whole Order
                </button>
                <button
                  type="button"
                  onClick={() => setScope('ITEM')}
                  className={`py-2.5 px-3 rounded-xl border font-label text-label-sm font-semibold transition-all flex items-center justify-center gap-1.5 ${
                    scope === 'ITEM'
                      ? 'border-brand-orange bg-orange-tint text-brand-orange'
                      : 'border-brand-light bg-surface-subtle text-muted-text hover:text-brand-dark'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">restaurant_menu</span>
                  Specific Item
                </button>
              </div>
            </div>

            {scope === 'ITEM' && (
              <div>
                <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1.5">
                  Select Menu Item
                </label>
                <select
                  value={menuItemId}
                  onChange={(e) => setMenuItemId(e.target.value)}
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-sm focus:border-brand-orange focus:ring-0"
                >
                  {menuItems.length === 0 && <option value="">No menu items found</option>}
                  {menuItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({formatMoney(it.price_minor)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Discount Type: % Off vs ₹ Off */}
            <div>
              <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1.5">
                Discount Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDiscountType('PERCENT')}
                  className={`py-2.5 px-3 rounded-xl border font-label text-label-sm font-semibold transition-all ${
                    discountType === 'PERCENT'
                      ? 'border-brand-orange bg-orange-tint text-brand-orange'
                      : 'border-brand-light bg-surface-subtle text-muted-text hover:text-brand-dark'
                  }`}
                >
                  % Percentage Off
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType('FIXED')}
                  className={`py-2.5 px-3 rounded-xl border font-label text-label-sm font-semibold transition-all ${
                    discountType === 'FIXED'
                      ? 'border-brand-orange bg-orange-tint text-brand-orange'
                      : 'border-brand-light bg-surface-subtle text-muted-text hover:text-brand-dark'
                  }`}
                >
                  ₹ Rupee Off
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1">
                  Offer Code
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                  placeholder={discountType === 'PERCENT' ? 'SAVE20' : 'FLAT50'}
                  maxLength={24}
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 font-mono text-body-sm uppercase focus:border-brand-orange focus:ring-0"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1">
                  {discountType === 'PERCENT' ? 'Discount (%)' : 'Discount (₹)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={discountType === 'PERCENT' ? 100 : undefined}
                  step="any"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder={discountType === 'PERCENT' ? '20' : '50'}
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 font-mono text-body-sm focus:border-brand-orange focus:ring-0"
                />
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1">
                Offer Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  scope === 'ITEM'
                    ? discountType === 'PERCENT'
                      ? '20% off Veg Biriyani'
                      : '₹50 off Veg Biriyani'
                    : discountType === 'PERCENT'
                      ? '15% off on your order'
                      : 'Flat ₹50 off on orders above ₹299'
                }
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-sm focus:border-brand-orange focus:ring-0"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1">
                  Min Order (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={minOrderRupees}
                  onChange={(e) => setMinOrderRupees(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 font-mono text-body-sm focus:border-brand-orange focus:ring-0"
                />
              </div>
              {discountType === 'PERCENT' && (
                <div>
                  <label className="block font-label text-label-sm font-semibold text-brand-dark mb-1">
                    Max Off (₹, opt.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={maxDiscountRupees}
                    onChange={(e) => setMaxDiscountRupees(e.target.value)}
                    placeholder="No cap"
                    className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 font-mono text-body-sm focus:border-brand-orange focus:ring-0"
                  />
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-xl bg-error/10 border border-error/25 px-3.5 py-2 font-body text-[12px] text-error">
                {error}
              </div>
            )}
            {success && (
              <div className="rounded-xl bg-success/10 border border-success/25 px-3.5 py-2 font-body text-[12px] text-success">
                {success}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-label-md font-semibold shadow-sm transition-colors disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create Offer'}
            </button>
          </form>
        </section>

        {/* Offers List */}
        <section className="bg-brand-white border border-brand-light rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 md:p-5 border-b border-brand-light/70 flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm font-bold text-brand-dark">
              Your Offers ({offers.length})
            </h2>
            <span className="font-label text-[11px] text-muted-text">
              Scoped only to your restaurant
            </span>
          </div>

          {loading ? (
            <div className="p-10 text-center font-body text-body-sm text-muted-text">Loading offers...</div>
          ) : offers.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center gap-2">
              <span className="material-symbols-outlined text-[40px] text-muted-text/60">local_offer</span>
              <p className="font-headline text-title-md text-brand-dark">No offers created yet</p>
              <p className="font-body text-body-sm text-muted-text">
                Create a % or ₹ discount for your whole menu or a specific item.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-brand-light/70">
              {offers.map((o) => {
                const active = Boolean(o.is_active);
                const badge =
                  o.discount_type === 'PERCENT'
                    ? `${o.discount_value}% OFF`
                    : `${formatMoney(o.discount_value)} OFF`;
                return (
                  <div
                    key={o.id}
                    className="p-4 md:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="px-2.5 py-2 rounded-xl bg-orange-tint text-brand-orange font-display text-[13px] font-bold whitespace-nowrap shrink-0 border border-brand-orange/20">
                        {badge}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-headline text-title-sm font-bold text-brand-dark">
                            {o.title}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${
                              active ? 'bg-success/15 text-success' : 'bg-surface-subtle text-muted-text'
                            }`}
                          >
                            {active ? 'Live' : 'Paused'}
                          </span>
                        </div>
                        <div className="font-body text-[12px] text-muted-text mt-0.5 flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-brand-dark bg-surface-subtle border border-brand-light px-1.5 py-0.5 rounded">
                            {o.code}
                          </span>
                          <span>
                            {o.scope === 'ITEM'
                              ? `Item: ${o.menu_item_name || 'Selected item'}`
                              : 'Whole order'}
                          </span>
                          {o.min_order_minor > 0 && (
                            <span>• Min {formatMoney(o.min_order_minor)}</span>
                          )}
                          {o.discount_type === 'PERCENT' && o.max_discount_minor ? (
                            <span>• Up to {formatMoney(o.max_discount_minor)}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void toggleActive(o)}
                        className="px-3.5 py-1.5 rounded-full border border-brand-light bg-surface hover:bg-surface-subtle font-label text-[12px] font-semibold text-brand-dark"
                      >
                        {active ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteOffer(o.id)}
                        className="px-3.5 py-1.5 rounded-full bg-error/10 hover:bg-error hover:text-white font-label text-[12px] font-semibold text-error transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
