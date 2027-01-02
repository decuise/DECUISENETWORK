import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { CartCalculationResponse, PaymentMethod, PublicPaymentConfig, UserAddress } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useLocationContext } from '../context/LocationContext';

export const CartAndCheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { detected } = useLocationContext();
  const { restaurantId, restaurantName, items, updateQty, removeItem, clearCart } = useCart();

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>(undefined);
  const [totals, setTotals] = useState<CartCalculationResponse | null>(null);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [addressId, setAddressId] = useState('');
  const [addressMenuOpen, setAddressMenuOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH_ON_DELIVERY');
  const [payConfig, setPayConfig] = useState<PublicPaymentConfig | null>(null);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [error, setError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [restaurantOffers, setRestaurantOffers] = useState<
    Array<{
      id: string;
      code: string;
      title: string;
      scope: 'ORDER' | 'ITEM';
      menu_item_id?: string | null;
      menu_item_name?: string | null;
      discount_type: 'PERCENT' | 'FIXED';
      discount_value: number;
      min_order_minor: number;
      max_discount_minor?: number | null;
    }>
  >([]);

  useEffect(() => {
    if (!restaurantId) {
      setRestaurantOffers([]);
      return;
    }
    apiClient
      .get<typeof restaurantOffers>(`/api/v1/restaurants/${restaurantId}/offers`)
      .then((res) => setRestaurantOffers(res.data ?? []))
      .catch(() => setRestaurantOffers([]));
  }, [restaurantId]);
  const idempotencyRef = useRef<string>(
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ord_${Date.now()}`
  );

  useEffect(() => {
    idempotencyRef.current =
      typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ord_${Date.now()}`;
  }, [items, addressId, paymentMethod, appliedCoupon]);

  useEffect(() => {
    if (!totals || !payConfig?.upi_id || paymentMethod !== 'ONLINE_WALLET') {
      setQrDataUrl('');
      return;
    }
    const exactAmount = (totals.total_minor / 100).toFixed(2);
    const upiUrl = `upi://pay?pa=${encodeURIComponent(payConfig.upi_id)}&pn=${encodeURIComponent(payConfig.upi_payee_name || 'decuIse')}&am=${exactAmount}&cu=INR&tn=${encodeURIComponent('decuIse Order')}&mode=02`;
    QRCode.toDataURL(upiUrl, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [totals, payConfig, paymentMethod]);

  const recalculate = async (coupon?: string) => {
    if (!restaurantId || items.length === 0) {
      setTotals(null);
      return;
    }
    try {
      const res = await apiClient.post<CartCalculationResponse>('/api/v1/cart/calculate', {
        restaurant_id: restaurantId,
        items: items.map((i) => ({
          menu_item_id: i.menu_item_id,
          variant_id: i.variant_id,
          addon_ids: i.addon_ids,
          quantity: i.quantity,
          instructions: i.instructions,
        })),
        coupon_code: coupon,
        delivery_address_id: addressId || undefined,
        customer_latitude: detected?.latitude,
        customer_longitude: detected?.longitude,
      });
      setTotals(res.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate cart');
    }
  };

  useEffect(() => {
    void recalculate(appliedCoupon);
  }, [items, restaurantId, appliedCoupon, addressId, detected?.latitude, detected?.longitude]);

  useEffect(() => {
    apiClient.get<PublicPaymentConfig>('/api/v1/payments/config').then((res) => {
      if (res.data) {
        setPayConfig(res.data);
        if (res.data.cod_enabled) setPaymentMethod('CASH_ON_DELIVERY');
        else if (res.data.upi_enabled) setPaymentMethod('ONLINE_WALLET');
        else if (res.data.ownpay_enabled) setPaymentMethod('ONLINE_CARD');
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    apiClient.get<UserAddress[]>('/api/v1/customers/addresses').then((res) => {
      const list = res.data ?? [];
      setAddresses(list);
      const def = list.find((a) => a.is_default) || list[0];
      if (def) setAddressId(def.id);
    }).catch(() => {});
  }, [user]);

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-gutter-md py-section text-center">
        <div className="bg-surface-subtle border border-brand-light rounded-xl p-gutter-xl flex flex-col items-center gap-4">
          <span className="material-symbols-outlined text-[48px] text-muted-text">shopping_bag</span>
          <h1 className="font-headline text-headline-md text-brand-dark">Your cart is empty</h1>
          <p className="font-body text-body-md text-muted-text">Add items from a neighborhood restaurant to start an order.</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-6 py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover"
          >
            Browse Restaurants
          </button>
        </div>
      </div>
    );
  }

  const redirectToLoginForCart = () => {
    try {
      sessionStorage.setItem('decuise_return_to', '/cart');
    } catch {
      // ignore storage errors
    }
    navigate('/login', { state: { returnTo: '/cart' } });
  };

  const handlePlaceOrder = async () => {
    if (!user) return redirectToLoginForCart();
    if (!addressId) return setError('Please select or add a delivery address.');
    setError('');
    setPlacing(true);
    try {
      const orderRes = await apiClient.post<{ id: string; order_number: string }>('/api/v1/orders', {
        restaurant_id: restaurantId,
        items: items.map((i) => ({
          menu_item_id: i.menu_item_id,
          variant_id: i.variant_id,
          addon_ids: i.addon_ids,
          quantity: i.quantity,
          instructions: i.instructions,
        })),
        delivery_address_id: addressId,
        payment_method: paymentMethod,
        coupon_code: appliedCoupon,
        special_instructions: specialInstructions,
        idempotency_key: idempotencyRef.current,
      });

      const orderId = orderRes.data?.id;
      if (!orderId) throw new Error('Order creation failed');

      if (paymentMethod !== 'CASH_ON_DELIVERY') {
        const payInit = await apiClient.post<{
          payment_id: string;
          checkout_url?: string | null;
          provider?: string;
        }>('/api/v1/payments/initiate', {
          order_id: orderId,
          redirect_url: `${window.location.origin}/orders/${orderId}/payment`,
          cancel_url: `${window.location.origin}/cart`,
        });

        const itemCount = items.reduce((s, i) => s + i.quantity, 0);
        const totalMinor = totals?.total_minor ?? 0;

        if (payInit.data?.checkout_url) {
          const parsedUrl = new URL(payInit.data.checkout_url);
          if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'upi:' && !import.meta.env.DEV) {
            throw new Error('Unsafe payment redirect URL blocked');
          }
          clearCart();
          navigate(`/orders/${orderId}/payment`, {
            state: {
              checkoutUrl: parsedUrl.toString(),
              totalMinor,
              itemCount,
            },
          });
          return;
        }

        // Direct UPI fallback: build deep link and open the verifying screen
        if (payConfig?.upi_id) {
          const exactAmount = (totalMinor / 100).toFixed(2);
          const upiUrl = `upi://pay?pa=${encodeURIComponent(payConfig.upi_id)}&pn=${encodeURIComponent(payConfig.upi_payee_name || 'decuise')}&am=${exactAmount}&cu=INR&tn=${encodeURIComponent('decuise Order')}&mode=02`;
          clearCart();
          navigate(`/orders/${orderId}/payment`, {
            state: {
              upiUrl,
              totalMinor,
              itemCount,
            },
          });
          return;
        }
      }

      clearCart();
      navigate(`/orders/${orderId}/track`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-gutter-md md:px-page-margin pt-gutter-lg">
      <h1 className="font-display text-headline-lg text-brand-dark mb-6">Cart &amp; Checkout</h1>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Left: Cart Items */}
        <div className="lg:col-span-7 bg-surface border border-brand-light rounded-2xl p-gutter-lg flex flex-col gap-4">
          <div className="flex items-center justify-between pb-3 border-b border-brand-light">
            <h2 className="font-headline text-headline-sm text-brand-dark">{restaurantName}</h2>
            <span className="font-label text-label-sm text-muted-text">
              {items.length === 1 ? '1 line item' : `${items.length} line items`}
            </span>
          </div>

          {items.map((item, idx) => (
            <div
              key={`${item.menu_item_id}-${idx}`}
              className="flex items-center justify-between gap-4 pb-4 border-b border-brand-light"
            >
              <div>
                <div className="font-headline text-title-md text-brand-dark">{item.name}</div>
                {item.instructions && (
                  <div className="font-body text-body-sm text-muted-text">Note: {item.instructions}</div>
                )}
                <div className="font-body text-body-sm text-muted-text tabular-nums">
                  {formatMoney(item.unit_price_minor)} each
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center bg-surface border border-brand-orange rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => updateQty(idx, item.quantity - 1)}
                    className="px-2.5 py-1 font-label text-label-md text-brand-orange hover:bg-orange-tint"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span className="min-w-[26px] text-center font-label text-label-md text-brand-dark tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQty(idx, item.quantity + 1)}
                    className="px-2.5 py-1 font-label text-label-md text-brand-orange hover:bg-orange-tint"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  className="ml-1 text-muted-text hover:text-error font-label text-label-sm"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}

          <div className="flex gap-2 pt-2">
            <input
              placeholder="Promo code"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="flex-1 rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2 text-body-md focus:border-brand-dark focus:ring-0"
            />
            <button
              type="button"
              onClick={() => setAppliedCoupon(couponCode.trim() || undefined)}
              className="px-5 py-2 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark hover:bg-surface-subtle"
            >
              Apply
            </button>
          </div>
        </div>

        {/* Right: Sticky Checkout Summary */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 bg-surface-subtle border border-brand-light rounded-2xl p-gutter-lg flex flex-col gap-4">
          <h2 className="font-headline text-headline-sm text-brand-dark">Delivery &amp; Payment</h2>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="font-label text-label-md text-brand-dark">Delivery Address</label>
              {user && (
                <button
                  type="button"
                  onClick={() => navigate('/addresses')}
                  className="inline-flex items-center gap-1 font-label text-xs font-semibold text-brand-orange hover:underline"
                >
                  <span className="material-symbols-outlined text-[15px]">add_location_alt</span>
                  <span>{addresses.length === 0 ? 'Add address' : 'Add / Manage'}</span>
                </button>
              )}
            </div>

            {addresses.length === 0 ? (
              <button
                type="button"
                onClick={() => (user ? navigate('/addresses') : redirectToLoginForCart())}
                className="w-full p-4 rounded-xl border border-dashed border-brand-orange/50 bg-orange-tint/20 hover:bg-orange-tint/35 transition-colors flex items-center gap-3 text-left"
              >
                <span className="w-10 h-10 rounded-xl bg-brand-orange/15 text-brand-orange inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">add_location_alt</span>
                </span>
                <div className="flex-1 min-w-0">
                  <div className="font-label text-label-md text-brand-dark font-semibold">
                    No saved address yet
                  </div>
                  <p className="font-body text-[12px] text-muted-text mt-0.5">
                    Tap here to add your delivery location
                  </p>
                </div>
                <span className="material-symbols-outlined text-[18px] text-brand-orange">chevron_right</span>
              </button>
            ) : (() => {
              const selectedAddr = addresses.find((a) => a.id === addressId) ?? addresses[0];
              const getAddrIcon = (label?: string | null) => {
                const l = (label || '').trim().toLowerCase();
                if (l.includes('home')) return 'home';
                if (l.includes('work') || l.includes('office')) return 'work';
                return 'location_on';
              };
              const selLabel = (selectedAddr.label || 'Address').trim();
              const selLine = [selectedAddr.line1, selectedAddr.line2].filter(Boolean).join(', ');
              const selCity = [selectedAddr.city, selectedAddr.state, selectedAddr.postal_code]
                .filter(Boolean)
                .join(', ');

              return (
                <div className="relative">
                  {/* Collapsed Selected Address Card */}
                  <button
                    type="button"
                    aria-expanded={addressMenuOpen}
                    onClick={() => setAddressMenuOpen((v) => !v)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 ${
                      addressMenuOpen
                        ? 'border-brand-orange bg-orange-tint/35 ring-2 ring-brand-orange/20 shadow-sm'
                        : 'border-brand-orange bg-orange-tint/25 hover:bg-orange-tint/35 shadow-sm'
                    }`}
                  >
                    <span className="w-10 h-10 rounded-xl bg-brand-orange text-white inline-flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-[20px]">
                        {getAddrIcon(selectedAddr.label)}
                      </span>
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-label text-label-md text-brand-dark font-semibold">
                          {selLabel}
                        </span>
                        {selectedAddr.is_default && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-semibold">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-brand-dark/80 mt-0.5 leading-snug break-words">
                        {selLine}
                      </p>
                      {selCity && (
                        <p className="font-body text-[11px] text-muted-text mt-0.5 truncate">
                          {selCity}
                        </p>
                      )}
                    </div>
                    <span className="w-8 h-8 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center shrink-0 self-center text-brand-dark">
                      <span
                        className={`material-symbols-outlined text-[20px] transition-transform duration-200 ${
                          addressMenuOpen ? 'rotate-180 text-brand-orange' : ''
                        }`}
                      >
                        expand_more
                      </span>
                    </span>
                  </button>

                  {/* Expanded Address Selector List */}
                  {addressMenuOpen && (
                    <div
                      role="radiogroup"
                      aria-label="Select Delivery Address"
                      className="mt-2 rounded-xl border border-brand-light bg-surface shadow-lg overflow-hidden"
                    >
                      <div className="max-h-64 overflow-y-auto divide-y divide-brand-light/70">
                        {addresses.map((a) => {
                          const selected = a.id === selectedAddr.id;
                          const lbl = (a.label || 'Address').trim();
                          const fullLine = [a.line1, a.line2].filter(Boolean).join(', ');
                          const cityLine = [a.city, a.state, a.postal_code].filter(Boolean).join(', ');
                          return (
                            <button
                              key={a.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => {
                                setAddressId(a.id);
                                setAddressMenuOpen(false);
                              }}
                              className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 ${
                                selected
                                  ? 'bg-orange-tint/30'
                                  : 'bg-surface hover:bg-surface-subtle'
                              }`}
                            >
                              <span
                                className={`w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0 mt-0.5 ${
                                  selected
                                    ? 'bg-brand-orange text-white'
                                    : 'bg-surface-subtle text-brand-dark'
                                }`}
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  {getAddrIcon(a.label)}
                                </span>
                              </span>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-label text-label-md text-brand-dark font-semibold">
                                    {lbl}
                                  </span>
                                  {a.is_default && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-semibold">
                                      Default
                                    </span>
                                  )}
                                </div>
                                <p className="font-body text-[12px] text-brand-dark/80 mt-0.5 leading-snug break-words">
                                  {fullLine}
                                </p>
                                {cityLine && (
                                  <p className="font-body text-[11px] text-muted-text mt-0.5 truncate">
                                    {cityLine}
                                  </p>
                                )}
                              </div>
                              <span
                                className={`w-5 h-5 rounded-full border-2 inline-flex items-center justify-center shrink-0 mt-2 ${
                                  selected ? 'border-brand-orange' : 'border-brand-light'
                                }`}
                              >
                                {selected && <span className="w-2.5 h-2.5 rounded-full bg-brand-orange" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {user && (
                        <button
                          type="button"
                          onClick={() => {
                            setAddressMenuOpen(false);
                            navigate('/addresses');
                          }}
                          className="w-full px-3.5 py-2.5 border-t border-brand-light bg-surface-subtle/60 hover:bg-surface-subtle flex items-center justify-center gap-1.5 font-label text-xs font-semibold text-brand-orange transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]">add_location_alt</span>
                          <span>Add or manage addresses</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <div>
            <label className="block font-label text-label-md text-brand-dark mb-2">Payment Method</label>
            <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Payment Method">
              {(payConfig?.cod_enabled ?? true) && (() => {
                const selected = paymentMethod === 'CASH_ON_DELIVERY';
                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPaymentMethod('CASH_ON_DELIVERY')}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
                      selected
                        ? 'border-brand-orange bg-orange-tint/35 ring-1 ring-brand-orange/25 shadow-sm'
                        : 'border-brand-light bg-surface hover:border-brand-dark/30'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                        selected ? 'bg-brand-orange text-white' : 'bg-surface-subtle text-brand-dark'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">payments</span>
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-label text-label-md text-brand-dark font-semibold">
                          Cash on Delivery
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-semibold">
                          Zero Fee
                        </span>
                      </div>
                      <p className="font-body text-[12px] text-muted-text mt-0.5">
                        Pay with cash when your food arrives
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 inline-flex items-center justify-center shrink-0 transition-colors ${
                        selected ? 'border-brand-orange' : 'border-brand-light'
                      }`}
                    >
                      {selected && <span className="w-2.5 h-2.5 rounded-full bg-brand-orange" />}
                    </span>
                  </button>
                );
              })()}

              {(payConfig?.upi_enabled ?? true) && (() => {
                const selected = paymentMethod === 'ONLINE_WALLET';
                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPaymentMethod('ONLINE_WALLET')}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
                      selected
                        ? 'border-brand-orange bg-orange-tint/35 ring-1 ring-brand-orange/25 shadow-sm'
                        : 'border-brand-light bg-surface hover:border-brand-dark/30'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                        selected ? 'bg-brand-orange text-white' : 'bg-surface-subtle text-brand-dark'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">qr_code_2</span>
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-label text-label-md text-brand-dark font-semibold">
                          Direct UPI / Wallet
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-semibold">
                          Zero Fee
                        </span>
                      </div>
                      <p className="font-body text-[12px] text-muted-text mt-0.5">
                        Scan QR with PhonePe, GPay, or Paytm
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 inline-flex items-center justify-center shrink-0 transition-colors ${
                        selected ? 'border-brand-orange' : 'border-brand-light'
                      }`}
                    >
                      {selected && <span className="w-2.5 h-2.5 rounded-full bg-brand-orange" />}
                    </span>
                  </button>
                );
              })()}

              {payConfig?.ownpay_enabled && (() => {
                const selected = paymentMethod === 'ONLINE_CARD';
                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPaymentMethod('ONLINE_CARD')}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 ${
                      selected
                        ? 'border-brand-orange bg-orange-tint/35 ring-1 ring-brand-orange/25 shadow-sm'
                        : 'border-brand-light bg-surface hover:border-brand-dark/30'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 transition-colors ${
                        selected ? 'bg-brand-orange text-white' : 'bg-surface-subtle text-brand-dark'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">bolt</span>
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-label text-label-md text-brand-dark font-semibold">
                          UPI Pay
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-semibold">
                          Zero Fee
                        </span>
                      </div>
                      <p className="font-body text-[12px] text-muted-text mt-0.5">
                        Open any UPI app &amp; pay instantly
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 inline-flex items-center justify-center shrink-0 transition-colors ${
                        selected ? 'border-brand-orange' : 'border-brand-light'
                      }`}
                    >
                      {selected && <span className="w-2.5 h-2.5 rounded-full bg-brand-orange" />}
                    </span>
                  </button>
                );
              })()}
            </div>
            {paymentMethod === 'ONLINE_CARD' && (
              <p className="mt-2 font-body text-body-xs text-brand-dark/80">
                You will be redirected to our secure payment gateway to complete your zero-fee UPI payment.
              </p>
            )}
            {paymentMethod === 'CASH_ON_DELIVERY' && payConfig && totals && totals.total_minor > payConfig.cod_max_order_minor && (
              <p className="mt-2 font-body text-body-xs text-error">
                Order total exceeds the Cash on Delivery limit ({formatMoney(payConfig.cod_max_order_minor)}). Please choose Direct UPI.
              </p>
            )}
            {paymentMethod === 'ONLINE_WALLET' && (
              <div className="mt-2 p-3 rounded-DEFAULT bg-surface border border-brand-light flex flex-col gap-2.5">
                {payConfig?.upi_id ? (
                  <>
                    <div className="font-body text-body-xs text-brand-dark">
                      Scan the QR code below with any UPI app (PhonePe, GPay, Paytm). The exact checkout amount is pre-filled automatically.
                    </div>
                    {totals && (() => {
                      const exactAmount = (totals.total_minor / 100).toFixed(2);
                      const upiUrl = `upi://pay?pa=${encodeURIComponent(payConfig.upi_id)}&pn=${encodeURIComponent(payConfig.upi_payee_name || 'decuIse')}&am=${exactAmount}&cu=INR&tn=${encodeURIComponent('decuIse Order')}&mode=02`;
                      return (
                        <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
                          {qrDataUrl && (
                            <div className="relative shrink-0">
                              <img
                                src={qrDataUrl}
                                alt="UPI Payment QR"
                                className={`w-36 h-36 rounded border border-brand-light bg-white p-1.5 ${
                                  !user ? 'blur-[3px] opacity-60 select-none pointer-events-none' : ''
                                }`}
                              />
                              {!user && (
                                <button
                                  type="button"
                                  onClick={redirectToLoginForCart}
                                  className="absolute inset-0 flex items-center justify-center rounded bg-brand-dark/25 text-white font-label text-[11px] font-semibold"
                                >
                                  <span className="px-2.5 py-1 rounded-full bg-brand-dark/85 shadow">
                                    Sign in to pay
                                  </span>
                                </button>
                              )}
                            </div>
                          )}
                          <div className="flex flex-col gap-2 flex-1">
                            <div className="font-label text-label-md text-brand-dark">
                              Payable Amount: {formatMoney(totals.total_minor)}
                            </div>
                            {user ? (
                              <a
                                href={upiUrl}
                                className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm hover:bg-orange-hover"
                              >
                                Open UPI App ({formatMoney(totals.total_minor)})
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={redirectToLoginForCart}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm hover:bg-orange-hover"
                              >
                                <span className="material-symbols-outlined text-[16px]">login</span>
                                <span>Sign in to Open UPI App ({formatMoney(totals.total_minor)})</span>
                              </button>
                            )}
                            <span className="font-body text-[11px] text-muted-text">
                              {user
                                ? `Amount is locked to ${formatMoney(totals.total_minor)}. Complete payment in your UPI app, then click Place Order.`
                                : 'Please sign in first to pay via UPI and complete your order.'}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  <p className="font-body text-body-xs text-muted-text">
                    UPI payment is not configured yet. Please ask Admin to set a Merchant UPI ID in Finance settings, or use Cash on Delivery.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* My Offer Zone — shows ONLY offers created by the restaurant in this cart */}
          {restaurantOffers.length > 0 && (
            <div className="rounded-xl bg-surface border border-brand-orange/30 p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[18px] text-brand-orange">local_offer</span>
                  <span className="font-label text-label-md font-bold text-brand-dark">My Offer Zone</span>
                </div>
                <span className="font-label text-[11px] text-muted-text">
                  {restaurantOffers.length} offer{restaurantOffers.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {restaurantOffers.map((offer) => {
                  const isApplied =
                    appliedCoupon?.toUpperCase() === offer.code.toUpperCase() &&
                    (totals?.discount_minor ?? 0) > 0;
                  const badge =
                    offer.discount_type === 'PERCENT'
                      ? `${offer.discount_value}% OFF`
                      : `${formatMoney(offer.discount_value)} OFF`;
                  return (
                    <div
                      key={offer.id}
                      className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2.5 transition-colors ${
                        isApplied
                          ? 'border-success bg-success/5'
                          : 'border-brand-light bg-surface-subtle/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-orange-tint text-brand-orange font-mono text-[10px] font-bold">
                            {badge}
                          </span>
                          <span className="font-label text-[12px] font-semibold text-brand-dark truncate">
                            {offer.title}
                          </span>
                        </div>
                        <div className="font-body text-[11px] text-muted-text mt-0.5 truncate">
                          <span className="font-mono font-semibold text-brand-dark">{offer.code}</span>
                          {' • '}
                          {offer.scope === 'ITEM'
                            ? `On ${offer.menu_item_name || 'item'}`
                            : 'Whole order'}
                          {offer.min_order_minor > 0 ? ` • Min ${formatMoney(offer.min_order_minor)}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (isApplied) {
                            setAppliedCoupon(undefined);
                            setCouponCode('');
                          } else {
                            setCouponCode(offer.code);
                            setAppliedCoupon(offer.code);
                          }
                        }}
                        className={`px-3 py-1 rounded-full font-label text-[11px] font-bold shrink-0 transition-colors ${
                          isApplied
                            ? 'bg-success text-white'
                            : 'bg-brand-orange hover:bg-orange-hover text-white'
                        }`}
                      >
                        {isApplied ? 'Applied ✓' : 'Apply'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block font-label text-label-md text-brand-dark mb-1.5">Delivery Instructions</label>
            <textarea
              rows={2}
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              placeholder="Gate code, leave at door..."
              className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md focus:border-brand-dark focus:ring-0"
            />
          </div>

          {totals && (
            <div className="border-t border-brand-light pt-4 flex flex-col gap-2 font-body text-body-md tabular-nums">
              <div className="flex justify-between"><span>Item Subtotal</span><span>{formatMoney(totals.subtotal_minor)}</span></div>
              <div className="flex justify-between"><span>Packing Charges</span><span>{formatMoney(totals.packing_charges_minor ?? 0)}</span></div>
              <div className="flex justify-between"><span>Restaurant Charges</span><span>{formatMoney(totals.restaurant_charges_minor)}</span></div>
              <div className="flex justify-between">
                <span>
                  Delivery Fee
                  {typeof totals.distance_km === 'number' && Number.isFinite(totals.distance_km) && (
                    <span className="ml-1.5 text-[12px] text-muted-text">
                      ({totals.distance_km.toFixed(1)} km)
                    </span>
                  )}
                </span>
                <span>{formatMoney(totals.delivery_fee_minor)}</span>
              </div>
              <div className="flex justify-between"><span>Platform Fee</span><span>{formatMoney(totals.platform_fee_minor)}</span></div>
              <div className="flex justify-between"><span>Taxes</span><span>{formatMoney(totals.tax_minor)}</span></div>
              {totals.discount_minor > 0 && (
                <div className="flex justify-between text-success"><span>Discount (on items)</span><span>-{formatMoney(totals.discount_minor)}</span></div>
              )}
              <div className="flex justify-between font-headline text-headline-sm text-brand-dark pt-2 border-t border-brand-light">
                <span>Total Payable</span><span>{formatMoney(totals.total_minor)}</span>
              </div>
            </div>
          )}

          {!user && (
            <div className="rounded-xl bg-orange-tint/40 border border-brand-orange/30 p-3.5 flex items-start gap-2.5">
              <span className="material-symbols-outlined text-[20px] text-brand-orange shrink-0 mt-0.5">
                lock
              </span>
              <div className="min-w-0">
                <div className="font-label text-xs font-bold text-brand-dark">
                  Sign in required to place your order
                </div>
                <p className="font-body text-[11px] text-muted-text mt-0.5 leading-snug">
                  Your cart is saved. Sign in to add your delivery address and complete payment securely.
                </p>
              </div>
            </div>
          )}

          {error && <p className="font-body text-body-sm text-error">{error}</p>}

          <button
            type="button"
            disabled={placing}
            onClick={() => void handlePlaceOrder()}
            className="w-full py-3.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover disabled:opacity-50 transition-colors"
          >
            {placing ? 'Placing order...' : !user ? 'Sign in to Place Order' : 'Place Order'}
          </button>
        </div>
      </div>
    </div>
  );
};
