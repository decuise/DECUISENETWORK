import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FoodCategory, MenuItem, NotificationItem, Order, Restaurant, RestaurantSettlement, SupportTicket } from '@decuise/shared-types';
import { RealtimeClient } from '@decuise/api-client';
import { formatMoney, isValidEmail } from '@decuise/validation';
import { apiClient, ENV, firebaseService, getAuthToken } from '../lib/env';
import { useAuth } from '../context/AuthContext';
import { PartnerMapPickerModal } from '../components/PartnerMapPicker';
import { uploadFoodImageToSupabase } from '../lib/supabaseImage';

export const PartnerLoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCreatePopup, setShowCreatePopup] = useState(false);
  const [existsPopup, setExistsPopup] = useState<{ email?: string; message: string } | null>(null);

  const checkEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized)) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post<{
        exists: boolean;
        email: string;
        role_match?: boolean;
        existing_portal?: string;
      }>(
        '/api/v1/auth/check-email',
        { email: normalized, expected_role: 'RESTAURANT' }
      );
      setEmail(normalized);
      if (!res.data?.exists) {
        setShowCreatePopup(true);
      } else if (res.data.role_match === false) {
        const portal = res.data.existing_portal;
        setExistsPopup({
          email: normalized,
          message: portal
            ? `This email is already registered as a ${portal} account. Each email can only be used on one DECuise portal. Please use a different email for Restaurant Partner.`
            : 'This email is already registered on another DECuise portal. Please use a different email for Restaurant Partner.',
        });
      } else {
        setPassword('');
        setStep('password');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!password.trim()) {
      setError('Please enter your password.');
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid email or password.';
      if (msg.toLowerCase().includes('already registered') || msg.toLowerCase().includes('one decuise portal')) {
        setExistsPopup({ email: email.trim().toLowerCase(), message: msg });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface-subtle text-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-md">
      <main className="w-full max-w-md bg-surface border border-brand-light rounded-2xl p-gutter-lg md:p-gutter-xl shadow-sm flex flex-col gap-5">
        <div className="flex items-center gap-gutter-sm">
          <img src="/decuise-logo.png" alt="decuIse" className="w-10 h-10 rounded-full object-cover shrink-0" />
          <span className="font-headline text-headline-sm text-brand-dark">decuIse</span>
          <span className="px-2 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">Partner</span>
        </div>

        <div>
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-brand-dark">
            {step === 'email' ? 'Partner Sign In' : 'Enter Password'}
          </h1>
          <p className="font-body text-body-md text-muted-text mt-1">
            {step === 'email'
              ? 'Enter your restaurant email to continue.'
              : 'Sign in to manage live orders, menu, and settlements.'}
          </p>
        </div>

        {step === 'email' ? (
          <form onSubmit={checkEmail} className="flex flex-col gap-4">
            <div>
              <label className="block font-label text-label-md text-brand-dark mb-1.5">Email Address</label>
              <input
                type="email"
                placeholder="partner@restaurant.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md focus:outline-none focus:border-brand-orange"
              />
            </div>
            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 font-body text-xs font-semibold">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover disabled:opacity-50"
            >
              {loading ? 'Checking email...' : 'Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={submitPassword} className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-brand-light">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[18px] text-emerald-600">check_circle</span>
                <span className="text-xs font-semibold text-brand-dark truncate">{email}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setPassword('');
                  setError('');
                }}
                className="font-label text-xs font-semibold text-brand-orange hover:underline shrink-0"
              >
                Change
              </button>
            </div>

            <div>
              <label className="block font-label text-label-md text-brand-dark mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoFocus
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 pr-11 text-body-md focus:outline-none focus:border-brand-orange"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 font-body text-xs font-semibold">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-brand-light text-center text-xs text-muted-text">
          New restaurant partner?{' '}
          <Link
            to={email.trim() ? `/register?email=${encodeURIComponent(email.trim().toLowerCase())}` : '/register'}
            className="font-semibold text-brand-orange hover:underline"
          >
            Create account
          </Link>
        </div>
      </main>

      {/* Account Not Found -> Create Account Popup */}
      {showCreatePopup && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setShowCreatePopup(false)}
        >
          <div
            className="bg-surface w-full max-w-sm rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-orange-tint/60 text-brand-orange inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">storefront</span>
              </span>
              <div>
                <h2 className="font-headline text-base font-bold text-brand-dark">Account Not Found</h2>
                <p className="text-xs text-muted-text mt-1 leading-relaxed">
                  No account exists for <strong className="text-brand-dark break-all">{email}</strong>.
                  Do you want to create a new Restaurant Partner account?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreatePopup(false)}
                className="px-4 py-2 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreatePopup(false);
                  navigate(`/register?email=${encodeURIComponent(email)}`);
                }}
                className="px-5 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold hover:opacity-95"
              >
                Create Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Account Already Created Popup */}
      {existsPopup && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setExistsPopup(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-surface w-full max-w-sm rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-orange-tint/60 text-brand-orange inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">account_circle_off</span>
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-base font-bold text-brand-dark">Account Already Created</h2>
                {existsPopup.email && (
                  <p className="font-mono text-[11px] font-semibold text-brand-dark break-all mt-0.5">
                    {existsPopup.email}
                  </p>
                )}
                <p className="text-xs text-muted-text mt-1 leading-relaxed">{existsPopup.message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExistsPopup(null)}
                className="px-5 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold hover:opacity-95"
              >
                Use Another Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const PartnerRegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const initialEmail = new URLSearchParams(window.location.search).get('email') || '';
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [restaurantName, setRestaurantName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const [existsPopup, setExistsPopup] = useState<{ email?: string; message: string } | null>(null);

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) return setError('Please enter your full name.');
    if (!isValidEmail(email)) return setError('Please enter a valid email address.');
    const normalized = email.trim().toLowerCase();
    setLoading(true);
    try {
      const check = await apiClient.post<{
        exists: boolean;
        role_match?: boolean;
        existing_portal?: string;
      }>('/api/v1/auth/check-email', {
        email: normalized,
        expected_role: 'RESTAURANT',
      });
      if (check.data?.exists) {
        const portal = check.data.existing_portal;
        setExistsPopup({
          email: normalized,
          message:
            portal && check.data.role_match === false
              ? `This email is already registered as a ${portal} account. Each email can only be used on one DECuise portal. Please use a different email.`
              : 'An account with this email is already created. Please sign in or use a different email address.',
        });
        return;
      }
      await apiClient.post('/api/v1/auth/send-email-otp', {
        email: normalized,
      });
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (otp.trim().length !== 6) return setError('Enter the 6-digit code sent to your email.');
    setLoading(true);
    try {
      await apiClient.post('/api/v1/auth/verify-email-otp', {
        email: email.trim().toLowerCase(),
        code: otp.trim(),
      });
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  };

  const savePasswordStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.trim().length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setStep(4);
  };

  const submitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (restaurantName.trim().length < 2) return setError('Please enter your restaurant name.');
    setLoading(true);
    try {
      await firebaseService.register(email.trim().toLowerCase(), password.trim());
      const res = await apiClient.post<{ message?: string }>('/api/v1/auth/partner-register', {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        restaurant_name: restaurantName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        address_line1: addressLine1.trim(),
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
      });
      await firebaseService.logout().catch(() => {});
      setDoneMsg(
        res.data?.message ||
          'Your restaurant partner account has been submitted and is awaiting admin approval.'
      );
      setStep(5);
    } catch (err) {
      await firebaseService.logout().catch(() => {});
      const msg = err instanceof Error ? err.message : 'Unable to create partner account.';
      const lower = msg.toLowerCase();
      if (
        lower.includes('already registered') ||
        lower.includes('already in use') ||
        lower.includes('email-already-in-use') ||
        lower.includes('one portal')
      ) {
        setExistsPopup({
          email: email.trim().toLowerCase(),
          message: lower.includes('email-already-in-use')
            ? 'This email is already registered with another DECuise account. Each email can only be used on one portal.'
            : msg,
        });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-surface-subtle text-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-md">
      <main className="w-full max-w-md bg-surface border border-brand-light rounded-2xl p-gutter-lg md:p-gutter-xl shadow-sm flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-gutter-sm">
            <img src="/decuise-logo.png" alt="decuIse" className="w-10 h-10 rounded-full object-cover shrink-0" />
            <span className="font-headline text-headline-sm text-brand-dark">decuIse</span>
            <span className="px-2 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">Partner</span>
          </div>
          {step < 5 && (
            <Link to="/login" className="font-label text-xs font-semibold text-muted-text hover:text-brand-dark">
              Sign In
            </Link>
          )}
        </div>

        {step >= 2 && step <= 4 && (
          <div className="flex items-center gap-1.5">
            {[
              { n: 2, label: 'Verify' },
              { n: 3, label: 'Password' },
              { n: 4, label: 'Restaurant' },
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

        {step === 1 && (
          <form onSubmit={sendOtp} className="flex flex-col gap-4">
            <div>
              <h1 className="font-headline text-xl font-bold text-brand-dark">Create Partner Account</h1>
              <p className="text-xs text-muted-text mt-1">Verify your email to register your restaurant on decuIse.</p>
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Owner / Manager Full Name *</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Ravi Kumar"
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Email Address *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="partner@restaurant.com"
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>
            {error && <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">{error}</p>}
            <button type="submit" disabled={loading} className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold disabled:opacity-50">
              {loading ? 'Sending OTP...' : 'Send Email OTP →'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={verifyOtp} className="flex flex-col gap-4">
            <div>
              <h1 className="font-headline text-xl font-bold text-brand-dark">Verify Your Email</h1>
              <p className="text-xs text-muted-text mt-1">Enter the 6-digit OTP sent to <strong className="text-brand-dark">{email}</strong>.</p>
            </div>
            <input
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              maxLength={6}
              inputMode="numeric"
              required
              autoFocus
              className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-3 text-center tracking-[0.4em] text-lg font-mono font-bold focus:outline-none focus:border-brand-orange"
            />
            {error && <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">{error}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => setStep(1)} className="px-4 py-3 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark">
                ← Back
              </button>
              <button type="submit" disabled={loading} className="flex-1 py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold disabled:opacity-50">
                {loading ? 'Verifying...' : 'Verify OTP'}
              </button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={savePasswordStep} className="flex flex-col gap-4">
            <div>
              <h1 className="font-headline text-xl font-bold text-brand-dark">Set Your Password</h1>
              <p className="text-xs text-muted-text mt-1">Create a secure password to sign in to your Partner dashboard.</p>
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Password *</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 pr-11 text-sm focus:outline-none focus:border-brand-orange"
                />
                <button type="button" onClick={() => setShowPass((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text">
                  <span className="material-symbols-outlined text-[18px]">{showPass ? 'visibility_off' : 'visibility'}</span>
                </button>
              </div>
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Confirm Password *</label>
              <input
                type={showPass ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>
            {error && <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">{error}</p>}
            <button type="submit" className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold">
              Continue →
            </button>
          </form>
        )}

        {step === 4 && (
          <form onSubmit={submitRegistration} className="flex flex-col gap-3.5">
            <div>
              <h1 className="font-headline text-xl font-bold text-brand-dark">Restaurant Details</h1>
              <p className="text-xs text-muted-text mt-1">Tell us about your restaurant to complete registration.</p>
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Restaurant Name *</label>
              <input
                value={restaurantName}
                onChange={(e) => setRestaurantName(e.target.value)}
                placeholder="e.g. Royal Biryani House"
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Contact Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowMapPicker(true)}
              className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-label font-semibold flex items-center justify-between gap-2 transition-colors ${
                latitude && longitude
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-orange-tint/25 border-dashed border-brand-orange/60 text-brand-orange hover:bg-orange-tint/40'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]">
                  {latitude && longitude ? 'where_to_vote' : 'add_location_alt'}
                </span>
                <span>
                  {latitude && longitude
                    ? `Location pinned (${Number(latitude).toFixed(4)}, ${Number(longitude).toFixed(4)})`
                    : 'Pin Restaurant on Map to Auto-Fill Address'}
                </span>
              </span>
              <span className="underline text-[11px] shrink-0">
                {latitude && longitude ? 'Change' : 'Open Map'}
              </span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1">City</label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bhimavaram"
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1">Address Line</label>
                <input
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="Street / Landmark"
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm focus:outline-none focus:border-brand-orange"
                />
              </div>
            </div>
            {error && <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-3 py-2 text-xs font-semibold">{error}</p>}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setStep(3)} className="px-4 py-3 rounded-full bg-surface border border-brand-light font-label text-xs font-bold text-brand-dark">
                ← Back
              </button>
              <button type="submit" disabled={loading} className="flex-1 py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold disabled:opacity-50">
                {loading ? 'Submitting...' : 'Create Partner Account'}
              </button>
            </div>
          </form>
        )}

        {step === 5 && (
          <div className="text-center flex flex-col items-center gap-3 py-4">
            <span className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]">check_circle</span>
            </span>
            <h1 className="font-headline text-xl font-bold text-brand-dark">Application Submitted!</h1>
            <p className="text-xs text-muted-text leading-relaxed max-w-xs">{doneMsg}</p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="mt-2 px-6 py-2.5 rounded-full bg-brand-orange text-white font-label text-xs font-bold"
            >
              Back to Partner Sign In
            </button>
          </div>
        )}
      </main>

      {showMapPicker && (
        <PartnerMapPickerModal
          initialLat={latitude}
          initialLng={longitude}
          onConfirm={(nextLat, nextLng, fullAddress) => {
            setLatitude(nextLat);
            setLongitude(nextLng);
            const parts = fullAddress
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean);
            if (parts.length > 0) {
              setAddressLine1(parts.slice(0, 2).join(', '));
              // Prefer town/city part (skip trailing country/postcode)
              const nonCountry = parts.filter((p) => !/^india$/i.test(p) && !/^\d{5,6}$/.test(p));
              const guessCity =
                nonCountry.length >= 3
                  ? nonCountry[nonCountry.length - 2]
                  : nonCountry[nonCountry.length - 1];
              if (guessCity && !city.trim()) setCity(guessCity);
              else if (guessCity) setCity(guessCity);
            }
            setShowMapPicker(false);
          }}
          onClose={() => setShowMapPicker(false)}
        />
      )}

      {existsPopup && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setExistsPopup(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-surface w-full max-w-sm rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-full bg-orange-tint/60 text-brand-orange inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]">account_circle_off</span>
              </span>
              <div className="min-w-0">
                <h2 className="font-headline text-base font-bold text-brand-dark">Account Already Created</h2>
                {existsPopup.email && (
                  <p className="font-mono text-[11px] font-semibold text-brand-dark break-all mt-0.5">
                    {existsPopup.email}
                  </p>
                )}
                <p className="text-xs text-muted-text mt-1 leading-relaxed">{existsPopup.message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExistsPopup(null)}
                className="px-5 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold hover:opacity-95"
              >
                Use Another Email
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const PartnerForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <div className="bg-surface-subtle min-h-screen flex items-center justify-center p-gutter-md">
      <main className="w-full max-w-md bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
        <h1 className="font-headline text-headline-md text-brand-dark">Reset Partner Password</h1>
        {sent ? (
          <p className="font-body text-body-md">Reset instructions sent to {email}.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (firebaseService.isConfigured) await firebaseService.sendPasswordReset(email);
              setSent(true);
            }}
            className="flex flex-col gap-4"
          >
            <input type="email" placeholder="Partner email" value={email} onChange={(e) => setEmail(e.target.value)} required className="rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md" />
            <button type="submit" className="py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Send Reset Link</button>
          </form>
        )}
      </main>
    </div>
  );
};

const OrderActionButtons: React.FC<{ order: Order; onUpdated: () => Promise<void> }> = ({ order, onUpdated }) => {
  const transition = async (status: string) => {
    await apiClient.post(`/api/v1/partner/orders/${order.id}/status`, { status });
    await onUpdated();
  };

  if (order.status === 'PENDING') {
    return (
      <div className="flex gap-2">
        <button type="button" onClick={() => void transition('CONFIRMED')} className="px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">Accept</button>
        <button type="button" onClick={() => void transition('CANCELLED')} className="px-3.5 py-1.5 rounded-full bg-error text-on-error font-label text-label-sm">Reject</button>
      </div>
    );
  }
  if (order.status === 'CONFIRMED') {
    return <button type="button" onClick={() => void transition('PREPARING')} className="px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm">Start Preparing</button>;
  }
  if (order.status === 'PREPARING') {
    return <button type="button" onClick={() => void transition('READY_FOR_PICKUP')} className="px-3.5 py-1.5 rounded-full bg-brand-purple text-brand-white font-label text-label-sm">Ready for Pickup</button>;
  }
  return <span className="font-body text-body-sm text-muted-text">—</span>;
};

interface PartnerDashboardCharts {
  orders_by_status?: Array<{ status: string; count: number }>;
  orders_by_payment?: Array<{ method: string; count: number; total_minor: number }>;
  category_sales?: Array<{ category: string; items_sold: number; revenue_minor: number }>;
  top_recipes?: Array<{ recipe_name: string; qty_sold: number; revenue_minor: number }>;
  daily_orders?: Array<{ day: string; orders: number; sales_minor: number }>;
}

const PartnerDonutChart: React.FC<{
  segments: Array<{ label: string; value: number; color: string; display: string }>;
  centerLabel: string;
  centerValue: string;
}> = ({ segments, centerLabel, centerValue }) => {
  const total = segments.reduce((s, x) => s + Math.max(0, x.value), 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle cx="70" cy="70" r={r} fill="none" stroke="#EBEBEB" strokeWidth="18" />
          {total > 0 &&
            segments.map((seg) => {
              const frac = Math.max(0, seg.value) / total;
              const dash = frac * c;
              const el = (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-label text-[10px] uppercase text-muted-text">{centerLabel}</span>
          <span className="font-headline text-title-md text-brand-dark tabular-nums">{centerValue}</span>
        </div>
      </div>
      <div className="flex-1 w-full flex flex-col gap-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((Math.max(0, seg.value) / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-2 text-body-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="text-brand-dark truncate">{seg.label}</span>
              </div>
              <span className="font-mono text-mono-sm font-semibold tabular-nums text-brand-dark shrink-0">
                {seg.display} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PartnerDashboardPage: React.FC = () => {
  const [data, setData] = useState<{ restaurant: Restaurant; stats: Record<string, number>; charts?: PartnerDashboardCharts } | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingKitchen, setTogglingKitchen] = useState(false);

  const load = async () => {
    try {
      const [dRes, oRes] = await Promise.all([
        apiClient.get<{ restaurant: Restaurant; stats: Record<string, number>; charts?: PartnerDashboardCharts }>('/api/v1/partner/dashboard'),
        apiClient.get<Order[]>('/api/v1/orders'),
      ]);
      setData(dRes.data ?? null);
      setOrders(oRes.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!data?.restaurant?.id) return;
    const rt = new RealtimeClient({
      wsBaseUrl: ENV.wsBaseUrl,
      channel: `restaurant:${data.restaurant.id}`,
      getToken: getAuthToken,
      onEvent: () => void load(),
      onPollFallback: load,
      pollIntervalMs: 8000,
    });
    rt.start();
    return () => rt.stop();
  }, [data?.restaurant?.id]);

  if (loading) return <div className="p-8 text-muted-text">Loading partner overview...</div>;
  if (!data) return <div className="p-8 text-muted-text">Unable to load restaurant dashboard.</div>;

  const isKitchenOnline = Boolean(data.restaurant.is_open);

  const handleToggleKitchenStatus = async () => {
    setTogglingKitchen(true);
    try {
      await apiClient.put('/api/v1/partner/profile', { is_open: !isKitchenOnline });
      await load();
    } finally {
      setTogglingKitchen(false);
    }
  };

  const statusRows = data.charts?.orders_by_status ?? [];
  const maxStatusCount = Math.max(1, ...statusRows.map((s) => Number(s.count)));

  const paymentRows = data.charts?.orders_by_payment ?? [];
  const paymentColors = ['#EB3E00', '#5E00EB', '#1F1E00'];
  const paymentSegments = paymentRows.map((p, idx) => ({
    label: String(p.method).replace(/_/g, ' '),
    value: Number(p.count),
    color: paymentColors[idx % paymentColors.length],
    display: `${p.count} (${formatMoney(Number(p.total_minor))})`,
  }));

  const recipeRows = data.charts?.top_recipes ?? [];
  const maxRecipeQty = Math.max(1, ...recipeRows.map((r) => Number(r.qty_sold)));

  const categoryRows = data.charts?.category_sales ?? [];
  const maxCatRev = Math.max(1, ...categoryRows.map((c) => Number(c.revenue_minor)));

  const dailyRows = data.charts?.daily_orders ?? [];
  const maxDailyOrders = Math.max(1, ...dailyRows.map((d) => Number(d.orders)));

  const totalOrdersCount = Number(data.stats.total_orders ?? orders.length ?? 0);
  const completedCount = Number(data.stats.completed_orders ?? 0);
  const grossSalesMinor = Number(data.stats.gross_sales_minor ?? 0);
  const completionRate = totalOrdersCount > 0 ? Math.round((completedCount / totalOrdersCount) * 100) : 0;
  const avgOrderValue = completedCount > 0 ? Math.round(grossSalesMinor / completedCount) : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Kitchen Online / Offline Banner Card */}
      <div
        className={`relative overflow-hidden rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm transition-colors ${
          isKitchenOnline
            ? 'bg-gradient-to-r from-[#F2FAF4] via-brand-white to-[#FFF3EC] border-success/25'
            : 'bg-gradient-to-r from-[#FDF2F2] via-brand-white to-surface-subtle border-error/25'
        }`}
      >
        <div className="relative z-10 flex items-start sm:items-center gap-3.5">
          <span className="relative flex h-4 w-4 mt-1 sm:mt-0 shrink-0">
            {isKitchenOnline && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-50" />
            )}
            <span
              className={`relative inline-flex rounded-full h-4 w-4 border-2 border-white shadow-sm ${
                isKitchenOnline ? 'bg-success' : 'bg-error'
              }`}
            />
          </span>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-[19px] font-bold text-brand-dark tracking-tight">
                {data.restaurant.name}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold uppercase tracking-wide ${
                  isKitchenOnline
                    ? 'bg-success/15 text-success'
                    : 'bg-error/15 text-error'
                }`}
              >
                {isKitchenOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="font-body text-body-sm text-muted-text mt-0.5">
              {isKitchenOnline
                ? 'Your restaurant is live and accepting orders.'
                : 'Hidden from home feed. Shows as Offline when customers search.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={togglingKitchen}
          onClick={() => void handleToggleKitchenStatus()}
          className={`relative z-10 self-start sm:self-center inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full font-label text-label-md font-semibold shadow-sm transition-all shrink-0 disabled:opacity-60 ${
            isKitchenOnline
              ? 'bg-brand-orange hover:bg-orange-hover text-on-brand-orange'
              : 'bg-success hover:opacity-95 text-on-success'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {isKitchenOnline ? 'pause_circle' : 'play_circle'}
          </span>
          <span>
            {togglingKitchen
              ? 'Updating...'
              : isKitchenOnline
                ? 'Go Offline'
                : 'Go Online'}
          </span>
        </button>
      </div>

      {/* 4 KPI Summary Cards (Overview Categories in New UI) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          to="/live-orders"
          className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm hover:border-brand-orange/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">shopping_bag</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text uppercase">New Orders</div>
            <div className="font-display text-[28px] leading-tight font-bold text-brand-orange tabular-nums">
              {data.stats.new_orders ?? 0}
            </div>
            <div className="font-body text-[11px] text-muted-text">Open Live Orders &rsaquo;</div>
          </div>
        </Link>

        <Link
          to="/live-orders"
          className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm hover:border-brand-purple/40 transition-colors flex items-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-purple-tint text-brand-purple inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">skillet</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text uppercase">Active Kitchen</div>
            <div className="font-display text-[28px] leading-tight font-bold text-brand-dark tabular-nums">
              {data.stats.active_orders ?? 0}
            </div>
            <div className="font-body text-[11px] text-muted-text">Preparing now &rsaquo;</div>
          </div>
        </Link>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex items-center gap-3.5">
          <span className="w-12 h-12 rounded-2xl bg-success/10 text-success inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">check_circle</span>
          </span>
          <div>
            <div className="font-label text-label-sm text-muted-text uppercase">Completed</div>
            <div className="font-display text-[28px] leading-tight font-bold text-success tabular-nums">
              {completedCount}
            </div>
            <div className="font-body text-[11px] text-muted-text">
              {totalOrdersCount > 0 ? `${completionRate}% of ${totalOrdersCount} orders` : 'No orders yet'}
            </div>
          </div>
        </div>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex items-center gap-3.5">
          <span className="w-12 h-12 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]">currency_rupee</span>
          </span>
          <div className="min-w-0">
            <div className="font-label text-label-sm text-muted-text uppercase">Gross Sales</div>
            <div className="font-display text-[24px] leading-tight font-bold text-brand-dark tabular-nums truncate">
              {formatMoney(grossSalesMinor)}
            </div>
            <div className="font-body text-[11px] text-muted-text">
              {completedCount > 0 ? `Avg. ${formatMoney(avgOrderValue)} / order` : 'Ready for first sale'}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Live Orders', desc: 'Accept & prepare', icon: 'bolt', to: '/live-orders', tone: 'text-brand-orange bg-orange-tint' },
          { label: 'Menu & Dishes', desc: 'Edit items & prices', icon: 'restaurant_menu', to: '/menu', tone: 'text-brand-purple bg-purple-tint' },
          { label: 'Operating Hours', desc: 'Schedule open times', icon: 'schedule', to: '/hours', tone: 'text-success bg-success/10' },
          { label: 'Settlements', desc: 'Track sales & payouts', icon: 'account_balance_wallet', to: '/finance', tone: 'text-brand-dark bg-surface-subtle' },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="bg-brand-white border border-brand-light rounded-2xl p-3.5 shadow-sm hover:border-brand-orange/40 transition-colors flex items-center gap-3"
          >
            <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${item.tone}`}>
              <span className="material-symbols-outlined text-[19px]">{item.icon}</span>
            </span>
            <div className="min-w-0">
              <div className="font-label text-label-sm text-brand-dark font-semibold truncate">{item.label}</div>
              <div className="font-body text-[11px] text-muted-text truncate">{item.desc}</div>
            </div>
          </Link>
        ))}
      </div>

      {/* Restaurant Analytics & Visual Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-brand-white border border-brand-light rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Orders by Status</h2>
            <p className="font-body text-body-sm text-muted-text">Breakdown of all orders for {data.restaurant.name}</p>
          </div>
          {statusRows.length === 0 ? (
            <p className="text-body-sm text-muted-text">No order data yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {statusRows.map((s) => {
                const count = Number(s.count);
                const pct = Math.round((count / maxStatusCount) * 100);
                const color = s.status === 'DELIVERED' ? '#2E7D32' : s.status === 'CANCELLED' ? '#D32F2F' : '#EB3E00';
                return (
                  <div key={s.status} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-label text-label-sm text-brand-dark">{String(s.status).replace(/_/g, ' ')}</span>
                      <span className="font-mono text-mono-sm font-bold tabular-nums">{count}</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(pct, 4)}%`, backgroundColor: color }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Payment Methods</h2>
            <p className="font-body text-body-sm text-muted-text">Online vs Cash on Delivery split</p>
          </div>
          {paymentSegments.length === 0 ? (
            <p className="text-body-sm text-muted-text">No payment data yet.</p>
          ) : (
            <PartnerDonutChart
              segments={paymentSegments}
              centerLabel="Orders"
              centerValue={String(data.stats.total_orders ?? 0)}
            />
          )}
        </div>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Top Selling Recipes</h2>
            <p className="font-body text-body-sm text-muted-text">Most ordered dishes &amp; revenue</p>
          </div>
          {recipeRows.length === 0 ? (
            <p className="text-body-sm text-muted-text">No recipe sales data yet.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {recipeRows.map((r) => {
                const qty = Number(r.qty_sold);
                const pct = Math.round((qty / maxRecipeQty) * 100);
                return (
                  <div key={r.recipe_name} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-semibold text-brand-dark">{r.recipe_name}</span>
                      <span className="font-mono text-mono-sm tabular-nums">
                        {qty} sold · {formatMoney(Number(r.revenue_minor))}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full rounded-full bg-brand-orange" style={{ width: `${Math.max(pct, 6)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-brand-white border border-brand-light rounded-2xl p-gutter-lg shadow-sm flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Categories &amp; 14-Day Order Trend</h2>
            <p className="font-body text-body-sm text-muted-text">Category revenue and recent daily order volume</p>
          </div>
          {categoryRows.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {categoryRows.map((c) => {
                const rev = Number(c.revenue_minor);
                const pct = Math.round((rev / maxCatRev) * 100);
                return (
                  <div key={c.category} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-body-sm">
                      <span className="font-semibold text-brand-dark">{c.category}</span>
                      <span className="font-mono text-mono-sm tabular-nums">{c.items_sold} items · {formatMoney(rev)}</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-surface-subtle overflow-hidden">
                      <div className="h-full rounded-full bg-brand-purple" style={{ width: `${Math.max(pct, 6)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {dailyRows.length > 0 && (
            <div className="flex items-end gap-2 h-28 pt-3 border-t border-brand-light">
              {dailyRows.map((d) => {
                const count = Number(d.orders);
                const hPct = Math.max(12, Math.round((count / maxDailyOrders) * 100));
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full gap-1 min-w-0">
                    <span className="font-mono text-[10px] font-bold text-brand-dark tabular-nums">{count}</span>
                    <div className="w-full max-w-[32px] rounded-t-md bg-brand-orange" style={{ height: `${hPct}%` }} title={`${d.day}: ${count} orders`} />
                    <span className="font-mono text-[10px] text-muted-text truncate w-full text-center">{String(d.day).slice(5)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {categoryRows.length === 0 && dailyRows.length === 0 && (
            <p className="text-body-sm text-muted-text">No category or daily trend data yet.</p>
          )}
        </div>
      </div>

      {/* Recent Orders Preview */}
      <div className="bg-brand-white border border-brand-light rounded-2xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-light/70 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Recent Orders</h2>
            <p className="font-body text-[12px] text-muted-text">Latest activity across your kitchen</p>
          </div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1 font-label text-label-sm text-brand-orange hover:underline shrink-0"
          >
            <span>View All Orders</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </Link>
        </div>

        {orders.length === 0 ? (
          <div className="p-8 text-center font-body text-body-sm text-muted-text">No orders received yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-body text-body-sm">
              <thead className="bg-surface-subtle/70 border-b border-brand-light/70 font-label text-[11px] text-muted-text uppercase">
                <tr>
                  <th className="px-5 py-3">Order #</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Total</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-light/60">
                {orders.slice(0, 5).map((o) => {
                  const badge =
                    o.status === 'DELIVERED'
                      ? 'bg-purple-tint text-on-purple-tint'
                      : o.status === 'CANCELLED'
                        ? 'bg-surface-subtle text-muted-text'
                        : o.status === 'READY_FOR_PICKUP'
                          ? 'bg-success/15 text-success'
                          : 'bg-orange-tint text-brand-orange';
                  return (
                    <tr key={o.id} className="hover:bg-surface-subtle/50 transition-colors">
                      <td className="px-5 py-3 font-mono text-mono-sm font-bold text-brand-dark">{o.order_number}</td>
                      <td className="px-5 py-3 text-brand-dark">{o.customer_name || 'Customer'}</td>
                      <td className="px-5 py-3 font-mono tabular-nums text-brand-dark">{formatMoney(o.total_minor)}</td>
                      <td className="px-5 py-3">
                        <span className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${badge}`}>
                          {o.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right text-muted-text whitespace-nowrap">
                        {new Date(o.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Restaurant Snapshot Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-brand-white border border-brand-light rounded-2xl px-4 py-3.5 shadow-sm flex items-center justify-between">
          <div>
            <div className="font-label text-[11px] text-muted-text uppercase">Rating</div>
            <div className="font-display text-[18px] font-bold text-brand-dark tabular-nums">
              {Number(data.restaurant.rating_avg || 0).toFixed(1)} ★
            </div>
          </div>
          <span className="font-body text-[11px] text-muted-text">{data.restaurant.rating_count || 0} reviews</span>
        </div>
        <div className="bg-brand-white border border-brand-light rounded-2xl px-4 py-3.5 shadow-sm">
          <div className="font-label text-[11px] text-muted-text uppercase">Avg. Prep Time</div>
          <div className="font-display text-[18px] font-bold text-brand-dark tabular-nums">
            {data.restaurant.estimated_prep_minutes || 20} min
          </div>
        </div>
        <div className="bg-brand-white border border-brand-light rounded-2xl px-4 py-3.5 shadow-sm">
          <div className="font-label text-[11px] text-muted-text uppercase">Min Order</div>
          <div className="font-display text-[18px] font-bold text-brand-dark tabular-nums">
            {data.restaurant.min_order_minor > 0 ? formatMoney(data.restaurant.min_order_minor) : 'No Minimum'}
          </div>
        </div>
        <div className="bg-brand-white border border-brand-light rounded-2xl px-4 py-3.5 shadow-sm">
          <div className="font-label text-[11px] text-muted-text uppercase">Approval</div>
          <div className="font-display text-[18px] font-bold text-success capitalize">
            {(data.restaurant.status || 'Active').toLowerCase()}
          </div>
        </div>
      </div>
    </div>
  );
};

type PartnerOrderFilterTab =
  | 'ALL'
  | 'ACTIVE'
  | 'PENDING'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'DELIVERED'
  | 'CANCELLED';

type PartnerOrderSort = 'NEWEST' | 'OLDEST' | 'HIGHEST' | 'LOWEST';

const PARTNER_ACTIVE_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'RIDER_ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
];

function partnerOrderStatusBadge(status: string): string {
  switch (status) {
    case 'DELIVERED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'CANCELLED':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'READY_FOR_PICKUP':
      return 'bg-purple-tint text-brand-purple border-brand-purple/25';
    case 'OUT_FOR_DELIVERY':
    case 'PICKED_UP':
    case 'RIDER_ASSIGNED':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'PENDING':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    default:
      return 'bg-orange-tint text-brand-orange border-brand-orange/25';
  }
}

function partnerPaymentBadge(order: Order): { label: string; cls: string } {
  const st = order.status === 'CANCELLED' && order.payment_status === 'PENDING' ? 'CANCELLED' : order.payment_status;
  switch (st) {
    case 'PAID':
      return { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'CANCELLED':
      return { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
    case 'FAILED':
      return { label: 'Failed', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'REFUNDED':
    case 'PARTIALLY_REFUNDED':
      return { label: 'Refunded', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
    default:
      return { label: 'Pending', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
}

function formatPartnerPayMethod(method?: string): string {
  switch (method) {
    case 'CASH_ON_DELIVERY':
      return 'Cash on Delivery';
    case 'ONLINE_CARD':
      return 'Online Payment';
    case 'ONLINE_WALLET':
      return 'Wallet';
    default:
      return method ? method.replace(/_/g, ' ') : 'Online';
  }
}

function formatPartnerOrderDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatPartnerOrderTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function getPartnerInitials(name?: string): string {
  const parts = (name || 'C').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'C').slice(0, 2).toUpperCase();
}

export const PartnerOrdersPage: React.FC = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<PartnerOrderFilterTab>('ALL');
  const [sortBy, setSortBy] = useState<PartnerOrderSort>('NEWEST');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  };

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.get<Order[]>('/api/v1/orders');
      setOrders(res.data ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load restaurant orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    if (!user?.restaurant_id) return;
    const rt = new RealtimeClient({
      wsBaseUrl: ENV.wsBaseUrl,
      channel: `restaurant:${user.restaurant_id}`,
      getToken: getAuthToken,
      onEvent: () => void load(true),
      onPollFallback: () => load(true),
      pollIntervalMs: 15000,
    });
    rt.start();
    return () => rt.stop();
  }, [user?.restaurant_id, load]);

  const openOrderDetail = async (order: Order) => {
    setSelectedOrder(order);
    setLoadingDetail(true);
    try {
      const res = await apiClient.get<Order>(`/api/v1/orders/${order.id}`);
      if (res.data) setSelectedOrder(res.data);
    } finally {
      setLoadingDetail(false);
    }
  };

  const refreshAfterAction = async () => {
    await load(true);
    if (selectedOrder) {
      try {
        const res = await apiClient.get<Order>(`/api/v1/orders/${selectedOrder.id}`);
        if (res.data) setSelectedOrder(res.data);
      } catch {
        // ignore detail refresh failure
      }
    }
  };

  const stats = useMemo(() => {
    let active = 0;
    let pending = 0;
    let preparing = 0;
    let ready = 0;
    let delivered = 0;
    let cancelled = 0;
    let revenueMinor = 0;
    for (const o of orders) {
      if (PARTNER_ACTIVE_STATUSES.includes(o.status)) active += 1;
      if (o.status === 'PENDING') pending += 1;
      if (o.status === 'CONFIRMED' || o.status === 'PREPARING') preparing += 1;
      if (o.status === 'READY_FOR_PICKUP') ready += 1;
      if (o.status === 'DELIVERED') delivered += 1;
      if (o.status === 'CANCELLED') cancelled += 1;
      else revenueMinor += Number(o.total_minor || 0);
    }
    return {
      total: orders.length,
      active,
      pending,
      preparing,
      ready,
      delivered,
      cancelled,
      revenueMinor,
    };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (filterTab === 'ACTIVE' && !PARTNER_ACTIVE_STATUSES.includes(o.status)) return false;
      if (filterTab === 'PENDING' && o.status !== 'PENDING') return false;
      if (filterTab === 'PREPARING' && o.status !== 'CONFIRMED' && o.status !== 'PREPARING') return false;
      if (filterTab === 'READY_FOR_PICKUP' && o.status !== 'READY_FOR_PICKUP') return false;
      if (filterTab === 'DELIVERED' && o.status !== 'DELIVERED') return false;
      if (filterTab === 'CANCELLED' && o.status !== 'CANCELLED') return false;
      if (!q) return true;
      return (
        (o.order_number || '').toLowerCase().includes(q) ||
        (o.customer_name || '').toLowerCase().includes(q) ||
        (o.customer_phone || '').toLowerCase().includes(q) ||
        (o.delivery_address_snapshot || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'OLDEST') return (a.created_at || '').localeCompare(b.created_at || '');
      if (sortBy === 'HIGHEST') return Number(b.total_minor || 0) - Number(a.total_minor || 0);
      if (sortBy === 'LOWEST') return Number(a.total_minor || 0) - Number(b.total_minor || 0);
      return (b.created_at || '').localeCompare(a.created_at || '');
    });
  }, [orders, filterTab, searchQuery, sortBy]);

  const exportCsv = () => {
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const headers = ['Order #', 'Customer', 'Phone', 'Address', 'Payment Method', 'Payment Status', 'Order Status', 'Total (INR)', 'Placed At'];
    const rows = filtered.map((o) => [
      o.order_number,
      o.customer_name || '',
      o.customer_phone || '',
      o.delivery_address_snapshot || '',
      formatPartnerPayMethod(o.payment_method),
      partnerPaymentBadge(o).label,
      o.status.replace(/_/g, ' '),
      ((o.total_minor || 0) / 100).toFixed(2),
      o.created_at || '',
    ].map(escape).join(','));
    const blob = new Blob([[headers.map(escape).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `decuise-partner-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} order${filtered.length === 1 ? '' : 's'}.`);
  };

  const tabs: Array<{ key: PartnerOrderFilterTab; label: string; count: number; dot?: boolean }> = [
    { key: 'ALL', label: 'All', count: stats.total },
    { key: 'ACTIVE', label: 'Active', count: stats.active, dot: stats.active > 0 },
    { key: 'PENDING', label: 'Pending', count: stats.pending },
    { key: 'PREPARING', label: 'Preparing', count: stats.preparing },
    { key: 'READY_FOR_PICKUP', label: 'Ready', count: stats.ready },
    { key: 'DELIVERED', label: 'Delivered', count: stats.delivered },
    { key: 'CANCELLED', label: 'Cancelled', count: stats.cancelled },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Total Orders
            </span>
            <span className="w-8 h-8 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-dark mt-2 tabular-nums">
            {loading ? '—' : stats.total}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">All-time restaurant orders</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Active Queue
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">skillet</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-orange mt-2 tabular-nums">
            {loading ? '—' : stats.active}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {stats.pending > 0 ? `${stats.pending} awaiting acceptance` : 'Kitchen queue up to date'}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Delivered
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-emerald-700 mt-2 tabular-nums">
            {loading ? '—' : stats.delivered}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {loading || stats.total === 0
              ? 'Completed orders'
              : `${Math.round((stats.delivered / stats.total) * 100)}% completion rate`}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Cancelled
            </span>
            <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">cancel</span>
            </span>
          </div>
          <div className={`font-display text-2xl font-bold mt-2 tabular-nums ${stats.cancelled > 0 ? 'text-rose-700' : 'text-brand-dark'}`}>
            {loading ? '—' : stats.cancelled}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {stats.cancelled === 0 ? 'Zero cancellations' : 'Rejected or cancelled'}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Order Revenue
            </span>
            <span className="w-8 h-8 rounded-xl bg-purple-tint text-brand-purple inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">payments</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-dark mt-2 tabular-nums">
            {loading ? '—' : formatMoney(stats.revenueMinor)}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">Excluding cancelled orders</div>
        </div>
      </div>

      {/* Main Orders Directory Card */}
      <div className="bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden">
        {/* Header & Toolbar */}
        <div className="p-5 border-b border-brand-light flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-headline text-headline-sm text-brand-dark">All Restaurant Orders</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] font-semibold text-muted-text tabular-nums">
                  {filtered.length} {filtered.length === 1 ? 'order' : 'orders'}
                </span>
                {stats.active > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-tint border border-brand-orange/25 font-label text-[11px] font-bold text-brand-orange">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-orange animate-pulse" />
                    {stats.active} Live
                  </span>
                )}
              </div>
              <p className="font-body text-xs text-muted-text mt-0.5">
                Track incoming, in-progress, delivered, and cancelled orders in real time.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to="/live-orders"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-orange-tint hover:bg-brand-orange text-brand-orange hover:text-white border border-brand-orange/25 font-label text-xs font-bold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">bolt</span>
                Live Kitchen
              </Link>
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={refreshing || loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-xs font-semibold text-brand-dark transition-colors disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-[16px] ${refreshing ? 'animate-spin' : ''}`}>
                  refresh
                </span>
                Refresh
              </button>
              <button
                type="button"
                onClick={exportCsv}
                disabled={loading || filtered.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-dark hover:bg-brand-dark/90 text-white font-label text-xs font-semibold transition-colors disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                Export CSV
              </button>
            </div>
          </div>

          {/* Filter Pills + Search + Sort */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {tabs.map((tab) => {
                const selected = filterTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setFilterTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                      selected
                        ? 'bg-brand-orange text-white shadow-xs'
                        : 'bg-surface-subtle text-muted-text border border-brand-light hover:text-brand-dark hover:border-brand-dark/30'
                    }`}
                  >
                    {tab.dot && (
                      <span className={`w-1.5 h-1.5 rounded-full ${selected ? 'bg-white' : 'bg-brand-orange animate-pulse'}`} />
                    )}
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] px-1.5 rounded-full tabular-nums ${
                        selected ? 'bg-white/20 text-white' : 'bg-surface text-muted-text'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <div className="relative sm:w-64">
                <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                  search
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search order #, customer, address…"
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-surface-subtle border border-brand-light text-xs text-brand-dark placeholder:text-muted-text focus:bg-surface focus:border-brand-orange focus:ring-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              <select
                aria-label="Sort orders"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PartnerOrderSort)}
                className="rounded-xl bg-surface-subtle border border-brand-light px-3 py-2 text-xs font-label font-semibold text-brand-dark focus:border-brand-orange focus:ring-0"
              >
                <option value="NEWEST">Sort: Newest First</option>
                <option value="OLDEST">Sort: Oldest First</option>
                <option value="HIGHEST">Sort: Highest Total</option>
                <option value="LOWEST">Sort: Lowest Total</option>
              </select>
            </div>
          </div>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="m-5 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-rose-800 text-xs font-medium">
              <span className="material-symbols-outlined text-[20px]">error</span>
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void load(false)}
              className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-label text-xs font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-body-sm border-collapse">
            <thead className="bg-surface-subtle/80 border-b border-brand-light font-label text-[11px] font-bold text-muted-text uppercase tracking-wider">
              <tr>
                <th className="py-3.5 px-5">Order #</th>
                <th className="py-3.5 px-4">Customer</th>
                <th className="py-3.5 px-4">Delivery Address</th>
                <th className="py-3.5 px-4">Payment</th>
                <th className="py-3.5 px-4">Total</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-light/70">
              {loading ? (
                [1, 2, 3, 4].map((k) => (
                  <tr key={k} className="animate-pulse">
                    <td className="py-4 px-5"><div className="h-4 w-28 rounded bg-surface-subtle" /></td>
                    <td className="py-4 px-4"><div className="h-4 w-36 rounded bg-surface-subtle" /></td>
                    <td className="py-4 px-4"><div className="h-4 w-44 rounded bg-surface-subtle" /></td>
                    <td className="py-4 px-4"><div className="h-5 w-16 rounded-full bg-surface-subtle" /></td>
                    <td className="py-4 px-4"><div className="h-4 w-16 rounded bg-surface-subtle" /></td>
                    <td className="py-4 px-4"><div className="h-6 w-24 rounded-full bg-surface-subtle" /></td>
                    <td className="py-4 px-5 text-right"><div className="h-8 w-24 rounded-full bg-surface-subtle ml-auto" /></td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 px-6 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <span className="w-14 h-14 rounded-2xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
                        <span className="material-symbols-outlined text-[28px]">
                          {orders.length === 0 ? 'receipt_long' : 'search_off'}
                        </span>
                      </span>
                      <div>
                        <h3 className="font-headline text-base font-bold text-brand-dark">
                          {orders.length === 0 ? 'No restaurant orders yet' : 'No matching orders'}
                        </h3>
                        <p className="font-body text-xs text-muted-text mt-1 max-w-sm">
                          {orders.length === 0
                            ? 'When customers place orders from your menu, they will appear here automatically in real time.'
                            : 'Try clearing your search text or selecting a different status filter.'}
                        </p>
                      </div>
                      {orders.length === 0 ? (
                        <Link
                          to="/live-orders"
                          className="mt-1 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-xs font-bold shadow-sm transition-colors"
                        >
                          <span className="material-symbols-outlined text-[16px]">bolt</span>
                          Open Live Orders
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setFilterTab('ALL');
                          }}
                          className="mt-1 px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-semibold text-brand-dark hover:border-brand-dark"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((o) => {
                  const pay = partnerPaymentBadge(o);
                  return (
                    <tr
                      key={o.id}
                      onClick={() => void openOrderDetail(o)}
                      className="hover:bg-surface-subtle/60 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-brand-dark group-hover:text-brand-orange transition-colors">
                            {o.order_number}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigator.clipboard?.writeText(o.order_number).then(() => showToast('Order # copied.'), () => {});
                            }}
                            title="Copy order number"
                            className="text-muted-text/70 hover:text-brand-orange"
                          >
                            <span className="material-symbols-outlined text-[13px]">content_copy</span>
                          </button>
                        </div>
                        <div className="text-[11px] text-muted-text mt-0.5">
                          {formatPartnerOrderDate(o.created_at)} · {formatPartnerOrderTime(o.created_at)}
                        </div>
                        {o.pickup_otp &&
                          !['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(o.status) && (
                            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-tint/60 border border-brand-orange/30 font-mono text-[10px] font-bold text-brand-orange tracking-wider">
                              <span>PIN:</span>
                              <span>{o.pickup_otp}</span>
                            </div>
                          )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5 min-w-[160px]">
                          <span className="w-9 h-9 rounded-full bg-surface-subtle border border-brand-light font-display text-[11px] font-bold text-brand-dark inline-flex items-center justify-center shrink-0">
                            {getPartnerInitials(o.customer_name)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-headline text-[13px] font-bold text-brand-dark truncate">
                              {o.customer_name || 'Customer'}
                            </div>
                            <div className="font-mono text-[11px] text-muted-text truncate">
                              {o.customer_phone || 'No phone'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-[240px]">
                        <div className="flex items-start gap-1 text-xs text-muted-text">
                          <span className="material-symbols-outlined text-[14px] shrink-0 mt-0.5 text-muted-text/80">
                            location_on
                          </span>
                          <span className="line-clamp-2" title={o.delivery_address_snapshot}>
                            {o.delivery_address_snapshot || '—'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full border font-label text-[10px] font-bold ${pay.cls}`}>
                          {pay.label}
                        </span>
                        <div className="text-[11px] text-muted-text mt-0.5">{formatPartnerPayMethod(o.payment_method)}</div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-display text-[14px] font-bold text-brand-dark tabular-nums">
                          {formatMoney(o.total_minor)}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-label text-[11px] font-bold ${partnerOrderStatusBadge(
                            o.status
                          )}`}
                        >
                          {PARTNER_ACTIVE_STATUSES.includes(o.status) && (
                            <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                          )}
                          {o.status.replace(/_/g, ' ')}
                        </span>
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center justify-end gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => void openOrderDetail(o)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-xs font-semibold text-brand-dark transition-colors"
                          >
                            <span className="material-symbols-outlined text-[15px]">visibility</span>
                            Details
                          </button>
                          <OrderActionButtons order={o} onUpdated={refreshAfterAction} />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail Slide-Over Drawer */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex justify-end"
          onClick={() => setSelectedOrder(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Order details"
        >
          <div
            className="w-full max-w-lg bg-surface h-full shadow-2xl border-l border-brand-light flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 border-b border-brand-light bg-brand-white flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-mono text-base font-bold text-brand-dark">{selectedOrder.order_number}</h3>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-[10px] font-bold ${partnerOrderStatusBadge(
                      selectedOrder.status
                    )}`}
                  >
                    {selectedOrder.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="font-body text-xs text-muted-text mt-1">
                  Placed {formatPartnerOrderDate(selectedOrder.created_at)} at {formatPartnerOrderTime(selectedOrder.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="w-9 h-9 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0"
              >
                <span className="material-symbols-outlined text-[19px]">close</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
              {selectedOrder.status === 'CANCELLED' && selectedOrder.cancellation_reason && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                  <span className="material-symbols-outlined text-[18px] shrink-0">info</span>
                  <span>
                    <strong className="font-semibold">Cancellation Reason:</strong> {selectedOrder.cancellation_reason}
                  </span>
                </div>
              )}

              {/* Dynamic 6-digit Pickup OTP for Rider Handover */}
              {selectedOrder.pickup_otp &&
                !['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].includes(selectedOrder.status) && (
                  <section className="rounded-2xl bg-orange-tint/40 border border-brand-orange/35 p-4 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[18px] text-brand-orange">pin</span>
                        <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-brand-dark">
                          Rider Pickup PIN (OTP)
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          navigator.clipboard
                            ?.writeText(selectedOrder.pickup_otp || '')
                            .then(() => showToast('Pickup PIN copied.'), () => {})
                        }
                        className="text-[11px] font-label font-semibold text-brand-orange hover:underline"
                      >
                        Copy
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {selectedOrder.pickup_otp.split('').map((digit, i) => (
                        <span
                          key={i}
                          className="flex-1 h-11 rounded-xl bg-white border border-brand-orange/40 font-mono text-xl font-extrabold text-brand-dark flex items-center justify-center shadow-sm"
                        >
                          {digit}
                        </span>
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-text">
                      Share this unique 6-digit PIN only with the assigned rider when handing over the order.
                    </p>
                  </section>
                )}

              {/* Customer & Delivery Info */}
              <section className="rounded-2xl bg-brand-white border border-brand-light p-4 flex flex-col gap-2.5 text-xs">
                <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
                  Customer &amp; Delivery
                </h4>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-text">Customer</span>
                  <span className="font-semibold text-brand-dark">{selectedOrder.customer_name || '—'}</span>
                </div>
                {selectedOrder.customer_phone && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-text">Phone</span>
                    <a href={`tel:${selectedOrder.customer_phone}`} className="font-mono text-brand-orange hover:underline">
                      {selectedOrder.customer_phone}
                    </a>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3">
                  <span className="text-muted-text shrink-0">Address</span>
                  <span className="text-right text-brand-dark">{selectedOrder.delivery_address_snapshot || '—'}</span>
                </div>
                {selectedOrder.rider_name && (
                  <div className="pt-2 mt-1 border-t border-brand-light/70 flex items-center justify-between gap-2">
                    <span className="text-muted-text">Delivery Partner</span>
                    <span className="font-semibold text-brand-dark">
                      {selectedOrder.rider_name}
                      {selectedOrder.rider_phone ? ` · ${selectedOrder.rider_phone}` : ''}
                    </span>
                  </div>
                )}
              </section>

              {/* Ordered Items */}
              <section className="rounded-2xl bg-brand-white border border-brand-light p-4 flex flex-col gap-3">
                <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
                  Ordered Items
                </h4>
                {loadingDetail && (!selectedOrder.items || selectedOrder.items.length === 0) ? (
                  <div className="space-y-2 animate-pulse">
                    <div className="h-4 w-3/4 rounded bg-surface-subtle" />
                    <div className="h-4 w-2/3 rounded bg-surface-subtle" />
                  </div>
                ) : (selectedOrder.items ?? []).length === 0 ? (
                  <p className="text-xs text-muted-text">No line items returned for this order.</p>
                ) : (
                  <div className="flex flex-col divide-y divide-brand-light/70">
                    {(selectedOrder.items ?? []).map((it) => (
                      <div key={it.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-orange-tint text-brand-orange font-mono text-[11px] font-bold shrink-0">
                            {it.quantity}×
                          </span>
                          <div className="min-w-0">
                            <div className="font-body text-xs font-semibold text-brand-dark">{it.item_name}</div>
                            {it.variant_name && <div className="text-[11px] text-muted-text">{it.variant_name}</div>}
                            {it.addons && it.addons.length > 0 && (
                              <div className="text-[11px] text-muted-text">+ {it.addons.map((a) => a.addon_name).join(', ')}</div>
                            )}
                            {it.instructions && (
                              <div className="text-[11px] text-amber-700 mt-0.5">Note: {it.instructions}</div>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold text-brand-dark tabular-nums shrink-0">
                          {formatMoney(it.total_price_minor)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {selectedOrder.special_instructions && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <strong>Special Instructions:</strong> {selectedOrder.special_instructions}
                  </div>
                )}
              </section>

              {/* Bill Summary */}
              <section className="rounded-2xl bg-brand-white border border-brand-light p-4 flex flex-col gap-2 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">Bill Summary</h4>
                  <span className={`px-2 py-0.5 rounded-full border font-label text-[10px] font-bold ${partnerPaymentBadge(selectedOrder).cls}`}>
                    {partnerPaymentBadge(selectedOrder).label}
                  </span>
                </div>
                <div className="flex justify-between text-muted-text">
                  <span>Item Subtotal</span>
                  <span className="tabular-nums text-brand-dark">{formatMoney(selectedOrder.subtotal_minor)}</span>
                </div>
                {selectedOrder.restaurant_charges_minor > 0 && (
                  <div className="flex justify-between text-muted-text">
                    <span>Packaging / Charges</span>
                    <span className="tabular-nums text-brand-dark">{formatMoney(selectedOrder.restaurant_charges_minor)}</span>
                  </div>
                )}
                {selectedOrder.delivery_fee_minor > 0 && (
                  <div className="flex justify-between text-muted-text">
                    <span>Delivery Fee</span>
                    <span className="tabular-nums text-brand-dark">{formatMoney(selectedOrder.delivery_fee_minor)}</span>
                  </div>
                )}
                {selectedOrder.tax_minor > 0 && (
                  <div className="flex justify-between text-muted-text">
                    <span>Taxes &amp; GST</span>
                    <span className="tabular-nums text-brand-dark">{formatMoney(selectedOrder.tax_minor)}</span>
                  </div>
                )}
                {selectedOrder.discount_minor > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Discount {selectedOrder.coupon_code ? `(${selectedOrder.coupon_code})` : ''}</span>
                    <span className="tabular-nums">−{formatMoney(selectedOrder.discount_minor)}</span>
                  </div>
                )}
                <div className="pt-2.5 mt-1 border-t border-dashed border-brand-light flex items-center justify-between">
                  <div>
                    <div className="font-headline text-sm font-bold text-brand-dark">Grand Total</div>
                    <div className="text-[11px] text-muted-text">{formatPartnerPayMethod(selectedOrder.payment_method)}</div>
                  </div>
                  <span className="font-display text-lg font-bold text-brand-dark tabular-nums">
                    {formatMoney(selectedOrder.total_minor)}
                  </span>
                </div>
              </section>

              {/* Status Timeline */}
              {selectedOrder.status_history && selectedOrder.status_history.length > 0 && (
                <section className="rounded-2xl bg-brand-white border border-brand-light p-4 flex flex-col gap-2.5">
                  <h4 className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
                    Status History
                  </h4>
                  <div className="flex flex-col gap-2">
                    {selectedOrder.status_history.map((h) => (
                      <div key={h.id} className="flex items-start justify-between gap-2 text-xs">
                        <div>
                          <span className="font-label font-semibold text-brand-dark">{h.to_status.replace(/_/g, ' ')}</span>
                          {h.note && <span className="text-muted-text"> — {h.note}</span>}
                        </div>
                        <span className="text-[11px] text-muted-text whitespace-nowrap">
                          {formatPartnerOrderTime(h.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Footer Actions */}
            <div className="p-4 border-t border-brand-light bg-brand-white flex items-center justify-end gap-2">
              <OrderActionButtons order={selectedOrder} onUpdated={refreshAfterAction} />
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-[70]" role="status" aria-live="polite">
          <div className="px-4 py-3 rounded-2xl bg-brand-dark text-white shadow-xl border border-white/10 flex items-center gap-2 text-xs font-label font-semibold">
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span>{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
};

const PLATFORM_CATEGORIES = [
  'Biryani',
  'Fast Food',
  'Tiffins',
  'Chinese',
  'Rolls',
  'Thalis',
  'Kebabs',
  'Snacks',
  'Desserts',
  'Ice Cream',
  'Beverages',
  'Bakery',
  'Healthy',
  'Bowls',
  'Multi Cuisine',
] as const;

export const PartnerMenuPage: React.FC = () => {
  const { user } = useAuth();
  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCatName, setItemCatName] = useState<string>(PLATFORM_CATEGORIES[0]);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [catSearch, setCatSearch] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [isVeg, setIsVeg] = useState(true);
  const [itemImageUrl, setItemImageUrl] = useState('');
  const [uploadingAddImg, setUploadingAddImg] = useState(false);
  const [addImgNotice, setAddImgNotice] = useState('');

  const [selectedCatFilter, setSelectedCatFilter] = useState<string>('ALL');
  const [menuErr, setMenuErr] = useState('');
  const [catErr, setCatErr] = useState('');

  // Inline menu item edit
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemCatName, setEditItemCatName] = useState('');
  const [editItemName, setEditItemName] = useState('');
  const [editItemPrice, setEditItemPrice] = useState('');
  const [editItemDesc, setEditItemDesc] = useState('');
  const [editItemVeg, setEditItemVeg] = useState(true);
  const [editItemImageUrl, setEditItemImageUrl] = useState('');
  const [uploadingEditImg, setUploadingEditImg] = useState(false);

  const load = async () => {
    if (!user?.restaurant_id) return;
    const res = await apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(`/api/v1/restaurants/${user.restaurant_id}/menu`);
    const cats = res.data?.categories ?? [];
    setCategories(cats);
    setItems(res.data?.items ?? []);
  };
  useEffect(() => { void load(); }, [user?.restaurant_id]);

  // Combine standardized platform categories with any legacy custom categories already on this restaurant
  const allCategoryNames = Array.from(
    new Set([
      ...PLATFORM_CATEGORIES,
      ...categories.map((c) => c.name.trim()).filter(Boolean),
    ])
  );

  const findCategoryByName = (name: string) =>
    categories.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());

  const resolveCategoryId = async (name: string): Promise<string> => {
    const existing = findCategoryByName(name);
    if (existing) return existing.id;
    const created = await apiClient.post<FoodCategory>('/api/v1/partner/categories', { name: name.trim() });
    if (created.data?.id) return created.data.id;
    // Fallback re-fetch in case backend returned empty body
    if (user?.restaurant_id) {
      const res = await apiClient.get<{ categories: FoodCategory[]; items: MenuItem[] }>(`/api/v1/restaurants/${user.restaurant_id}/menu`);
      const match = (res.data?.categories ?? []).find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());
      if (match) return match.id;
    }
    throw new Error(`Unable to assign category "${name}".`);
  };

  const deleteCategory = async (cat: FoodCategory) => {
    setCatErr('');
    try {
      await apiClient.delete(`/api/v1/partner/categories/${cat.id}`);
      if (selectedCatFilter === cat.id) setSelectedCatFilter('ALL');
      await load();
    } catch (err) {
      setCatErr(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  const handleAddImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMenuErr('');
    setAddImgNotice('');
    setUploadingAddImg(true);
    try {
      const result = await uploadFoodImageToSupabase(file, {
        restaurantId: user?.restaurant_id,
        itemName: itemName.trim() || file.name,
      });
      setItemImageUrl(result.publicUrl);
      setAddImgNotice('Uploaded');
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploadingAddImg(false);
      e.target.value = '';
    }
  };

  const handleEditImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMenuErr('');
    setUploadingEditImg(true);
    try {
      const result = await uploadFoodImageToSupabase(file, {
        restaurantId: user?.restaurant_id,
        itemName: editItemName.trim() || file.name,
      });
      setEditItemImageUrl(result.publicUrl);
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploadingEditImg(false);
      e.target.value = '';
    }
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMenuErr('');
    try {
      const resolvedCatId = await resolveCategoryId(itemCatName);
      await apiClient.post('/api/v1/partner/menu-items', {
        category_id: resolvedCatId,
        name: itemName,
        description: itemDesc,
        price_minor: Math.round(parseFloat(itemPrice) * 100),
        image_url: itemImageUrl || undefined,
        is_veg: isVeg,
        is_available: true,
      });
      setItemName('');
      setItemPrice('');
      setItemDesc('');
      setItemImageUrl('');
      setAddImgNotice('');
      await load();
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to add menu item.');
    }
  };

  const startItemEdit = (item: MenuItem) => {
    setMenuErr('');
    setEditingItemId(item.id);
    const existingCat = categories.find((c) => c.id === item.category_id);
    setEditItemCatName(existingCat?.name || PLATFORM_CATEGORIES[0]);
    setEditItemName(item.name);
    setEditItemPrice((item.price_minor / 100).toFixed(2));
    setEditItemDesc(item.description || '');
    setEditItemVeg(item.is_veg);
    setEditItemImageUrl(item.image_url || '');
  };

  const saveItemEdit = async (item: MenuItem) => {
    setMenuErr('');
    const parsedPrice = parseFloat(editItemPrice);
    if (!editItemName.trim() || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setMenuErr('Enter a valid item name and non-negative price.');
      return;
    }
    try {
      const resolvedCatId = await resolveCategoryId(editItemCatName || PLATFORM_CATEGORIES[0]);
      await apiClient.put(`/api/v1/partner/menu-items/${item.id}`, {
        category_id: resolvedCatId,
        name: editItemName.trim(),
        description: editItemDesc.trim(),
        price_minor: Math.round(parsedPrice * 100),
        image_url: editItemImageUrl || undefined,
        is_veg: editItemVeg,
        is_available: item.is_available,
        prep_time_minutes: item.prep_time_minutes,
      });
      setEditingItemId(null);
      await load();
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to update menu item.');
    }
  };

  const deleteItem = async (item: MenuItem) => {
    setMenuErr('');
    try {
      await apiClient.delete(`/api/v1/partner/menu-items/${item.id}`);
      await load();
    } catch (err) {
      setMenuErr(err instanceof Error ? err.message : 'Unable to delete menu item.');
    }
  };

  const toggleAvailability = async (item: MenuItem) => {
    await apiClient.put(`/api/v1/partner/menu-items/${item.id}`, {
      category_id: item.category_id,
      name: item.name,
      description: item.description,
      price_minor: item.price_minor,
      image_url: item.image_url || undefined,
      is_veg: item.is_veg,
      is_available: !item.is_available,
      prep_time_minutes: item.prep_time_minutes,
    });
    await load();
  };

  const filteredItems =
    selectedCatFilter === 'ALL'
      ? items
      : items.filter((it) => it.category_id === selectedCatFilter);

  const legacyCategories = categories.filter(
    (c) => !PLATFORM_CATEGORIES.some((p) => p.toLowerCase() === c.name.trim().toLowerCase())
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-start">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Platform Food Categories</h2>
            <p className="font-body text-body-sm text-muted-text mt-1">
              Standardized decuise categories synced with the customer site. Select one directly when adding a menu item.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {PLATFORM_CATEGORIES.map((name) => {
              const matched = findCategoryByName(name);
              const count = matched ? items.filter((it) => it.category_id === matched.id).length : 0;
              const active = matched ? selectedCatFilter === matched.id : false;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setItemCatName(name);
                    if (matched) setSelectedCatFilter(matched.id);
                    else setSelectedCatFilter('ALL');
                  }}
                  className={`px-3 py-1.5 rounded-full border font-label text-label-sm transition-colors ${
                    active || itemCatName === name
                      ? 'bg-orange-tint border-brand-orange text-on-orange-tint'
                      : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-brand-dark'
                  }`}
                >
                  {name} ({count})
                </button>
              );
            })}
          </div>

          {catErr && <p className="font-body text-body-sm text-error">{catErr}</p>}

          {legacyCategories.length > 0 && (
            <div className="border-t border-brand-light pt-3 flex flex-col gap-2">
              <div className="font-label text-label-sm text-muted-text uppercase">Existing Custom Categories ({legacyCategories.length})</div>
              <div className="flex flex-col gap-2 max-h-40 overflow-y-auto pr-1">
                {legacyCategories.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-DEFAULT bg-surface-subtle border border-brand-light">
                    <span className="font-body text-body-md font-medium text-brand-dark">{c.name}</span>
                    <button
                      type="button"
                      onClick={() => void deleteCategory(c)}
                      className="px-2.5 py-1 rounded-full bg-error/10 border border-error/30 font-label text-label-sm text-error hover:bg-error hover:text-white transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={addItem}
          className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm flex flex-col gap-2.5"
        >
          {/* Card Header */}
          <div className="flex items-center gap-2.5 pb-2 border-b border-brand-light/70">
            <span className="w-8 h-8 rounded-lg bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">restaurant_menu</span>
            </span>
            <div>
              <h2 className="font-headline text-sm font-bold text-brand-dark leading-tight">
                Add Menu Item
              </h2>
              <p className="text-[11px] text-muted-text leading-tight">
                Add dish details and publish live to customers.
              </p>
            </div>
          </div>

          {/* Custom Category Selector */}
          <div className="relative flex flex-col gap-1">
            <label className="font-label text-[11px] font-semibold text-brand-dark">
              Category <span className="text-brand-orange">*</span>
            </label>
            <button
              type="button"
              onClick={() => setCatDropdownOpen((open) => !open)}
              className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left bg-surface-subtle border transition-all ${
                catDropdownOpen
                  ? 'border-brand-orange ring-2 ring-brand-orange/15 bg-surface'
                  : 'border-brand-light hover:border-brand-orange/60'
              }`}
              aria-haspopup="listbox"
              aria-expanded={catDropdownOpen}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-md bg-brand-orange/12 text-brand-orange inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[14px]">category</span>
                </span>
                <span className="font-body text-xs font-semibold text-brand-dark truncate">
                  {itemCatName || 'Select a category'}
                </span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {(() => {
                  const activeCat = categories.find(
                    (c) => c.name.trim().toLowerCase() === itemCatName.trim().toLowerCase()
                  );
                  const count = activeCat
                    ? items.filter((i) => i.category_id === activeCat.id).length
                    : 0;
                  return (
                    <span className="px-2 py-0.5 rounded-full bg-surface border border-brand-light text-[10px] font-label font-medium text-muted-text">
                      {count} {count === 1 ? 'item' : 'items'}
                    </span>
                  );
                })()}
                <span
                  className={`material-symbols-outlined text-[18px] text-muted-text transition-transform duration-200 ${
                    catDropdownOpen ? 'rotate-180 text-brand-orange' : ''
                  }`}
                >
                  expand_more
                </span>
              </span>
            </button>

            {catDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => {
                    setCatDropdownOpen(false);
                    setCatSearch('');
                  }}
                />
                <div
                  role="listbox"
                  className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-2xl bg-surface border border-brand-light shadow-xl overflow-hidden"
                >
                  <div className="p-2 border-b border-brand-light/70 bg-surface-subtle/60">
                    <div className="relative">
                      <span className="material-symbols-outlined text-[16px] text-muted-text absolute left-2.5 top-1/2 -translate-y-1/2">
                        search
                      </span>
                      <input
                        type="text"
                        value={catSearch}
                        onChange={(e) => setCatSearch(e.target.value)}
                        placeholder="Search categories..."
                        autoFocus
                        className="w-full rounded-lg bg-surface border border-brand-light pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                  </div>
                  <div className="max-h-52 overflow-y-auto p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {allCategoryNames
                      .filter((n) => n.toLowerCase().includes(catSearch.trim().toLowerCase()))
                      .map((name) => {
                        const selected = name === itemCatName;
                        const matchedCat = categories.find(
                          (c) => c.name.trim().toLowerCase() === name.trim().toLowerCase()
                        );
                        const count = matchedCat
                          ? items.filter((i) => i.category_id === matchedCat.id).length
                          : 0;
                        return (
                          <button
                            key={name}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setItemCatName(name);
                              setCatDropdownOpen(false);
                              setCatSearch('');
                            }}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs font-medium transition-colors ${
                              selected
                                ? 'bg-brand-orange/10 text-brand-orange border border-brand-orange/30 font-semibold'
                                : 'text-brand-dark border border-transparent hover:bg-surface-subtle'
                            }`}
                          >
                            <span className="truncate">{name}</span>
                            <span className="flex items-center gap-1 shrink-0">
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                                  selected
                                    ? 'bg-brand-orange/15 text-brand-orange'
                                    : 'bg-surface-subtle text-muted-text'
                                }`}
                              >
                                {count}
                              </span>
                              {selected && (
                                <span className="material-symbols-outlined text-[15px] text-brand-orange">
                                  check_circle
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    {allCategoryNames.filter((n) =>
                      n.toLowerCase().includes(catSearch.trim().toLowerCase())
                    ).length === 0 && (
                      <p className="col-span-full text-center text-xs text-muted-text py-3">
                        No matching categories found.
                      </p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Item Name & Price */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label className="font-label text-[11px] font-semibold text-brand-dark">
                Item Name <span className="text-brand-orange">*</span>
              </label>
              <input
                placeholder="e.g. Chicken Dum Biryani"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                required
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3 py-2 text-xs text-brand-dark placeholder:text-muted-text/70 focus:outline-none focus:border-brand-orange focus:bg-surface transition-colors"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-[11px] font-semibold text-brand-dark">
                Price (INR) <span className="text-brand-orange">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-text">
                  ₹
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder="250"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light pl-7 pr-3 py-2 text-xs font-medium text-brand-dark placeholder:text-muted-text/70 focus:outline-none focus:border-brand-orange focus:bg-surface transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1">
            <label className="font-label text-[11px] font-semibold text-brand-dark">
              Description <span className="text-muted-text font-normal">(optional)</span>
            </label>
            <input
              placeholder="Portion size, spice level, key ingredients..."
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3 py-2 text-xs text-brand-dark placeholder:text-muted-text/70 focus:outline-none focus:border-brand-orange focus:bg-surface transition-colors"
            />
          </div>

          {/* Dietary Type + Photo Upload side-by-side */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
            <div className="flex flex-col gap-1">
              <label className="font-label text-[11px] font-semibold text-brand-dark">
                Food Type
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsVeg(true)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-label font-semibold transition-all ${
                    isVeg
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                      : 'bg-surface-subtle border-brand-light text-muted-text hover:text-brand-dark'
                  }`}
                >
                  <span className="w-3 h-3 rounded-[2px] border border-emerald-600 inline-flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  </span>
                  Veg
                </button>
                <button
                  type="button"
                  onClick={() => setIsVeg(false)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-label font-semibold transition-all ${
                    !isVeg
                      ? 'bg-red-50 border-red-500 text-red-700'
                      : 'bg-surface-subtle border-brand-light text-muted-text hover:text-brand-dark'
                  }`}
                >
                  <span className="w-3 h-3 rounded-[2px] border border-red-600 inline-flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
                  </span>
                  Non-Veg
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-label text-[11px] font-semibold text-brand-dark">
                Dish Photo
              </label>
              {itemImageUrl ? (
                <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl bg-surface-subtle border border-brand-light h-[36px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={itemImageUrl}
                      alt="Food preview"
                      className="w-6 h-6 rounded-md object-cover border border-brand-light shrink-0"
                    />
                    <span className="text-[11px] font-semibold text-emerald-600 truncate">
                      {addImgNotice || 'Ready'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <label className="cursor-pointer px-2 py-0.5 rounded-full bg-surface border border-brand-light hover:border-brand-orange text-[10px] font-label font-semibold text-brand-dark">
                      Edit
                      <input type="file" accept="image/*" onChange={handleAddImagePick} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setItemImageUrl('');
                        setAddImgNotice('');
                      }}
                      className="w-5 h-5 rounded-full bg-red-50 text-red-600 hover:bg-red-100 text-xs inline-flex items-center justify-center"
                      aria-label="Remove photo"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ) : (
                <label className="cursor-pointer flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-brand-light bg-surface-subtle/60 hover:border-brand-orange hover:bg-brand-orange/5 text-[11px] font-label font-semibold text-brand-dark transition-all h-[36px]">
                  <span className="material-symbols-outlined text-[16px] text-brand-orange">add_photo_alternate</span>
                  <span className="truncate">{uploadingAddImg ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAddImagePick}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Submit CTA */}
          <button
            type="submit"
            disabled={uploadingAddImg}
            className="mt-0.5 w-full py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-opacity"
          >
            <span className="material-symbols-outlined text-[16px]">add_circle</span>
            {uploadingAddImg ? 'Uploading Photo...' : 'Add Menu Item'}
          </button>
        </form>
      </div>

      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-headline text-headline-sm text-brand-dark">Menu Items</h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCatFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-DEFAULT border font-label text-label-sm transition-colors ${
                selectedCatFilter === 'ALL'
                  ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                  : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-dark'
              }`}
            >
              All ({items.length})
            </button>
            {categories.map((c) => {
              const count = items.filter((it) => it.category_id === c.id).length;
              const active = selectedCatFilter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCatFilter(c.id)}
                  className={`px-3.5 py-1.5 rounded-DEFAULT border font-label text-label-sm transition-colors ${
                    active
                      ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                      : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-dark'
                  }`}
                >
                  {c.name} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {menuErr && <p className="font-body text-body-sm text-error mb-3">{menuErr}</p>}

        <div className="overflow-x-auto">
          <table className="w-full text-left font-body text-body-md">
            <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
              <tr><th className="p-3">Item</th><th className="p-3">Price</th><th className="p-3">Type</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
            </thead>
            <tbody>
              {filteredItems.map((it) => (
                <React.Fragment key={it.id}>
                  <tr className="border-b border-brand-light">
                    <td className="p-3 font-semibold">
                      <div className="flex items-center gap-3">
                        {it.image_url ? (
                          <img
                            src={it.image_url}
                            alt={it.name}
                            className="w-11 h-11 rounded-xl object-cover border border-brand-light shrink-0"
                          />
                        ) : (
                          <span className="w-11 h-11 rounded-xl bg-surface-subtle border border-brand-light inline-flex items-center justify-center text-muted-text shrink-0">
                            <span className="material-symbols-outlined text-[20px]">restaurant</span>
                          </span>
                        )}
                        <span>{it.name}</span>
                      </div>
                    </td>
                    <td className="p-3 tabular-nums">{formatMoney(it.price_minor, 'INR')}</td>
                    <td className="p-3">{it.is_veg ? 'Veg' : 'Non-Veg'}</td>
                    <td className="p-3">{it.is_available ? 'Available' : 'Paused'}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => void toggleAvailability(it)} className="px-3.5 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark">
                          {it.is_available ? 'Pause' : 'Enable'}
                        </button>
                        <button type="button" onClick={() => startItemEdit(it)} className="px-3.5 py-1 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm hover:border-brand-dark">
                          Edit
                        </button>
                        <button type="button" onClick={() => void deleteItem(it)} className="px-3.5 py-1 rounded-full bg-error/10 border border-error/30 font-label text-label-sm text-error hover:bg-error hover:text-white transition-colors">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                  {editingItemId === it.id && (
                    <tr className="border-b border-brand-light bg-surface-subtle/60">
                      <td colSpan={5} className="p-3">
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 items-center">
                          <select
                            value={editItemCatName}
                            onChange={(e) => setEditItemCatName(e.target.value)}
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          >
                            {allCategoryNames.map((name) => <option key={name} value={name}>{name}</option>)}
                          </select>
                          <input
                            value={editItemName}
                            onChange={(e) => setEditItemName(e.target.value)}
                            placeholder="Item Name"
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={editItemPrice}
                            onChange={(e) => setEditItemPrice(e.target.value)}
                            placeholder="Price (₹)"
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          />
                          <input
                            value={editItemDesc}
                            onChange={(e) => setEditItemDesc(e.target.value)}
                            placeholder="Description"
                            className="rounded-DEFAULT bg-surface border border-brand-light px-3 py-1.5 text-body-sm"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-brand-light hover:border-brand-orange font-label text-[11px] text-brand-dark">
                              <span className="material-symbols-outlined text-[15px] text-brand-orange">add_photo_alternate</span>
                              {uploadingEditImg ? 'Uploading...' : editItemImageUrl ? 'Change Photo' : 'Photo'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleEditImagePick}
                                className="hidden"
                              />
                            </label>
                            {editItemImageUrl && (
                              <img src={editItemImageUrl} alt="Preview" className="w-8 h-8 rounded-lg object-cover border border-brand-light" />
                            )}
                            <label className="flex items-center gap-1.5 font-body text-body-sm">
                              <input type="checkbox" checked={editItemVeg} onChange={(e) => setEditItemVeg(e.target.checked)} />
                              Veg
                            </label>
                            <button
                              type="button"
                              onClick={() => void saveItemEdit(it)}
                              className="px-3.5 py-1.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-sm"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="px-3 py-1.5 rounded-full bg-surface border border-brand-light font-label text-label-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-muted-text">No menu items in this category.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const PartnerSettingsPage: React.FC = () => {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [isOpen, setIsOpen] = useState(true);
  const [isDelivery, setIsDelivery] = useState(true);
  const [closedReason, setClosedReason] = useState('');
  const [phone, setPhone] = useState('');
  const [prepMins, setPrepMins] = useState(25);
  const [desc, setDesc] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [kitchenLat, setKitchenLat] = useState('');
  const [kitchenLng, setKitchenLng] = useState('');
  const [kitchenAddress, setKitchenAddress] = useState('');
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState('');
  const [locError, setLocError] = useState('');
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [docs, setDocs] = useState<{
    fssaiNumber: string;
    fssaiFile: string;
    panNumber: string;
    panFile: string;
    bankFile: string;
    menuFile: string;
    gstNumber: string;
    gstFile: string;
    addressFile: string;
  }>({
    fssaiNumber: '',
    fssaiFile: '',
    panNumber: '',
    panFile: '',
    bankFile: '',
    menuFile: '',
    gstNumber: '',
    gstFile: '',
    addressFile: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get<{ restaurant: Restaurant }>('/api/v1/partner/dashboard')
      .then((res) => {
        const r = res.data?.restaurant;
        if (r) {
          setRestaurant(r);
          setIsOpen(Boolean(r.is_open));
          setIsDelivery(Boolean(r.is_delivery_enabled));
          setClosedReason(r.temporary_closed_reason || '');
          setPhone(r.phone || '');
          setPrepMins(r.estimated_prep_minutes || 25);
          setDesc(r.description || '');
          setLogoUrl(r.logo_url || '');
          setCoverUrl(r.cover_url || '');
          setKitchenAddress([r.address_line1, r.city, r.state, r.postal_code].filter(Boolean).join(', '));
          try {
            const rawLoc = localStorage.getItem(`decuise_partner_location_${r.id}`);
            if (rawLoc) {
              const parsed = JSON.parse(rawLoc) as { lat?: string; lng?: string; address?: string };
              if (parsed.lat) setKitchenLat(parsed.lat);
              if (parsed.lng) setKitchenLng(parsed.lng);
              if (parsed.address) setKitchenAddress(parsed.address);
            }
          } catch {
            // Ignore corrupt location draft
          }
          try {
            const rawDocs = localStorage.getItem(`decuise_partner_docs_${r.id}`);
            if (rawDocs) setDocs((prev) => ({ ...prev, ...JSON.parse(rawDocs) }));
          } catch {
            // Ignore corrupt draft
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const save = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSaved('');
    setError('');
    try {
      await apiClient.put('/api/v1/partner/profile', {
        is_open: isOpen,
        is_delivery_enabled: isDelivery,
        temporary_closed_reason: isOpen ? '' : closedReason.trim(),
        phone: phone.trim(),
        estimated_prep_minutes: Math.max(10, Number(prepMins) || 20),
        description: desc.trim(),
        logo_url: logoUrl.trim(),
        cover_url: coverUrl.trim(),
      });
      setRestaurant((prev) =>
        prev
          ? {
              ...prev,
              is_open: isOpen,
              is_delivery_enabled: isDelivery,
              temporary_closed_reason: isOpen ? '' : closedReason.trim(),
              phone: phone.trim(),
              estimated_prep_minutes: Math.max(10, Number(prepMins) || 20),
              description: desc.trim(),
              logo_url: logoUrl.trim() || null,
              cover_url: coverUrl.trim() || null,
            }
          : prev
      );
      if (restaurant?.id) {
        try {
          localStorage.setItem(`decuise_partner_docs_${restaurant.id}`, JSON.stringify(docs));
          localStorage.setItem(
            `decuise_partner_location_${restaurant.id}`,
            JSON.stringify({ lat: kitchenLat.trim(), lng: kitchenLng.trim(), address: kitchenAddress.trim() })
          );
        } catch {
          // Ignore storage quota errors
        }
      }
      setSaved('Profile, settings & document details saved.');
      setTimeout(() => setSaved(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-muted-text font-body text-body-md">Loading restaurant profile...</div>;
  }

  const detectKitchenLocation = () => {
    setLocError('');
    setLocMsg('');
    if (!('geolocation' in navigator)) {
      setLocError('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latStr = pos.coords.latitude.toFixed(6);
        const lngStr = pos.coords.longitude.toFixed(6);
        setKitchenLat(latStr);
        setKitchenLng(lngStr);
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latStr}&lon=${lngStr}`
          );
          if (resp.ok) {
            const data = (await resp.json()) as { display_name?: string };
            if (data.display_name) setKitchenAddress(data.display_name);
          }
        } catch {
          // Keep coordinates even if reverse geocode fails
        }
        if (restaurant?.id) {
          localStorage.setItem(
            `decuise_partner_location_${restaurant.id}`,
            JSON.stringify({ lat: latStr, lng: lngStr, address: kitchenAddress.trim() })
          );
        }
        setLocMsg('Location detected! Click Save Location to confirm.');
        setLocating(false);
      },
      () => {
        setLocError('Location permission denied. Allow location access or enter coordinates manually.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const saveKitchenLocation = async () => {
    setLocError('');
    setLocMsg('');
    const latNum = Number(kitchenLat.trim());
    const lngNum = Number(kitchenLng.trim());
    if (!kitchenLat.trim() || !kitchenLng.trim() || !Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      setLocError('Please detect your location or enter valid latitude and longitude.');
      return;
    }
    try {
      await apiClient.put('/api/v1/partner/profile', {
        latitude: latNum,
        longitude: lngNum,
        address_line1: kitchenAddress.trim(),
      });
      if (restaurant?.id) {
        localStorage.setItem(
          `decuise_partner_location_${restaurant.id}`,
          JSON.stringify({ lat: kitchenLat.trim(), lng: kitchenLng.trim(), address: kitchenAddress.trim() })
        );
      }
      setLocMsg('Kitchen location saved to database for live rider & customer tracking!');
    } catch (err) {
      setLocError(err instanceof Error ? err.message : 'Unable to save location to server.');
    }
  };

  const previewCover = coverUrl.trim() || logoUrl.trim();
  const displayName = restaurant?.name || 'Your Kitchen';

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      {/* Top Restaurant Identity Header */}
      <section className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {logoUrl.trim() ? (
            <img
              src={logoUrl.trim()}
              alt={displayName}
              className="w-14 h-14 rounded-2xl object-cover border border-brand-light shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-orange-tint text-brand-orange border border-brand-orange/20 inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[28px]">storefront</span>
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-[20px] font-bold text-brand-dark truncate">{displayName}</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold uppercase tracking-wide ${
                  isOpen ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
                }`}
              >
                {isOpen ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="font-body text-body-sm text-muted-text truncate mt-0.5">
              {[restaurant?.email, restaurant?.cuisine_types?.join(' • ')].filter(Boolean).join('  ·  ') || 'Manage your kitchen identity and ordering settings'}
            </p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="self-start sm:self-center inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-md font-semibold shadow-sm transition-colors shrink-0 disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[18px]">save</span>
          <span>{saving ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </section>

      {error && (
        <div className="rounded-xl bg-error/10 border border-error/25 px-4 py-2.5 font-body text-body-sm text-error">
          {error}
        </div>
      )}
      {saved && (
        <div className="rounded-xl bg-success/10 border border-success/25 px-4 py-2.5 font-label text-label-sm text-success inline-flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          <span>{saved}</span>
        </div>
      )}

      {/* Asymmetric 2-Column Layout (~65% Forms / ~35% Media & Live Preview) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.65fr_1fr] gap-5 items-start">
        {/* Left Column: Business Profile + Availability + Location */}
        <div className="flex flex-col gap-5">
          {/* Business Profile Card */}
          <section className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">badge</span>
              </span>
              <div>
                <h3 className="font-headline text-title-md font-bold text-brand-dark">Business Profile</h3>
                <p className="font-body text-[12px] text-muted-text">Core details shown to customers on decuIse</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-label text-label-sm text-muted-text mb-1.5">Restaurant Name</label>
                <input
                  value={displayName}
                  disabled
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-sm text-muted-text cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-muted-text mb-1.5">Partner Email</label>
                <input
                  value={restaurant?.email || ''}
                  disabled
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-sm text-muted-text cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-brand-dark mb-1.5">Contact Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl bg-brand-white border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark focus:ring-0"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-brand-dark mb-1.5">Estimated Prep Time (min)</label>
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={prepMins}
                  onChange={(e) => setPrepMins(Number(e.target.value))}
                  className="w-full rounded-xl bg-brand-white border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark focus:ring-0 tabular-nums"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="font-label text-label-sm text-brand-dark">Restaurant Description</label>
                <span className="font-mono text-[11px] text-muted-text">{desc.length}/300</span>
              </div>
              <textarea
                rows={3}
                maxLength={300}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Freshly prepared homestyle meals, signature biryanis, and fast local delivery."
                className="w-full rounded-xl bg-brand-white border border-brand-light focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark focus:ring-0 resize-none"
              />
            </div>
          </section>

          {/* Availability & Operations Card (Crisp Pill Toggles) */}
          <section className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-success/10 text-success inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">toggle_on</span>
              </span>
              <div>
                <h3 className="font-headline text-title-md font-bold text-brand-dark">Availability &amp; Operations</h3>
                <p className="font-body text-[12px] text-muted-text">Control whether your kitchen is visible and accepting orders</p>
              </div>
            </div>

            <div className="divide-y divide-brand-light/70">
              {/* Toggle: Accepting Orders */}
              <div className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="font-label text-label-md text-brand-dark">Accepting Orders (Online)</div>
                  <p className="font-body text-[12px] text-muted-text">
                    When off, your kitchen is hidden from the home feed and shows as Offline in search.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isOpen}
                  onClick={() => setIsOpen((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    isOpen ? 'bg-success' : 'bg-brand-dark/20'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      isOpen ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Toggle: Delivery Enabled */}
              <div className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="font-label text-label-md text-brand-dark">Delivery Enabled</div>
                  <p className="font-body text-[12px] text-muted-text">
                    Allow decuIse riders to pick up and deliver orders from your kitchen.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isDelivery}
                  onClick={() => setIsDelivery((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    isDelivery ? 'bg-brand-orange' : 'bg-brand-dark/20'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                      isDelivery ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {!isOpen && (
              <div>
                <label className="block font-label text-label-sm text-brand-dark mb-1.5">
                  Temporary Closed Reason (Optional)
                </label>
                <input
                  type="text"
                  value={closedReason}
                  onChange={(e) => setClosedReason(e.target.value)}
                  placeholder="e.g. Closed for kitchen maintenance, reopening at 6:00 PM"
                  className="w-full rounded-xl bg-error/5 border border-error/20 focus:border-error px-3.5 py-2.5 text-body-sm text-brand-dark focus:ring-0"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                to="/hours"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-subtle border border-brand-light hover:border-brand-dark font-label text-label-sm text-brand-dark transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">schedule</span>
                <span>Manage Operating Hours</span>
              </Link>
              <Link
                to="/menu"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-subtle border border-brand-light hover:border-brand-dark font-label text-label-sm text-brand-dark transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">restaurant_menu</span>
                <span>Edit Menu &amp; Categories</span>
              </Link>
            </div>
          </section>

          {/* My Location Card (For Customer Order Tracking) */}
          <section className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">my_location</span>
                </span>
                <div>
                  <h3 className="font-headline text-title-md font-bold text-brand-dark">My Location</h3>
                  <p className="font-body text-[12px] text-muted-text">
                    Save your kitchen location so customers and riders can track orders accurately.
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${
                  kitchenLat && kitchenLng ? 'bg-success/15 text-success' : 'bg-orange-tint text-brand-orange'
                }`}
              >
                {kitchenLat && kitchenLng ? 'Saved' : 'Not Set'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-label-sm text-brand-dark mb-1">Latitude</label>
                <input
                  type="text"
                  value={kitchenLat}
                  onChange={(e) => setKitchenLat(e.target.value)}
                  placeholder="e.g. 16.544900"
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2 text-body-sm font-mono focus:ring-0"
                />
              </div>
              <div>
                <label className="block font-label text-label-sm text-brand-dark mb-1">Longitude</label>
                <input
                  type="text"
                  value={kitchenLng}
                  onChange={(e) => setKitchenLng(e.target.value)}
                  placeholder="e.g. 81.521200"
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2 text-body-sm font-mono focus:ring-0"
                />
              </div>
            </div>

            <div>
              <label className="block font-label text-label-sm text-brand-dark mb-1">Kitchen Address / Landmark</label>
              <textarea
                rows={2}
                value={kitchenAddress}
                onChange={(e) => setKitchenAddress(e.target.value)}
                placeholder="Street, area, city, pincode..."
                className="w-full rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3.5 py-2 text-body-sm text-brand-dark focus:ring-0 resize-none"
              />
            </div>

            {locError && <p className="font-body text-body-sm text-error">{locError}</p>}
            {locMsg && <p className="font-label text-label-sm text-success">{locMsg}</p>}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={locating}
                onClick={detectKitchenLocation}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-orange hover:bg-orange-hover text-on-brand-orange font-label text-label-sm font-semibold transition-colors disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[16px]">my_location</span>
                <span>{locating ? 'Detecting...' : 'Use My Current Location'}</span>
              </button>
              <button
                type="button"
                onClick={saveKitchenLocation}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-success hover:opacity-95 text-on-success font-label text-label-sm font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">save</span>
                <span>Save Location</span>
              </button>
              {kitchenLat && kitchenLng && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${encodeURIComponent(kitchenLat)}&mlon=${encodeURIComponent(kitchenLng)}#map=17/${encodeURIComponent(kitchenLat)}/${encodeURIComponent(kitchenLng)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-surface-subtle border border-brand-light hover:border-brand-dark font-label text-label-sm text-brand-dark transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">map</span>
                  <span>View on Map</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setMapPickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-purple-tint hover:bg-brand-purple hover:text-white text-on-purple-tint font-label text-label-sm font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">add_location_alt</span>
                <span>Set Pin on Map</span>
              </button>
            </div>
          </section>

          {mapPickerOpen && (
            <PartnerMapPickerModal
              initialLat={kitchenLat}
              initialLng={kitchenLng}
              onClose={() => setMapPickerOpen(false)}
              onConfirm={async (latStr, lngStr, addr) => {
                setKitchenLat(latStr);
                setKitchenLng(lngStr);
                const finalAddr = addr || kitchenAddress.trim();
                if (addr) setKitchenAddress(addr);
                setMapPickerOpen(false);
                setLocError('');
                try {
                  const latNum = Number(latStr);
                  const lngNum = Number(lngStr);
                  if (Number.isFinite(latNum) && Number.isFinite(lngNum)) {
                    await apiClient.put('/api/v1/partner/profile', {
                      latitude: latNum,
                      longitude: lngNum,
                      address_line1: finalAddr,
                    });
                  }
                  if (restaurant?.id) {
                    localStorage.setItem(
                      `decuise_partner_location_${restaurant.id}`,
                      JSON.stringify({ lat: latStr, lng: lngStr, address: finalAddr })
                    );
                  }
                  setLocMsg('Kitchen pin saved to database for live rider & customer tracking!');
                } catch (err) {
                  setLocError(err instanceof Error ? err.message : 'Unable to save pin to server; click Save Location to retry.');
                }
              }}
            />
          )}

          {/* Address & Store Snapshot */}
          <section className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-purple-tint text-brand-purple inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">location_on</span>
              </span>
              <div>
                <h3 className="font-headline text-title-md font-bold text-brand-dark">Location &amp; Store Summary</h3>
                <p className="font-body text-[12px] text-muted-text">Managed by decuIse Admin for verified kitchens</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl bg-surface-subtle p-3">
                <div className="font-label text-[10px] uppercase text-muted-text">Rating</div>
                <div className="font-headline text-title-md text-brand-dark tabular-nums">
                  {Number(restaurant?.rating_avg || 0).toFixed(1)} ★
                </div>
              </div>
              <div className="rounded-xl bg-surface-subtle p-3">
                <div className="font-label text-[10px] uppercase text-muted-text">Reviews</div>
                <div className="font-headline text-title-md text-brand-dark tabular-nums">
                  {restaurant?.rating_count || 0}
                </div>
              </div>
              <div className="rounded-xl bg-surface-subtle p-3">
                <div className="font-label text-[10px] uppercase text-muted-text">Min Order</div>
                <div className="font-headline text-title-md text-brand-dark tabular-nums">
                  {restaurant?.min_order_minor ? formatMoney(restaurant.min_order_minor) : 'None'}
                </div>
              </div>
              <div className="rounded-xl bg-surface-subtle p-3">
                <div className="font-label text-[10px] uppercase text-muted-text">City</div>
                <div className="font-headline text-title-md text-brand-dark truncate">
                  {restaurant?.city || 'Local'}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Live Customer Card Preview */}
        <div className="flex flex-col gap-5">
          {/* Live Customer App Preview */}
          <section className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm uppercase tracking-wider text-muted-text">
                Customer App Preview
              </span>
              <span className="px-2 py-0.5 rounded-full bg-surface-subtle font-label text-[10px] text-muted-text">
                Live
              </span>
            </div>

            <div className="rounded-2xl border border-brand-light overflow-hidden bg-surface">
              <div className={`relative aspect-[16/10] bg-surface-subtle overflow-hidden ${!isOpen ? 'grayscale opacity-75' : ''}`}>
                {previewCover ? (
                  <img src={previewCover} alt={displayName} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-brand-dark flex items-center justify-center">
                    <span className="material-symbols-outlined text-[42px] text-brand-yellow/80">restaurant</span>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent" />
                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-brand-yellow text-brand-dark font-label text-[11px] font-semibold">
                    {restaurant?.min_order_minor ? `Min ${formatMoney(restaurant.min_order_minor)}` : 'No Min Order'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold ${
                      isOpen ? 'bg-brand-purple text-brand-white' : 'bg-error text-on-error'
                    }`}
                  >
                    {isOpen ? 'ONLINE' : 'OFFLINE'}
                  </span>
                </div>
              </div>

              <div className="p-3.5 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline text-title-md text-brand-dark truncate">{displayName}</span>
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-success/15 text-success font-label text-[11px] shrink-0">
                    <span className="material-symbols-outlined text-[12px]">star</span>
                    {Number(restaurant?.rating_avg || 5).toFixed(1)}
                  </span>
                </div>
                <div className="font-label text-[11px] text-brand-dark">
                  {prepMins}–{Number(prepMins) + 10} mins · {isDelivery ? 'Local Delivery' : 'Pickup Only'}
                </div>
                <p className="font-body text-[12px] text-muted-text line-clamp-2">
                  {desc || 'Add a description to tell customers what makes your kitchen special.'}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Compliance & Verification Documents (6 Cards) */}
      <section className="flex flex-col gap-4 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-headline text-headline-sm font-bold text-brand-dark">
              Compliance &amp; Verification Documents
            </h3>
            <p className="font-body text-body-sm text-muted-text">
              Upload your kitchen licenses, tax documents, and payout proof for verification.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">
            Saved on Save Changes
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {/* 1. FSSAI Certificate */}
          <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-success/10 text-success inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">verified_user</span>
                </span>
                <span className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${docs.fssaiFile || docs.fssaiNumber.length === 14 ? 'bg-success/15 text-success' : 'bg-orange-tint text-brand-orange'}`}>
                  {docs.fssaiFile || docs.fssaiNumber.length === 14 ? 'Added' : 'Required'}
                </span>
              </div>
              <h4 className="font-headline text-title-md font-bold text-brand-dark">FSSAI Certificate</h4>
              <p className="font-body text-[12px] text-muted-text leading-snug">
                Proof of food safety registration or license based on kitchen size and sales.
              </p>
              <input
                type="text"
                inputMode="numeric"
                maxLength={14}
                value={docs.fssaiNumber}
                onChange={(e) => setDocs((d) => ({ ...d, fssaiNumber: e.target.value.replace(/\D/g, '').slice(0, 14) }))}
                placeholder="14-digit FSSAI number"
                className="w-full rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3 py-2 text-body-sm font-mono focus:ring-0"
              />
            </div>
            <label className="cursor-pointer w-full py-2 px-3 rounded-xl border border-dashed border-brand-orange/40 bg-orange-tint/40 hover:bg-orange-tint text-center font-label text-label-sm text-brand-orange truncate transition-colors">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                {docs.fssaiFile || 'Upload FSSAI Copy'}
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                className="sr-only"
                onChange={(e) => setDocs((d) => ({ ...d, fssaiFile: e.target.files?.[0]?.name || d.fssaiFile }))}
              />
            </label>
          </div>

          {/* 2. PAN Card */}
          <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">credit_card</span>
                </span>
                <span className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${docs.panFile || docs.panNumber.length === 10 ? 'bg-success/15 text-success' : 'bg-orange-tint text-brand-orange'}`}>
                  {docs.panFile || docs.panNumber.length === 10 ? 'Added' : 'Required'}
                </span>
              </div>
              <h4 className="font-headline text-title-md font-bold text-brand-dark">PAN Card</h4>
              <p className="font-body text-[12px] text-muted-text leading-snug">
                Owner&apos;s personal PAN (for sole owners/home kitchens) or business PAN (for firms).
              </p>
              <input
                type="text"
                maxLength={10}
                value={docs.panNumber}
                onChange={(e) => setDocs((d) => ({ ...d, panNumber: e.target.value.toUpperCase().slice(0, 10) }))}
                placeholder="10-character PAN (e.g. ABCDE1234F)"
                className="w-full rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3 py-2 text-body-sm font-mono uppercase focus:ring-0"
              />
            </div>
            <label className="cursor-pointer w-full py-2 px-3 rounded-xl border border-dashed border-brand-orange/40 bg-orange-tint/40 hover:bg-orange-tint text-center font-label text-label-sm text-brand-orange truncate transition-colors">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                {docs.panFile || 'Upload PAN Card'}
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                className="sr-only"
                onChange={(e) => setDocs((d) => ({ ...d, panFile: e.target.files?.[0]?.name || d.panFile }))}
              />
            </label>
          </div>

          {/* 3. Bank Account Proof */}
          <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-purple-tint text-brand-purple inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">account_balance</span>
                </span>
                <span className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${docs.bankFile ? 'bg-success/15 text-success' : 'bg-orange-tint text-brand-orange'}`}>
                  {docs.bankFile ? 'Added' : 'Required'}
                </span>
              </div>
              <h4 className="font-headline text-title-md font-bold text-brand-dark">Bank Account Proof</h4>
              <p className="font-body text-[12px] text-muted-text leading-snug">
                Cancelled cheque, passbook copy, or bank statement for payouts.
              </p>
            </div>
            <label className="cursor-pointer w-full py-2 px-3 rounded-xl border border-dashed border-brand-orange/40 bg-orange-tint/40 hover:bg-orange-tint text-center font-label text-label-sm text-brand-orange truncate transition-colors">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                {docs.bankFile || 'Upload Cheque / Statement'}
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                className="sr-only"
                onChange={(e) => setDocs((d) => ({ ...d, bankFile: e.target.files?.[0]?.name || d.bankFile }))}
              />
            </label>
          </div>

          {/* 4. Menu & Food Photos */}
          <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-brand-yellow/50 text-brand-dark inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">photo_library</span>
                </span>
                <span className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${docs.menuFile ? 'bg-success/15 text-success' : 'bg-orange-tint text-brand-orange'}`}>
                  {docs.menuFile ? 'Added' : 'Required'}
                </span>
              </div>
              <h4 className="font-headline text-title-md font-bold text-brand-dark">Menu &amp; Food Photos</h4>
              <p className="font-body text-[12px] text-muted-text leading-snug">
                Item list with prices, veg/non-veg labels, and clear dish/kitchen photos.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                to="/menu"
                className="px-3 py-2 rounded-xl bg-surface-subtle border border-brand-light hover:border-brand-dark font-label text-label-sm text-brand-dark shrink-0"
              >
                Open Menu
              </Link>
              <label className="cursor-pointer flex-1 py-2 px-3 rounded-xl border border-dashed border-brand-orange/40 bg-orange-tint/40 hover:bg-orange-tint text-center font-label text-label-sm text-brand-orange truncate transition-colors">
                {docs.menuFile || 'Upload Photos'}
                <input
                  type="file"
                  accept=".pdf,image/*"
                  className="sr-only"
                  onChange={(e) => setDocs((d) => ({ ...d, menuFile: e.target.files?.[0]?.name || d.menuFile }))}
                />
              </label>
            </div>
          </div>

          {/* 5. GST Certificate */}
          <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-surface-subtle text-brand-dark inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">receipt_long</span>
                </span>
                <span className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${docs.gstFile || docs.gstNumber ? 'bg-success/15 text-success' : 'bg-surface-subtle text-muted-text'}`}>
                  {docs.gstFile || docs.gstNumber ? 'Added' : 'Optional'}
                </span>
              </div>
              <h4 className="font-headline text-title-md font-bold text-brand-dark">GST Certificate</h4>
              <p className="font-body text-[12px] text-muted-text leading-snug">
                Needed only if the business is registered for GST.
              </p>
              <input
                type="text"
                maxLength={15}
                value={docs.gstNumber}
                onChange={(e) => setDocs((d) => ({ ...d, gstNumber: e.target.value.toUpperCase().slice(0, 15) }))}
                placeholder="15-character GSTIN (if applicable)"
                className="w-full rounded-xl bg-surface-subtle border border-brand-light focus:border-brand-orange px-3 py-2 text-body-sm font-mono uppercase focus:ring-0"
              />
            </div>
            <label className="cursor-pointer w-full py-2 px-3 rounded-xl border border-dashed border-brand-light bg-surface-subtle/60 hover:bg-surface-subtle text-center font-label text-label-sm text-brand-dark truncate transition-colors">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                {docs.gstFile || 'Upload GST Certificate'}
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                className="sr-only"
                onChange={(e) => setDocs((d) => ({ ...d, gstFile: e.target.files?.[0]?.name || d.gstFile }))}
              />
            </label>
          </div>

          {/* 6. Address / Shop Proof */}
          <div className="bg-brand-white border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="w-10 h-10 rounded-xl bg-surface-subtle text-brand-dark inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">home_work</span>
                </span>
                <span className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${docs.addressFile ? 'bg-success/15 text-success' : 'bg-surface-subtle text-muted-text'}`}>
                  {docs.addressFile ? 'Added' : 'Optional'}
                </span>
              </div>
              <h4 className="font-headline text-title-md font-bold text-brand-dark">Address / Shop Proof</h4>
              <p className="font-body text-[12px] text-muted-text leading-snug">
                Rent agreement, utility bill, shop license, or sample bill during verification.
              </p>
            </div>
            <label className="cursor-pointer w-full py-2 px-3 rounded-xl border border-dashed border-brand-light bg-surface-subtle/60 hover:bg-surface-subtle text-center font-label text-label-sm text-brand-dark truncate transition-colors">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                {docs.addressFile || 'Upload Shop / Address Proof'}
              </span>
              <input
                type="file"
                accept=".pdf,image/*"
                className="sr-only"
                onChange={(e) => setDocs((d) => ({ ...d, addressFile: e.target.files?.[0]?.name || d.addressFile }))}
              />
            </label>
          </div>
        </div>
      </section>
    </form>
  );
};

export const PartnerFinancePage: React.FC = () => {
  type PartnerSettlementRow = RestaurantSettlement & { order_id?: string | null };
  const [settlements, setSettlements] = useState<PartnerSettlementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ALL' | 'PENDING' | 'SETTLED'>('ALL');
  const [query, setQuery] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const r = await apiClient.get<PartnerSettlementRow[]>('/api/v1/partner/settlements');
      setSettlements(r.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const isSettled = (status: string) =>
    ['SETTLED', 'PAID', 'COMPLETED'].includes((status || '').toUpperCase());

  const totalGross = settlements.reduce((sum, s) => sum + (s.gross_sales_minor || 0), 0);
  const totalCommission = settlements.reduce((sum, s) => sum + (s.commission_minor || 0), 0);
  const totalNet = settlements.reduce((sum, s) => sum + (s.net_payout_minor || 0), 0);

  const pendingRows = settlements.filter((s) => !isSettled(s.status));
  const settledRows = settlements.filter((s) => isSettled(s.status));
  const pendingNet = pendingRows.reduce((sum, s) => sum + (s.net_payout_minor || 0), 0);
  const settledNet = settledRows.reduce((sum, s) => sum + (s.net_payout_minor || 0), 0);

  const netPct = totalGross > 0 ? Math.round((totalNet / totalGross) * 100) : 0;
  const commPct = totalGross > 0 ? Math.max(0, 100 - netPct) : 0;

  const q = query.trim().toLowerCase();
  const filtered = settlements.filter((s) => {
    if (tab === 'PENDING' && isSettled(s.status)) return false;
    if (tab === 'SETTLED' && !isSettled(s.status)) return false;
    if (!q) return true;
    return (
      (s.id || '').toLowerCase().includes(q) ||
      (s.order_id || '').toLowerCase().includes(q) ||
      (s.status || '').toLowerCase().includes(q)
    );
  });

  const filteredGross = filtered.reduce((sum, s) => sum + (s.gross_sales_minor || 0), 0);
  const filteredCommission = filtered.reduce((sum, s) => sum + (s.commission_minor || 0), 0);
  const filteredNet = filtered.reduce((sum, s) => sum + (s.net_payout_minor || 0), 0);

  const shortRef = (id?: string | null) =>
    id && id.length > 10 ? `#${id.slice(-8).toUpperCase()}` : id || '—';

  const statusPill = (status: string) => {
    if (isSettled(status)) {
      return { label: status.replace(/_/g, ' '), cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    return { label: status.replace(/_/g, ' ') || 'PENDING', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  };

  return (
    <div className="flex flex-col gap-5">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
            <span>Gross Sales</span>
            <span className="material-symbols-outlined text-[18px] text-brand-orange">trending_up</span>
          </div>
          <div className="font-headline text-xl font-bold text-brand-dark tabular-nums mt-1.5">
            {loading ? '—' : formatMoney(totalGross)}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">{settlements.length} settlements</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
            <span>Commission</span>
            <span className="material-symbols-outlined text-[18px] text-muted-text">percent</span>
          </div>
          <div className="font-headline text-xl font-bold text-brand-dark tabular-nums mt-1.5">
            {loading ? '—' : formatMoney(totalCommission)}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">{commPct}% effective rate</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
            <span>Net Payout</span>
            <span className="material-symbols-outlined text-[18px] text-emerald-600">account_balance_wallet</span>
          </div>
          <div className="font-headline text-xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {loading ? '—' : formatMoney(totalNet)}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">{netPct}% of gross</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm">
          <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
            <span>Pending Payout</span>
            <span className="material-symbols-outlined text-[18px] text-amber-600">schedule</span>
          </div>
          <div className="font-headline text-xl font-bold text-amber-700 tabular-nums mt-1.5">
            {loading ? '—' : formatMoney(pendingNet)}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">{pendingRows.length} awaiting</div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm col-span-2 lg:col-span-1">
          <div className="text-[11px] font-label text-muted-text uppercase flex items-center justify-between">
            <span>Settled Paid</span>
            <span className="material-symbols-outlined text-[18px] text-emerald-600">verified</span>
          </div>
          <div className="font-headline text-xl font-bold text-brand-dark tabular-nums mt-1.5">
            {loading ? '—' : formatMoney(settledNet)}
          </div>
          <div className="text-[11px] text-muted-text mt-0.5">{settledRows.length} completed</div>
        </div>
      </div>

      {/* Payout Ratio Breakdown Bar */}
      <div className="bg-surface border border-brand-light rounded-2xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-headline text-sm font-bold text-brand-dark">Payout &amp; Commission Breakdown</h3>
            <p className="text-[11px] text-muted-text">Your share of gross sales versus platform commission.</p>
          </div>
          <div className="flex items-center gap-4 text-xs font-label">
            <span className="inline-flex items-center gap-1.5 text-brand-dark">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Net Payout ({netPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted-text">
              <span className="w-2.5 h-2.5 rounded-full bg-brand-orange" />
              Commission ({commPct}%)
            </span>
          </div>
        </div>
        <div className="w-full h-3 rounded-full bg-surface-subtle overflow-hidden flex">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${netPct}%` }} />
          <div className="h-full bg-brand-orange transition-all" style={{ width: `${commPct}%` }} />
        </div>
      </div>

      {/* Settlements Ledger */}
      <div className="bg-surface border border-brand-light rounded-2xl p-5 md:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-headline text-headline-sm text-brand-dark">Settlements &amp; Commission History</h2>
            <p className="text-xs text-muted-text mt-0.5">
              Monitor every order settlement, commission deduction, and payout status.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ref or order ID..."
              className="rounded-full bg-surface-subtle border border-brand-light px-3.5 py-1.5 text-xs text-brand-dark w-52 focus:outline-none focus:border-brand-orange"
            />
            <button
              type="button"
              onClick={() => void load()}
              className="px-3.5 py-1.5 rounded-full border border-brand-light text-xs font-label text-brand-dark hover:bg-surface-subtle"
            >
              Refresh
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-2 mb-4">
          {([
            { k: 'ALL', label: `All (${settlements.length})` },
            { k: 'PENDING', label: `Pending (${pendingRows.length})` },
            { k: 'SETTLED', label: `Settled (${settledRows.length})` },
          ] as const).map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k)}
              className={`px-3.5 py-1.5 rounded-full font-label text-xs border transition-colors ${
                tab === t.k
                  ? 'bg-brand-orange text-on-brand-orange border-brand-orange'
                  : 'bg-surface-subtle text-brand-dark border-brand-light hover:border-brand-orange/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-text">Loading settlements...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center gap-2">
            <span className="w-12 h-12 rounded-full bg-surface-subtle text-muted-text inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">account_balance_wallet</span>
            </span>
            <div className="font-headline text-sm font-bold text-brand-dark mt-1">No settlements found</div>
            <p className="text-xs text-muted-text">
              Completed orders and payouts matching this filter will appear here.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left font-body text-sm">
                <thead className="bg-surface-subtle border-y border-brand-light font-label text-[11px] text-muted-text uppercase">
                  <tr>
                    <th className="py-3 px-3">Settlement Ref</th>
                    <th className="py-3 px-3">Order Ref</th>
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3 text-right">Gross Sales</th>
                    <th className="py-3 px-3 text-right">Commission</th>
                    <th className="py-3 px-3 text-right">Net Payout</th>
                    <th className="py-3 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-light/70">
                  {filtered.map((s) => {
                    const pill = statusPill(s.status);
                    const rate =
                      s.gross_sales_minor > 0
                        ? Math.round((s.commission_minor / s.gross_sales_minor) * 100)
                        : 0;
                    const dt = s.created_at
                      ? new Date(s.created_at).toLocaleString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          hour: 'numeric',
                          minute: '2-digit',
                        })
                      : '—';
                    return (
                      <tr key={s.id} className="hover:bg-surface-subtle/60 transition-colors">
                        <td className="py-3 px-3 font-mono text-xs font-semibold text-brand-dark whitespace-nowrap">
                          {shortRef(s.id)}
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-muted-text whitespace-nowrap">
                          {shortRef(s.order_id)}
                        </td>
                        <td className="py-3 px-3 text-xs text-muted-text whitespace-nowrap">{dt}</td>
                        <td className="py-3 px-3 text-xs text-brand-dark tabular-nums text-right whitespace-nowrap">
                          {formatMoney(s.gross_sales_minor)}
                        </td>
                        <td className="py-3 px-3 text-xs text-muted-text tabular-nums text-right whitespace-nowrap">
                          {formatMoney(s.commission_minor)} <span className="text-[10px]">({rate}%)</span>
                        </td>
                        <td className="py-3 px-3 text-xs font-bold text-emerald-700 tabular-nums text-right whitespace-nowrap">
                          {formatMoney(s.net_payout_minor)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${pill.cls}`}
                          >
                            {pill.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-surface-subtle border-t border-brand-light font-label text-xs text-brand-dark">
                  <tr>
                    <td colSpan={3} className="py-3 px-3 uppercase tracking-wide text-muted-text">
                      Filtered Totals ({filtered.length})
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold">{formatMoney(filteredGross)}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold">{formatMoney(filteredCommission)}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold text-emerald-700">
                      {formatMoney(filteredNet)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden flex flex-col gap-3">
              {filtered.map((s) => {
                const pill = statusPill(s.status);
                const rate =
                  s.gross_sales_minor > 0 ? Math.round((s.commission_minor / s.gross_sales_minor) * 100) : 0;
                const dt = s.created_at
                  ? new Date(s.created_at).toLocaleString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : '';
                return (
                  <div key={s.id} className="rounded-xl border border-brand-light bg-surface-subtle p-4 flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-xs font-bold text-brand-dark">{shortRef(s.id)}</div>
                        <div className="text-[11px] text-muted-text mt-0.5">
                          Order {shortRef(s.order_id)}
                          {dt ? ` · ${dt}` : ''}
                        </div>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full border font-label text-[10px] font-semibold uppercase ${pill.cls}`}
                      >
                        {pill.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-brand-light text-xs">
                      <div>
                        <span className="text-[10px] text-muted-text block">Gross</span>
                        <strong className="tabular-nums text-brand-dark">{formatMoney(s.gross_sales_minor)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-text block">Fee ({rate}%)</span>
                        <strong className="tabular-nums text-muted-text">{formatMoney(s.commission_minor)}</strong>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-muted-text block">Net Payout</span>
                        <strong className="tabular-nums text-emerald-700">{formatMoney(s.net_payout_minor)}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const PartnerNotificationsPage: React.FC = () => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  useEffect(() => {
    apiClient.get<NotificationItem[]>('/api/v1/notifications').then((r) => setItems(r.data ?? []));
  }, []);
  return (
    <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
      <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Partner Notifications</h2>
      {items.length === 0 ? <p className="text-muted-text">No notifications.</p> : items.map((n) => (
        <div key={n.id} className="py-3 border-b border-brand-light">
          <div className="font-label text-label-md">{n.title}</div>
          <div className="font-body text-body-sm text-muted-text">{n.body}</div>
        </div>
      ))}
    </div>
  );
};

export const PartnerSupportPage: React.FC = () => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const load = () => apiClient.get<SupportTicket[]>('/api/v1/support/tickets').then((r) => setTickets(r.data ?? []));
  useEffect(() => { void load(); }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-3">Partner Support Tickets</h2>
        {tickets.map((t) => (
          <div key={t.id} className="py-2 border-b border-brand-light">
            <div className="font-label text-label-md">{t.subject} ({t.status})</div>
            <div className="font-body text-body-sm text-muted-text">{t.message}</div>
          </div>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await apiClient.post('/api/v1/support/tickets', { subject, message });
          setSubject('');
          setMessage('');
          await load();
        }}
        className="bg-surface-subtle border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-3"
      >
        <h2 className="font-headline text-headline-sm text-brand-dark">Contact Partner Support</h2>
        <input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
        <textarea rows={3} placeholder="Message" value={message} onChange={(e) => setMessage(e.target.value)} required className="rounded-DEFAULT bg-surface border border-brand-light px-3.5 py-2 text-body-md" />
        <button type="submit" className="self-start px-5 py-2 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md">Send</button>
      </form>
    </div>
  );
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface OperatingHourRow {
  day_of_week: number;
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

const DEFAULT_HOURS: OperatingHourRow[] = DAYS.map((_, idx) => ({
  day_of_week: idx,
  open_time: '09:00',
  close_time: '22:00',
  is_closed: false,
}));

function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function getDurationMinutes(openTime: string, closeTime: string): number {
  const start = timeToMinutes(openTime);
  const end = timeToMinutes(closeTime);
  if (end === start) return 0;
  return end > start ? end - start : 24 * 60 - start + end;
}

function formatDuration(mins: number): string {
  if (mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = (hhmm || '00:00').split(':').map(Number);
  if (!Number.isFinite(hRaw) || !Number.isFinite(mRaw)) return hhmm;
  const suffix = hRaw >= 12 ? 'PM' : 'AM';
  const h = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h}:${String(mRaw).padStart(2, '0')} ${suffix}`;
}

export const PartnerOperatingHoursPage: React.FC = () => {
  const [hours, setHours] = useState<OperatingHourRow[]>(DEFAULT_HOURS);
  const [initialHours, setInitialHours] = useState<OperatingHourRow[]>(DEFAULT_HOURS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  const loadHours = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiClient.get<
        Array<{ day_of_week: number; open_time: string; close_time: string; is_closed: number | boolean }>
      >('/api/v1/partner/hours');
      if (res.data && res.data.length > 0) {
        const merged = DEFAULT_HOURS.map((d) => {
          const match = res.data?.find((x) => Number(x.day_of_week) === d.day_of_week);
          return match
            ? {
                day_of_week: d.day_of_week,
                open_time: match.open_time || d.open_time,
                close_time: match.close_time || d.close_time,
                is_closed: Boolean(match.is_closed),
              }
            : d;
        });
        setHours(merged);
        setInitialHours(merged);
      } else {
        setHours(DEFAULT_HOURS);
        setInitialHours(DEFAULT_HOURS);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load operating hours.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHours();
  }, [loadHours]);

  const isDirty = useMemo(() => JSON.stringify(hours) !== JSON.stringify(initialHours), [hours, initialHours]);

  const todayIdx = new Date().getDay();
  const todayRow = hours[todayIdx] || DEFAULT_HOURS[todayIdx];

  const isCurrentlyOpen = useMemo(() => {
    if (!todayRow || todayRow.is_closed) return false;
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const start = timeToMinutes(todayRow.open_time);
    const end = timeToMinutes(todayRow.close_time);
    if (start === end) return false;
    if (end > start) return nowMins >= start && nowMins < end;
    return nowMins >= start || nowMins < end;
  }, [todayRow]);

  const summary = useMemo(() => {
    let openDays = 0;
    let totalWeeklyMins = 0;
    for (const h of hours) {
      if (!h.is_closed) {
        openDays += 1;
        totalWeeklyMins += getDurationMinutes(h.open_time, h.close_time);
      }
    }
    return { openDays, closedDays: 7 - openDays, totalWeeklyMins };
  }, [hours]);

  const applyPreset = (openTime: string, closeTime: string, closeDays: number[] = []) => {
    setSavedMsg('');
    setHours((prev) =>
      prev.map((h) => ({
        ...h,
        open_time: openTime,
        close_time: closeTime,
        is_closed: closeDays.includes(h.day_of_week),
      }))
    );
  };

  const copyRowToAll = (source: OperatingHourRow) => {
    setSavedMsg('');
    setHours((prev) =>
      prev.map((h) => ({
        ...h,
        open_time: source.open_time,
        close_time: source.close_time,
        is_closed: source.is_closed,
      }))
    );
    setSavedMsg(`Copied ${DAYS[source.day_of_week]}'s schedule to all days. Remember to save.`);
    window.setTimeout(() => setSavedMsg(''), 3500);
  };

  const copyRowToWeekdays = (source: OperatingHourRow) => {
    setSavedMsg('');
    setHours((prev) =>
      prev.map((h) =>
        h.day_of_week >= 1 && h.day_of_week <= 5
          ? {
              ...h,
              open_time: source.open_time,
              close_time: source.close_time,
              is_closed: source.is_closed,
            }
          : h
      )
    );
    setSavedMsg(`Applied ${DAYS[source.day_of_week]}'s hours to Monday–Friday.`);
    window.setTimeout(() => setSavedMsg(''), 3500);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedMsg('');
    const invalid = hours.find((h) => !h.is_closed && timeToMinutes(h.open_time) === timeToMinutes(h.close_time));
    if (invalid) {
      setErrorMsg(`Opening and closing times cannot be identical on ${DAYS[invalid.day_of_week]}.`);
      return;
    }
    setSaving(true);
    try {
      await apiClient.put('/api/v1/partner/hours', hours);
      setInitialHours(hours);
      setSavedMsg('Operating hours saved and synced with customers.');
      window.setTimeout(() => setSavedMsg(''), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save operating hours.');
    } finally {
      setSaving(false);
    }
  };

  const presets = [
    { label: 'Standard', sub: '9 AM – 10 PM', open: '09:00', close: '22:00' },
    { label: 'All Day', sub: '8 AM – 11 PM', open: '08:00', close: '23:00' },
    { label: 'Lunch & Dinner', sub: '11 AM – 11 PM', open: '11:00', close: '23:00' },
    { label: 'Late Night', sub: '6 PM – 2 AM', open: '18:00', close: '02:00' },
  ];

  return (
    <form onSubmit={save} className="max-w-5xl flex flex-col gap-5 pb-8">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Schedule Status
            </span>
            <span
              className={`w-8 h-8 rounded-xl inline-flex items-center justify-center ${
                isCurrentlyOpen ? 'bg-emerald-50 text-emerald-700' : 'bg-surface-subtle text-muted-text'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isCurrentlyOpen ? 'storefront' : 'schedule'}
              </span>
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isCurrentlyOpen ? 'bg-emerald-500 animate-pulse' : 'bg-muted-text/50'
              }`}
            />
            <span className={`font-display text-xl font-bold ${isCurrentlyOpen ? 'text-emerald-700' : 'text-brand-dark'}`}>
              {loading ? '—' : isCurrentlyOpen ? 'Open Now' : 'Closed Now'}
            </span>
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            Based on {DAYS[todayIdx]}&apos;s hours
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Today&apos;s Window
            </span>
            <span className="w-8 h-8 rounded-xl bg-orange-tint text-brand-orange inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">today</span>
            </span>
          </div>
          <div className="font-display text-lg font-bold text-brand-dark mt-2 tabular-nums leading-tight">
            {loading
              ? '—'
              : todayRow.is_closed
                ? 'Closed Today'
                : `${formatTime12h(todayRow.open_time)} – ${formatTime12h(todayRow.close_time)}`}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {todayRow.is_closed
              ? 'Orders paused for today'
              : `${formatDuration(getDurationMinutes(todayRow.open_time, todayRow.close_time))} open today`}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Open Days
            </span>
            <span className="w-8 h-8 rounded-xl bg-purple-tint text-brand-purple inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">calendar_month</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-dark mt-2 tabular-nums">
            {loading ? '—' : `${summary.openDays} / 7`}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">
            {summary.closedDays === 0
              ? 'Open every day of the week'
              : `${summary.closedDays} closed day${summary.closedDays === 1 ? '' : 's'}`}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
              Weekly Hours
            </span>
            <span className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 inline-flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">timelapse</span>
            </span>
          </div>
          <div className="font-display text-2xl font-bold text-brand-dark mt-2 tabular-nums">
            {loading ? '—' : formatDuration(summary.totalWeeklyMins)}
          </div>
          <div className="font-body text-[11px] text-muted-text mt-1">Total scheduled service time</div>
        </div>
      </div>

      {/* Main Weekly Schedule Card */}
      <div className="bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden">
        {/* Header & Quick Presets */}
        <div className="p-5 border-b border-brand-light flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-headline text-headline-sm text-brand-dark">Weekly Operating Hours</h2>
                {isDirty && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-label text-[11px] font-bold text-amber-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="font-body text-xs text-muted-text mt-0.5">
                Set when customers can place orders from your kitchen. Overnight schedules (e.g. 6 PM – 2 AM) are supported.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadHours()}
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-xs font-semibold text-brand-dark shrink-0 self-start sm:self-auto transition-colors disabled:opacity-50"
            >
              <span className={`material-symbols-outlined text-[16px] ${loading ? 'animate-spin' : ''}`}>refresh</span>
              Reload
            </button>
          </div>

          {/* Preset Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-label text-[11px] font-bold uppercase tracking-wider text-muted-text mr-1">
              Quick Presets:
            </span>
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p.open, p.close)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-subtle hover:bg-orange-tint border border-brand-light hover:border-brand-orange/35 font-label text-xs text-brand-dark hover:text-brand-orange transition-colors"
              >
                <span className="font-semibold">{p.label}</span>
                <span className="text-[11px] text-muted-text">{p.sub}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="mx-5 mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{errorMsg}</span>
          </div>
        )}
        {savedMsg && (
          <div className="mx-5 mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">check_circle</span>
            <span>{savedMsg}</span>
          </div>
        )}

        {/* Day Rows */}
        <div className="p-4 sm:p-5 flex flex-col gap-2.5">
          {loading ? (
            [1, 2, 3, 4, 5, 6, 7].map((k) => (
              <div key={k} className="h-16 rounded-xl bg-surface-subtle animate-pulse" />
            ))
          ) : (
            hours.map((h, i) => {
              const isToday = h.day_of_week === todayIdx;
              const startMins = timeToMinutes(h.open_time);
              const endMins = timeToMinutes(h.close_time);
              const isOvernight = !h.is_closed && endMins < startMins;
              const durationMins = h.is_closed ? 0 : getDurationMinutes(h.open_time, h.close_time);
              const startPct = (startMins / (24 * 60)) * 100;
              const endPct = (endMins / (24 * 60)) * 100;

              return (
                <div
                  key={h.day_of_week}
                  className={`rounded-2xl border p-3.5 sm:p-4 transition-all ${
                    isToday
                      ? 'bg-[#FFF8F5] border-brand-orange/35 ring-1 ring-brand-orange/10'
                      : h.is_closed
                        ? 'bg-surface-subtle/60 border-brand-light/70'
                        : 'bg-brand-white border-brand-light hover:border-brand-orange/25'
                  }`}
                >
                  <div className="flex flex-col lg:grid lg:grid-cols-[224px_minmax(0,1fr)_172px] xl:grid-cols-[224px_minmax(0,1fr)_180px_172px] lg:items-center gap-3">
                    {/* Day Name + Open/Closed Switch */}
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-xl font-label text-[11px] font-semibold inline-flex items-center justify-center shrink-0 ${
                            isToday
                              ? 'bg-brand-orange text-white shadow-xs'
                              : h.is_closed
                                ? 'bg-surface-muted text-muted-text'
                                : 'bg-surface-subtle text-[#4A473F] border border-brand-light'
                          }`}
                        >
                          {SHORT_DAYS[h.day_of_week]}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`font-headline text-[14px] font-semibold tracking-[-0.01em] ${h.is_closed ? 'text-muted-text' : 'text-[#2C2A25]'}`}>
                              {DAYS[h.day_of_week]}
                            </span>
                            {isToday && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-tint text-brand-orange font-label text-[9px] font-semibold uppercase tracking-wide">
                                Today
                              </span>
                            )}
                          </div>
                          <div className="font-body text-[11px] text-[#787468]">
                            {h.is_closed ? 'Closed all day' : formatDuration(durationMins)}
                            {isOvernight && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-purple-tint text-brand-purple font-label text-[9px] font-semibold">
                                Overnight
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={!h.is_closed}
                        aria-label={`${DAYS[h.day_of_week]} open toggle`}
                        onClick={() => {
                          setSavedMsg('');
                          setHours((p) => p.map((x, idx) => (idx === i ? { ...x, is_closed: !x.is_closed } : x)));
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                          !h.is_closed ? 'bg-emerald-500' : 'bg-brand-light'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            !h.is_closed ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* Time Inputs */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex-1 min-w-0">
                        <label className="sr-only" htmlFor={`open-time-${h.day_of_week}`}>
                          {DAYS[h.day_of_week]} opening time
                        </label>
                        <input
                          id={`open-time-${h.day_of_week}`}
                          type="time"
                          value={h.open_time}
                          disabled={h.is_closed}
                          onChange={(e) => {
                            setSavedMsg('');
                            setHours((p) => p.map((x, idx) => (idx === i ? { ...x, open_time: e.target.value } : x)));
                          }}
                          className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3 py-2 text-[13px] font-label font-medium text-[#34322C] tabular-nums focus:bg-white focus:border-brand-orange focus:ring-0 disabled:opacity-45"
                        />
                      </div>
                      <span className="font-body text-xs text-[#8A867A] shrink-0">to</span>
                      <div className="flex-1 min-w-0">
                        <label className="sr-only" htmlFor={`close-time-${h.day_of_week}`}>
                          {DAYS[h.day_of_week]} closing time
                        </label>
                        <input
                          id={`close-time-${h.day_of_week}`}
                          type="time"
                          value={h.close_time}
                          disabled={h.is_closed}
                          onChange={(e) => {
                            setSavedMsg('');
                            setHours((p) => p.map((x, idx) => (idx === i ? { ...x, close_time: e.target.value } : x)));
                          }}
                          className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3 py-2 text-[13px] font-label font-medium text-[#34322C] tabular-nums focus:bg-white focus:border-brand-orange focus:ring-0 disabled:opacity-45"
                        />
                      </div>
                    </div>

                    {/* Mini 24h Timeline Bar */}
                    <div
                      className="hidden xl:flex flex-col gap-1.5 min-w-0"
                      title={
                        h.is_closed
                          ? 'Closed all day'
                          : `${formatTime12h(h.open_time)} – ${formatTime12h(h.close_time)} (${formatDuration(durationMins)})`
                      }
                    >
                      <div className="relative h-2.5 rounded-full bg-surface-muted overflow-hidden">
                        {/* Subtle quarter-day guide lines (6a / 12p / 6p) */}
                        <span className="pointer-events-none absolute top-0 bottom-0 left-[25%] w-px bg-black/10 z-10" />
                        <span className="pointer-events-none absolute top-0 bottom-0 left-[50%] w-px bg-black/15 z-10" />
                        <span className="pointer-events-none absolute top-0 bottom-0 left-[75%] w-px bg-black/10 z-10" />

                        {!h.is_closed && !isOvernight && (
                          <div
                            className={`absolute top-0 bottom-0 rounded-full transition-all ${isToday ? 'bg-brand-orange' : 'bg-emerald-500'}`}
                            style={{ left: `${startPct}%`, width: `${Math.max(2, endPct - startPct)}%` }}
                          />
                        )}
                        {!h.is_closed && isOvernight && (
                          <>
                            <div
                              className={`absolute top-0 bottom-0 rounded-r-full transition-all ${isToday ? 'bg-brand-orange' : 'bg-brand-purple'}`}
                              style={{ left: `${startPct}%`, right: 0 }}
                            />
                            <div
                              className={`absolute top-0 bottom-0 rounded-l-full transition-all ${isToday ? 'bg-brand-orange' : 'bg-brand-purple'}`}
                              style={{ left: 0, width: `${Math.max(2, endPct)}%` }}
                            />
                          </>
                        )}
                      </div>
                      <div className="relative h-3 font-body text-[9px] text-[#9A968A] leading-none">
                        <span className="absolute left-0">12a</span>
                        <span className="absolute left-[25%] -translate-x-1/2">6a</span>
                        <span className="absolute left-[50%] -translate-x-1/2 font-medium text-[#787468]">12p</span>
                        <span className="absolute left-[75%] -translate-x-1/2">6p</span>
                        <span className="absolute right-0">12a</span>
                      </div>
                    </div>

                    {/* Quick Copy Actions */}
                    <div className="flex items-center justify-end gap-1.5 shrink-0">
                      {h.day_of_week === 1 && (
                        <button
                          type="button"
                          onClick={() => copyRowToWeekdays(h)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-surface-muted border border-brand-light font-label text-[11px] font-medium text-[#4A473F] transition-colors whitespace-nowrap"
                          title="Copy Monday's hours to Mon–Fri"
                        >
                          <span className="material-symbols-outlined text-[14px]">date_range</span>
                          Mon–Fri
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => copyRowToAll(h)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-orange-tint border border-brand-light hover:border-brand-orange/35 font-label text-[11px] font-medium text-[#6E6B5E] hover:text-brand-orange transition-colors whitespace-nowrap"
                        title={`Copy ${DAYS[h.day_of_week]}'s hours to all 7 days`}
                      >
                        <span className="material-symbols-outlined text-[14px]">content_copy</span>
                        Copy all
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Save Footer */}
        <div className="px-5 py-4 border-t border-brand-light bg-surface-subtle/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="font-body text-xs text-muted-text">
            {isDirty ? (
              <span className="text-amber-700 font-medium">You have unsaved schedule changes.</span>
            ) : (
              <span>All operating hours are synced with your live storefront.</span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            {isDirty && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setHours(initialHours);
                  setErrorMsg('');
                  setSavedMsg('');
                }}
                className="px-4 py-2.5 rounded-full bg-brand-white border border-brand-light hover:border-brand-dark font-label text-xs font-semibold text-brand-dark transition-colors"
              >
                Discard
              </button>
            )}
            <button
              type="submit"
              disabled={saving || loading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover disabled:opacity-60 text-white font-label text-xs font-bold shadow-sm transition-colors"
            >
              <span className={`material-symbols-outlined text-[16px] ${saving ? 'animate-spin' : ''}`}>
                {saving ? 'progress_activity' : 'save'}
              </span>
              {saving ? 'Saving Hours…' : 'Save Operating Hours'}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};

interface PartnerCommissionPayload {
  enabled: boolean;
  restaurant_name?: string;
  tiers?: Array<{ tier: string; label: string; range: string; rate_percent: number }>;
  recipes?: Array<{ id: string; recipe_name: string; price_minor: number; live_orders: number; tier: string; rate_percent: number }>;
  transactions?: Array<{
    id: string;
    order_number: string;
    payment_method: string;
    payment_status: string;
    rider_payment_confirmed: boolean;
    order_status: string;
    gross_sales_minor: number;
    commission_minor: number;
    restaurant_share_minor: number;
    created_at: string;
    items: Array<{
      recipe_name: string;
      quantity: number;
      line_total_minor: number;
      live_orders: number;
      tier: string;
      rate_percent: number;
      commission_minor: number;
      restaurant_share_minor: number;
    }>;
  }>;
  summary?: {
    overall: { orders: number; gross_sales_minor: number; commission_to_decuise_minor: number; net_to_restaurant_minor: number };
    online: { orders: number; confirmed_by_rider: number; gross_sales_minor: number; commission_to_decuise_minor: number; net_to_restaurant_minor: number };
    cod: { orders: number; confirmed_by_rider: number; gross_sales_minor: number; commission_to_decuise_minor: number; net_to_restaurant_minor: number };
  };
}

type CommissionFilter = 'ALL' | 'PENDING' | 'TODAY' | 'WEEK' | 'MONTH' | 'CUSTOM';

export const PartnerCommissionPage: React.FC = () => {
  const [data, setData] = useState<PartnerCommissionPayload | null>(null);
  const [filter, setFilter] = useState<CommissionFilter>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const load = () =>
    apiClient.get<PartnerCommissionPayload>('/api/v1/partner/commission-summary').then((r) => setData(r.data ?? null));

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 10000);
    return () => clearInterval(t);
  }, []);

  if (!data) return <div className="p-8 text-muted-text">Loading live commission &amp; payouts...</div>;
  if (!data.enabled || !data.summary) {
    return (
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg max-w-2xl">
        <h2 className="font-headline text-headline-sm text-brand-dark">Recipe-Tier Commission Not Enabled</h2>
        <p className="font-body text-body-md text-muted-text mt-2">
          This live commission &amp; per-order payout breakdown is available only when your restaurant is selected by the decuIse Admin.
        </p>
      </div>
    );
  }

  const allTransactions = data.transactions ?? [];
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfWeek = startOfToday - now.getDay() * 86400000;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const filteredTransactions = allTransactions.filter((tx) => {
    const txTime = new Date(tx.created_at).getTime();
    if (filter === 'PENDING') {
      return !tx.rider_payment_confirmed || tx.payment_status !== 'PAID';
    }
    if (filter === 'TODAY') {
      return txTime >= startOfToday;
    }
    if (filter === 'WEEK') {
      return txTime >= startOfWeek;
    }
    if (filter === 'MONTH') {
      return txTime >= startOfMonth;
    }
    if (filter === 'CUSTOM') {
      if (startDate) {
        const s = new Date(`${startDate}T00:00:00`).getTime();
        if (txTime < s) return false;
      }
      if (endDate) {
        const e = new Date(`${endDate}T23:59:59.999`).getTime();
        if (txTime > e) return false;
      }
      return true;
    }
    return true;
  });

  const isFiltered = filter !== 'ALL';
  const sumBucket = (list: typeof filteredTransactions) => ({
    orders: list.length,
    confirmed_by_rider: list.filter((t) => t.rider_payment_confirmed).length,
    gross_sales_minor: list.reduce((s, t) => s + Number(t.gross_sales_minor || 0), 0),
    commission_to_decuise_minor: list.reduce((s, t) => s + Number(t.commission_minor || 0), 0),
    net_to_restaurant_minor: list.reduce((s, t) => s + Number(t.restaurant_share_minor || 0), 0),
  });

  const overall = isFiltered ? sumBucket(filteredTransactions) : data.summary.overall;
  const online = isFiltered
    ? sumBucket(filteredTransactions.filter((t) => t.payment_method !== 'CASH_ON_DELIVERY'))
    : data.summary.online;
  const cod = isFiltered
    ? sumBucket(filteredTransactions.filter((t) => t.payment_method === 'CASH_ON_DELIVERY'))
    : data.summary.cod;

  const filterButtons: Array<{ key: CommissionFilter; label: string; icon: string }> = [
    { key: 'ALL', label: 'All', icon: 'apps' },
    { key: 'PENDING', label: 'Pending', icon: 'pending_actions' },
    { key: 'TODAY', label: 'Today', icon: 'today' },
    { key: 'WEEK', label: 'This Week', icon: 'date_range' },
    { key: 'MONTH', label: 'This Month', icon: 'calendar_month' },
    { key: 'CUSTOM', label: 'Select Dates', icon: 'edit_calendar' },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Filter Bar */}
      <div className="bg-brand-white border border-brand-light rounded-2xl p-3.5 shadow-sm flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {filterButtons.map((btn) => {
              const active = filter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setFilter(btn.key)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-label text-label-sm transition-colors ${
                    active
                      ? 'bg-brand-orange text-on-brand-orange font-semibold shadow-sm'
                      : 'bg-surface-subtle text-brand-dark hover:bg-orange-tint hover:text-brand-orange'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {btn.icon}
                  </span>
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>

          <span className="font-label text-label-sm text-muted-text px-2">
            Showing <strong className="text-brand-dark">{filteredTransactions.length}</strong> of {allTransactions.length} orders
          </span>
        </div>

        {filter === 'CUSTOM' && (
          <div className="flex flex-wrap items-center gap-3 pt-2.5 border-t border-brand-light/70">
            <label className="inline-flex items-center gap-2 font-label text-label-sm text-muted-text">
              <span>From</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-xl bg-surface-subtle border border-brand-light px-3 py-1.5 text-body-sm text-brand-dark focus:border-brand-orange focus:ring-0"
              />
            </label>
            <label className="inline-flex items-center gap-2 font-label text-label-sm text-muted-text">
              <span>To</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-xl bg-surface-subtle border border-brand-light px-3 py-1.5 text-body-sm text-brand-dark focus:border-brand-orange focus:ring-0"
              />
            </label>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="px-3 py-1.5 rounded-full bg-surface-subtle text-muted-text hover:text-brand-dark font-label text-label-sm"
              >
                Clear Dates
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <span className="font-label text-label-sm uppercase text-muted-text">Overall ({overall.orders} Orders)</span>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">You Receive (Net)</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(overall.net_to_restaurant_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">Commission to decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(overall.commission_to_decuise_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between pt-2 border-t border-brand-light text-body-sm">
            <span className="text-muted-text">Gross Order Sales</span>
            <span className="font-semibold text-brand-dark">{formatMoney(overall.gross_sales_minor)}</span>
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase text-muted-text">Online Payments ({online.orders})</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">
              Rider Confirmed: {online.confirmed_by_rider}/{online.orders}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">You Receive</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(online.net_to_restaurant_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">To decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(online.commission_to_decuise_minor)}</span>
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm uppercase text-muted-text">Cash on Delivery ({cod.orders})</span>
            <span className="px-2 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">
              Rider Confirmed: {cod.confirmed_by_rider}/{cod.orders}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">You Receive</span>
            <span className="font-headline text-headline-md text-success">{formatMoney(cod.net_to_restaurant_minor)}</span>
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-body-sm text-muted-text">To decuIse</span>
            <span className="font-headline text-headline-md text-brand-orange">{formatMoney(cod.commission_to_decuise_minor)}</span>
          </div>
        </div>
      </div>

      {/* Live Per-Recipe Rates */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-headline text-headline-sm text-brand-dark">Live Recipe Commission Rates (Calculated Per Recipe)</h2>
          <button type="button" onClick={() => void load()} className="px-4 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-label-sm">
            Refresh
          </button>
        </div>
        <table className="w-full text-left font-body text-body-md">
          <thead className="bg-surface-subtle border-b border-brand-light font-label text-label-sm text-muted-text uppercase">
            <tr><th className="p-3">Recipe</th><th className="p-3">Menu Price</th><th className="p-3">Live Orders</th><th className="p-3">Tier</th><th className="p-3">Commission Rate</th></tr>
          </thead>
          <tbody>
            {(data.recipes ?? []).map((r) => (
              <tr key={r.id} className="border-b border-brand-light">
                <td className="p-3 font-semibold">{r.recipe_name}</td>
                <td className="p-3 tabular-nums">{formatMoney(r.price_minor)}</td>
                <td className="p-3 tabular-nums font-bold">{r.live_orders}</td>
                <td className="p-3"><span className="px-2.5 py-0.5 rounded-full bg-purple-tint text-on-purple-tint font-label text-label-sm">{r.tier}</span></td>
                <td className="p-3 tabular-nums font-bold">{r.rate_percent}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Detailed Transaction-by-Transaction Breakdown */}
      <div className="bg-surface border border-brand-light rounded-xl p-gutter-lg overflow-x-auto">
        <h2 className="font-headline text-headline-sm text-brand-dark mb-4">Detailed Order Transactions</h2>
        <div className="flex flex-col gap-4">
          {filteredTransactions.length === 0 ? (
            <div className="p-8 text-center font-body text-body-sm text-muted-text bg-surface-subtle rounded-xl border border-brand-light">
              No transactions matched the selected filter.
            </div>
          ) : (
            filteredTransactions.map((tx) => (
            <div key={tx.id} className="border border-brand-light rounded-lg p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-brand-light">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-mono-sm font-bold text-brand-dark">{tx.order_number}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">
                    {tx.payment_method === 'CASH_ON_DELIVERY' ? 'COD' : 'ONLINE'}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${tx.rider_payment_confirmed ? 'bg-success/15 text-success' : 'bg-surface-subtle text-muted-text'}`}>
                    {tx.rider_payment_confirmed ? 'Rider Confirmed' : 'Pending Rider Confirm'}
                  </span>
                </div>
                <div className="flex items-center gap-4 tabular-nums text-body-sm">
                  <span>Gross: <strong>{formatMoney(tx.gross_sales_minor)}</strong></span>
                  <span className="text-brand-orange">To decuIse: <strong>{formatMoney(tx.commission_minor)}</strong></span>
                  <span className="text-success">You Get: <strong>{formatMoney(tx.restaurant_share_minor)}</strong></span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                {tx.items.map((it, idx) => (
                  <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-body-sm bg-surface-subtle/60 px-3 py-1.5 rounded-DEFAULT">
                    <span>
                      <strong>{it.recipe_name}</strong> × {it.quantity}{' '}
                      <span className="text-muted-text">({it.live_orders} live orders · {it.tier} {it.rate_percent}%)</span>
                    </span>
                    <span className="tabular-nums flex items-center gap-3">
                      <span>Item: {formatMoney(it.line_total_minor)}</span>
                      <span className="text-brand-orange">decuIse: {formatMoney(it.commission_minor)}</span>
                      <span className="text-success font-semibold">You: {formatMoney(it.restaurant_share_minor)}</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))
          )}
        </div>
      </div>
    </div>
  );
};
