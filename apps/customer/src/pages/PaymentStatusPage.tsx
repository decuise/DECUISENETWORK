import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Order } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';

type PaymentScreenState = 'verifying' | 'success' | 'failed';

export const PaymentStatusPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as { upiUrl?: string; checkoutUrl?: string; totalMinor?: number; itemCount?: number } | null) || null;

  const [order, setOrder] = useState<Order | null>(null);
  const [status, setStatus] = useState<PaymentScreenState>('verifying');
  const [upiLaunched, setUpiLaunched] = useState(false);

  const paymentLink = routeState?.upiUrl || routeState?.checkoutUrl || '';

  // Auto-open UPI app/link once if provided via state
  useEffect(() => {
    if (paymentLink && !upiLaunched) {
      setUpiLaunched(true);
      try {
        window.location.href = paymentLink;
      } catch {
        // User can tap the re-open button manually
      }
    }
  }, [paymentLink, upiLaunched]);

  // Poll backend for real payment confirmation
  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const checkOrder = async () => {
      try {
        const res = await apiClient.get<Order>(`/api/v1/orders/${id}`);
        if (cancelled) return;
        const ord = res.data ?? null;
        setOrder(ord);
        if (ord?.payment_status === 'PAID') {
          setStatus('success');
        } else if (ord?.payment_status === 'FAILED') {
          setStatus('failed');
        }
      } catch {
        // Keep polling while verifying
      }
    };

    void checkOrder();
    const timer = setInterval(() => {
      void checkOrder();
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id]);

  // Once payment succeeds, redirect cleanly to the live order tracking map screen
  useEffect(() => {
    if (status !== 'success' || !id) return;
    const t = setTimeout(() => {
      navigate(`/orders/${id}/track`, { replace: true });
    }, 1800);
    return () => clearTimeout(t);
  }, [status, id, navigate]);

  const itemCount = order?.items?.reduce((sum, it) => sum + it.quantity, 0) ?? routeState?.itemCount ?? 1;
  const totalMinor = order?.total_minor ?? routeState?.totalMinor ?? 0;

  if (status === 'success') {
    return (
      <div className="min-h-screen bg-brand-white flex flex-col items-center justify-center px-6 text-center">
        <div className="w-32 h-32 rounded-full bg-orange-tint flex items-center justify-center animate-[pulse_1.8s_ease-in-out_infinite]">
          <div className="w-24 h-24 rounded-full bg-brand-orange flex items-center justify-center shadow-lg">
            <span className="material-symbols-outlined text-[52px] text-white" style={{ fontVariationSettings: "'wght' 700" }}>
              check
            </span>
          </div>
        </div>
        <h1 className="font-display text-[24px] font-bold text-brand-dark mt-6">
          Payment Successful!
        </h1>
        <p className="font-body text-body-sm text-muted-text mt-1.5">
          Redirecting to your live order tracking map...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-white flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-10 bg-brand-white border-b border-brand-light px-4 py-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(`/orders/${id}/track`)}
          aria-label="Back to order"
          className="w-9 h-9 rounded-full inline-flex items-center justify-center text-brand-dark hover:bg-surface-subtle transition-colors"
        >
          <span className="material-symbols-outlined text-[22px]">arrow_back</span>
        </button>
        <div className="min-w-0">
          <div className="font-headline text-[15px] font-extrabold text-brand-dark tracking-tight uppercase leading-tight">
            Payment Details
          </div>
          <div className="font-body text-[12px] text-muted-text leading-snug tabular-nums">
            {itemCount} {itemCount === 1 ? 'item' : 'items'}. Total: {formatMoney(totalMinor)}
          </div>
        </div>
      </header>

      {/* Center Spinner State */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        {status === 'failed' ? (
          <>
            <div className="w-28 h-28 rounded-full bg-red-50 flex items-center justify-center">
              <div className="w-20 h-20 rounded-full bg-error flex items-center justify-center">
                <span className="material-symbols-outlined text-[42px] text-white">close</span>
              </div>
            </div>
            <h1 className="font-display text-[24px] font-bold text-brand-dark mt-6">Payment Failed</h1>
            <p className="font-body text-body-sm text-muted-text mt-1.5 max-w-xs">
              We couldn&apos;t confirm your UPI payment. Please try again or pay on delivery.
            </p>
            <div className="flex flex-col gap-2.5 w-full max-w-xs mt-6">
              {paymentLink && (
                <a
                  href={paymentLink}
                  className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-label-md text-center"
                >
                  Retry UPI Payment
                </a>
              )}
              <button
                type="button"
                onClick={() => navigate(`/orders/${id}/track`, { replace: true })}
                className="w-full py-3 rounded-full bg-surface-subtle border border-brand-light text-brand-dark font-label text-label-md"
              >
                View Order
              </button>
            </div>
          </>
        ) : (
          <>
            <div
              className="w-32 h-32 rounded-full border-[10px] border-orange-tint border-t-brand-orange animate-spin"
              role="status"
              aria-label="Verifying payment"
            />
            <h1 className="font-display text-[26px] font-extrabold text-brand-dark mt-8">Hold On!</h1>
            <p className="font-body text-[15px] text-muted-text mt-2">
              We are verifying your payment status.
            </p>

            <div className="flex flex-col gap-2.5 mt-7 w-full max-w-[240px]">
              {paymentLink && (
                <a
                  href={paymentLink}
                  className="w-full py-2.5 rounded-full bg-brand-orange text-white font-label text-label-sm text-center hover:brightness-95 transition-all"
                >
                  Open UPI App
                </a>
              )}
              <button
                type="button"
                onClick={() => navigate(`/orders/${id}/track`, { replace: true })}
                className="w-full py-2 rounded-full text-muted-text hover:text-brand-dark font-label text-[12px]"
              >
                Go to Order Tracking
              </button>
            </div>
          </>
        )}
      </main>

      {/* Bottom Warning Note */}
      {status === 'verifying' && (
        <footer className="px-6 pb-[max(2rem,env(safe-area-inset-bottom))] text-center">
          <p className="font-body text-[13px] text-muted-text max-w-xs mx-auto leading-relaxed">
            <strong className="text-brand-dark font-semibold">Note:</strong> Do not hit back button or close this
            screen until the transaction is complete
          </p>
        </footer>
      )}
    </div>
  );
};
