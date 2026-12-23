import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { CartCalculationResponse, PaymentMethod, PublicPaymentConfig, UserAddress } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export const CartAndCheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { restaurantId, restaurantName, items, updateQty, removeItem, clearCart } = useCart();

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>(undefined);
  const [totals, setTotals] = useState<CartCalculationResponse | null>(null);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [addressId, setAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH_ON_DELIVERY');
  const [payConfig, setPayConfig] = useState<PublicPaymentConfig | null>(null);
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [error, setError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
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
      });
      setTotals(res.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate cart');
    }
  };

  useEffect(() => {
    void recalculate(appliedCoupon);
  }, [items, restaurantId, appliedCoupon]);

  useEffect(() => {
    apiClient.get<PublicPaymentConfig>('/api/v1/payments/config').then((res) => {
      if (res.data) {
        setPayConfig(res.data);
        if (res.data.cod_enabled) setPaymentMethod('CASH_ON_DELIVERY');
        else if (res.data.upi_enabled) setPaymentMethod('ONLINE_WALLET');
        else if (res.data.youpi_enabled || res.data.ownpay_enabled) setPaymentMethod('ONLINE_CARD');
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

  const handlePlaceOrder = async () => {
    if (!user) return navigate('/login');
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
          redirect_url: `${window.location.origin}/orders/${orderId}/track`,
          cancel_url: `${window.location.origin}/cart`,
        });
        if (payInit.data?.checkout_url) {
          const parsedUrl = new URL(payInit.data.checkout_url);
          if (parsedUrl.protocol !== 'https:' && !import.meta.env.DEV) {
            throw new Error('Unsafe payment redirect URL blocked');
          }
          clearCart();
          window.location.href = parsedUrl.toString();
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
            <label className="block font-label text-label-md text-brand-dark mb-1.5">Delivery Address</label>
            <select
              value={addressId}
              onChange={(e) => setAddressId(e.target.value)}
              className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2.5 text-body-md focus:border-brand-dark focus:ring-0"
            >
              {addresses.length === 0 && <option value="">No saved address — add one</option>}
              {addresses.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} — {a.line1}, {a.city}
                </option>
              ))}
            </select>
            {user && (
              <button
                type="button"
                onClick={() => navigate('/addresses')}
                className="mt-2 font-label text-label-sm text-on-orange-tint hover:underline"
              >
                + Add a delivery address
              </button>
            )}
          </div>

          <div>
            <label className="block font-label text-label-md text-brand-dark mb-1.5">Payment Method</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2.5 text-body-md focus:border-brand-dark focus:ring-0"
            >
              {(payConfig?.cod_enabled ?? true) && (
                <option value="CASH_ON_DELIVERY">Cash on Delivery (Zero Fee)</option>
              )}
              {(payConfig?.upi_enabled ?? true) && (
                <option value="ONLINE_WALLET">Direct UPI / Wallet (Zero Fee)</option>
              )}
              {(payConfig?.youpi_enabled || payConfig?.ownpay_enabled) && (
                <option value="ONLINE_CARD">
                  {payConfig?.youpi_enabled ? 'YouPI Pay — Instant UPI Gateway (Zero Fee)' : 'Online Payment Gateway'}
                </option>
              )}
            </select>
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
                            <img
                              src={qrDataUrl}
                              alt="UPI Payment QR"
                              className="w-36 h-36 rounded border border-brand-light bg-white p-1.5"
                            />
                          )}
                          <div className="flex flex-col gap-2 flex-1">
                            <div className="font-label text-label-md text-brand-dark">
                              Payable Amount: {formatMoney(totals.total_minor)}
                            </div>
                            <a
                              href={upiUrl}
                              className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm hover:bg-orange-hover"
                            >
                              Open UPI App ({formatMoney(totals.total_minor)})
                            </a>
                            <span className="font-body text-[11px] text-muted-text">
                              Amount is locked to {formatMoney(totals.total_minor)}. Complete payment in your UPI app, then click Place Order.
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
              <div className="flex justify-between"><span>Restaurant Charges</span><span>{formatMoney(totals.restaurant_charges_minor)}</span></div>
              <div className="flex justify-between"><span>Delivery Fee</span><span>{formatMoney(totals.delivery_fee_minor)}</span></div>
              <div className="flex justify-between"><span>Platform Fee</span><span>{formatMoney(totals.platform_fee_minor)}</span></div>
              <div className="flex justify-between"><span>Taxes</span><span>{formatMoney(totals.tax_minor)}</span></div>
              {totals.discount_minor > 0 && (
                <div className="flex justify-between text-success"><span>Discount</span><span>-{formatMoney(totals.discount_minor)}</span></div>
              )}
              <div className="flex justify-between font-headline text-headline-sm text-brand-dark pt-2 border-t border-brand-light">
                <span>Total Payable</span><span>{formatMoney(totals.total_minor)}</span>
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
            {placing ? 'Placing order...' : 'Place Order'}
          </button>
        </div>
      </div>
    </div>
  );
};
