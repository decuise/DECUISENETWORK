import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isValidEmail } from '@decuise/validation';
import { apiClient, firebaseService, setPartnerToken } from '../lib/env';

interface VerifiedAgreementData {
  restaurant_id: string;
  name: string;
  address_line1: string;
  city: string;
  partner_name: string;
  email: string;
  agreement_status: string;
  status: string;
}

export const PartnerAgreementPage: React.FC = () => {
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const restaurantId = params.get('rest') || '';
  const token = params.get('token') || '';

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [verifiedData, setVerifiedData] = useState<VerifiedAgreementData | null>(null);
  const [restName, setRestName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);
  const [agreementAccepted, setAgreementAccepted] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!restaurantId || !token) {
    return (
      <div className="bg-surface-subtle min-h-screen flex items-center justify-center p-gutter-md">
        <main className="w-full max-w-md bg-surface border border-brand-light rounded-2xl p-6 text-center flex flex-col items-center gap-3 shadow-sm">
          <span className="w-12 h-12 rounded-full bg-red-50 text-red-600 inline-flex items-center justify-center">
            <span className="material-symbols-outlined text-[24px]">link_off</span>
          </span>
          <h1 className="font-headline text-lg font-bold text-brand-dark">Invalid Agreement Link</h1>
          <p className="text-xs text-muted-text">
            Please open the exact agreement link sent to your email address by DECuise Admin.
          </p>
          <Link to="/login" className="mt-1 px-5 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold">
            Go to Partner Sign In
          </Link>
        </main>
      </div>
    );
  }

  const handleVerifyCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) return setError('Please enter a valid email address.');
    if (!password.trim()) return setError('Please enter your password.');

    setLoading(true);
    try {
      setPartnerToken(null);
      await firebaseService.login(normalizedEmail, password.trim());
      const res = await apiClient.post<VerifiedAgreementData>('/api/v1/partner/agreement/verify', {
        restaurant_id: restaurantId,
        token,
        email: normalizedEmail,
      });
      if (res.data) {
        setVerifiedData(res.data);
        setRestName(res.data.name || '');
        setAddressLine1(res.data.address_line1 || '');
        setCity(res.data.city || '');
        setStep(2);
      }
    } catch (err) {
      await firebaseService.logout().catch(() => {});
      setError(err instanceof Error ? err.message : 'Unable to verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDetails = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (restName.trim().length < 2) return setError('Restaurant name is required.');
    if (addressLine1.trim().length < 2) return setError('Restaurant address is required.');
    if (!detailsConfirmed) return setError('Please confirm your restaurant name and address to continue.');
    setStep(3);
  };

  const handleAcceptAgreement = async () => {
    setError('');
    if (!agreementAccepted) return setError('Please check the box to accept the DECuise Partner Agreement.');
    setLoading(true);
    try {
      await apiClient.post('/api/v1/partner/agreement/accept', {
        restaurant_id: restaurantId,
        token,
        email: email.trim().toLowerCase(),
        name: restName.trim(),
        address_line1: addressLine1.trim(),
        city: city.trim(),
      });
      await firebaseService.logout().catch(() => {});
      setStep(4);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit agreement acceptance.');
    } finally {
      setLoading(false);
    }
  };

  const today = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="bg-surface-subtle text-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-md">
      <main className={`w-full ${step === 3 ? 'max-w-2xl' : 'max-w-md'} bg-surface border border-brand-light rounded-2xl p-6 md:p-8 shadow-sm flex flex-col gap-5`}>
        {/* Brand Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-sm">
            <img src="/decuise-logo.png" alt="decuIse" className="w-10 h-10 rounded-full object-cover shrink-0" />
            <span className="font-headline text-headline-sm text-brand-dark">decuIse</span>
            <span className="px-2 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">Partner</span>
          </div>
          {step < 4 && (
            <span className="text-[11px] font-label font-semibold text-muted-text uppercase">
              Step {step} of 3
            </span>
          )}
        </div>

        {/* Stepper */}
        {step < 4 && (
          <div className="flex items-center gap-2">
            {[
              { n: 1, label: 'Verify Login' },
              { n: 2, label: 'Confirm Details' },
              { n: 3, label: 'Sign Agreement' },
            ].map((s) => (
              <div key={s.n} className="flex-1 flex flex-col gap-1">
                <div className={`h-1.5 rounded-full ${step >= s.n ? 'bg-brand-orange' : 'bg-brand-light'}`} />
                <span className={`text-[10px] font-label font-semibold ${step >= s.n ? 'text-brand-orange' : 'text-muted-text'}`}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* STEP 1: Verify Partner Email & Password */}
        {step === 1 && (
          <form onSubmit={handleVerifyCredentials} className="flex flex-col gap-4">
            <div>
              <h1 className="font-headline text-xl font-bold text-brand-dark">Partner Verification</h1>
              <p className="text-xs text-muted-text mt-1">
                Sign in with your partner email and password to review your restaurant agreement.
              </p>
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Partner Email *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="partner@restaurant.com"
                required
                autoFocus
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Password *</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 pr-11 text-sm focus:outline-none focus:border-brand-orange"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>
            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify & Continue →'}
            </button>
          </form>
        )}

        {/* STEP 2: Confirm Restaurant Name & Address */}
        {step === 2 && (
          <form onSubmit={handleConfirmDetails} className="flex flex-col gap-4">
            <div>
              <h1 className="font-headline text-xl font-bold text-brand-dark">Confirm Restaurant Details</h1>
              <p className="text-xs text-muted-text mt-1">
                Please verify your restaurant name and full address before viewing the agreement.
              </p>
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Restaurant Name *</label>
              <input
                value={restName}
                onChange={(e) => setRestName(e.target.value)}
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Street Address *</label>
              <textarea
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                required
                rows={2}
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">City</label>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-subtle border border-brand-light cursor-pointer text-xs text-brand-dark">
              <input
                type="checkbox"
                checked={detailsConfirmed}
                onChange={(e) => setDetailsConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-brand-light text-brand-orange focus:ring-brand-orange"
              />
              <span>
                I confirm that the restaurant name and address above are accurate and belong to my business.
              </span>
            </label>

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setError('');
                }}
                className="px-4 py-3 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark"
              >
                ← Back
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold"
              >
                View Agreement →
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Official DECuise Partner Agreement */}
        {step === 3 && (
          <div className="flex flex-col gap-4">
            <div>
              <h1 className="font-headline text-xl font-bold text-brand-dark">
                DECuise Restaurant Partner Agreement
              </h1>
              <p className="text-xs text-muted-text mt-1">
                Effective Date: <strong className="text-brand-dark">{today}</strong>
              </p>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-2xl border border-brand-light bg-surface-subtle/60 p-4 text-xs leading-relaxed text-brand-dark space-y-3">
              <div className="p-3 rounded-xl bg-surface border border-brand-light grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <div className="text-[10px] font-label uppercase text-muted-text">Restaurant</div>
                  <div className="font-bold">{restName}</div>
                </div>
                <div>
                  <div className="text-[10px] font-label uppercase text-muted-text">Authorized Partner</div>
                  <div className="font-bold">{verifiedData?.partner_name || email}</div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-[10px] font-label uppercase text-muted-text">Registered Address</div>
                  <div>{[addressLine1, city].filter(Boolean).join(', ')}</div>
                </div>
              </div>

              <h3 className="font-headline font-bold text-xs">1. Partnership &amp; Platform Scope</h3>
              <p>
                DECuise provides a digital food ordering, discovery, and delivery-dispatch platform connecting
                customers with registered restaurants. By accepting this agreement, the Partner authorizes DECuise
                to list the restaurant, display its menu, and accept customer orders on its behalf.
              </p>

              <h3 className="font-headline font-bold text-xs">2. Food Quality, Safety &amp; Fulfillment</h3>
              <p>
                The Partner agrees to maintain valid food safety compliance, keep menu items and prices accurate,
                accept or reject incoming orders promptly, and prepare confirmed orders hygienically within the
                estimated preparation time.
              </p>

              <h3 className="font-headline font-bold text-xs">3. Pricing, Fees &amp; Settlements</h3>
              <p>
                Order payouts are settled according to the commission tier configured in the DECuise Partner
                Dashboard. Applicable taxes, refunds for partner-caused issues, and platform charges will be
                itemized clearly in the Sales &amp; Settlements section.
              </p>

              <h3 className="font-headline font-bold text-xs">4. Account Security &amp; Term</h3>
              <p>
                The Partner is responsible for safeguarding their login credentials. Either party may terminate
                this partnership by providing written notice through DECuise Support, subject to settlement of
                pending orders and balances.
              </p>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-orange-tint/20 border border-brand-orange/30 cursor-pointer text-xs text-brand-dark">
              <input
                type="checkbox"
                checked={agreementAccepted}
                onChange={(e) => setAgreementAccepted(e.target.checked)}
                className="mt-0.5 rounded border-brand-light text-brand-orange focus:ring-brand-orange"
              />
              <span>
                I have read and agree to the <strong>DECuise Restaurant Partner Agreement</strong> on behalf of{' '}
                <strong>{restName}</strong>.
              </span>
            </label>

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">
                {error}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setStep(2);
                  setError('');
                }}
                className="px-4 py-3 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark disabled:opacity-50"
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={loading || !agreementAccepted}
                onClick={() => void handleAcceptAgreement()}
                className="flex-1 py-3 rounded-full bg-emerald-600 text-white font-label text-sm font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                {loading ? 'Activating...' : 'Accept & Sign Agreement'}
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: Success */}
        {step === 4 && (
          <div className="text-center flex flex-col items-center gap-3 py-4">
            <span className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]">verified</span>
            </span>
            <h1 className="font-headline text-xl font-bold text-brand-dark">Agreement Signed!</h1>
            <p className="text-xs text-muted-text leading-relaxed max-w-xs">
              <strong className="text-brand-dark">{restName}</strong> is now{' '}
              <strong className="text-emerald-700">Active</strong> on decuIse. Sign in to manage your menu
              and start receiving live orders.
            </p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="mt-2 px-6 py-2.5 rounded-full bg-brand-orange text-white font-label text-xs font-bold"
            >
              Go to Partner Sign In
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
