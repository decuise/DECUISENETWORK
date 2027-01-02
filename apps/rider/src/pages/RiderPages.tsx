import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Order, Rider, RiderEarning, RiderPayout } from '@decuise/shared-types';
import { formatMoney } from '@decuise/validation';
import { apiClient } from '../lib/env';
import { useAuth } from '../context/AuthContext';
import { RiderShell } from '../components/RiderShell';
import { OtpPinBoxes } from '../components/OtpPinBoxes';
import { RiderRouteMap } from '../components/RiderRouteMap';
import { AvailableOrder, AvailableOrderCard } from '../components/AvailableOrderCard';
import { useOrderAlertSound } from '../lib/useOrderAlertSound';
import { RiderKycDocType, compressDocImage, uploadRiderKycDocument } from '../lib/supabaseKyc';

interface RiderDashboardData {
  rider: Rider & { payout_account_summary?: string | null };
  available_orders: AvailableOrder[];
  active_orders: Order[];
  earnings: RiderEarning[];
  payouts: RiderPayout[];
}

export const RiderLoginPage: React.FC = () => {
  const { login, registerSelf } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginStep, setLoginStep] = useState<'email' | 'password'>('email');
  const [showCreatePopup, setShowCreatePopup] = useState(false);
  const [existsPopup, setExistsPopup] = useState<{ email?: string; message: string } | null>(null);

  // Shared / Login state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Multi-step Signup state (1: Identity, 2: Email OTP, 3: Set Password, 4: Mobile & Vehicle, 5: KYC Docs, 6: Done)
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [vehicleType, setVehicleType] = useState('SCOOTER');
  const [makeModel, setMakeModel] = useState('');
  const [plateNumber, setPlateNumber] = useState('');

  // KYC document numbers & selected files
  const [rcNumber, setRcNumber] = useState('');
  const [dlNumber, setDlNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [docFiles, setDocFiles] = useState<Partial<Record<RiderKycDocType, Blob>>>({});
  const [docPreviews, setDocPreviews] = useState<Partial<Record<RiderKycDocType, string>>>({});
  const [uploadStatus, setUploadStatus] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const handleCheckEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes('@') || !normalized.includes('.')) {
      return setError('Please enter a valid email address.');
    }
    setLoading(true);
    try {
      const res = await apiClient.post<{
        exists: boolean;
        email: string;
        role_match?: boolean;
        existing_portal?: string;
      }>('/api/v1/auth/check-email', {
        email: normalized,
        expected_role: 'RIDER',
      });
      setEmail(normalized);
      if (!res.data?.exists) {
        setShowCreatePopup(true);
      } else if (res.data.role_match === false) {
        const portal = res.data.existing_portal;
        setExistsPopup({
          email: normalized,
          message: portal
            ? `This email is already registered as a ${portal} account. Each email can only be used on one DECuise portal. Please use a different email for Rider.`
            : 'This email is already registered on another DECuise portal. Please use a different email for Rider.',
        });
      } else {
        setPassword('');
        setLoginStep('password');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim()) return setError('Email address is required.');
    if (!password.trim()) return setError('Password is required.');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed.';
      if (msg.toLowerCase().includes('already registered') || msg.toLowerCase().includes('one decuise portal')) {
        setExistsPopup({ email: email.trim().toLowerCase(), message: msg });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const sendOtp = async () => {
    setError('');
    setNotice('');
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedName.length < 2) return setError('Enter your full name as printed on your Government ID.');
    if (!trimmedEmail || !trimmedEmail.includes('@')) return setError('Please enter a valid email address.');
    setLoading(true);
    try {
      // Strict one-email-per-portal check BEFORE sending OTP
      const check = await apiClient.post<{
        exists: boolean;
        role_match?: boolean;
        existing_portal?: string;
      }>('/api/v1/auth/check-email', {
        email: trimmedEmail,
        expected_role: 'RIDER',
      });
      if (check.data?.exists) {
        const portal = check.data.existing_portal;
        setExistsPopup({
          email: trimmedEmail,
          message:
            portal && check.data.role_match === false
              ? `This email is already registered as a ${portal} account. Each email can only be used on one DECuise portal. Please use a different email for Rider.`
              : 'An account with this email is already created. Please sign in or use a different email address.',
        });
        return;
      }
      await apiClient.post('/api/v1/auth/send-email-otp', { email: trimmedEmail });
      setResendCooldown(30);
      setNotice(`6-digit verification code sent to ${trimmedEmail}`);
      setStep(2);
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const code = otpDigits.join('');
    if (code.length !== 6) return setError('Enter all 6 digits of the verification code.');
    setLoading(true);
    try {
      await apiClient.post('/api/v1/auth/verify-email-otp', {
        email: email.trim().toLowerCase(),
        code,
      });
      setNotice('Email verified successfully!');
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setOtpDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  const continueFromPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.trim().length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setStep(4);
  };

  const continueFromMobile = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) return setError('Please enter a valid 10-digit mobile number.');
    setStep(5);
  };

  const handleFileSelect = (docType: RiderKycDocType, file: File | undefined) => {
    if (!file) return;
    if (file.type && !file.type.startsWith('image/')) {
      setError('Please upload a JPG, PNG, or WEBP image file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Image size must be under 10 MB.');
      return;
    }
    setError('');
    // Show immediate preview and compress into an in-memory Blob right away
    // so Android WebView doesn't lose read access to the content:// URI before submit.
    const immediatePreview = URL.createObjectURL(file);
    setDocPreviews((prev) => ({ ...prev, [docType]: immediatePreview }));
    void compressDocImage(file)
      .then((blob) => {
        setDocFiles((prev) => ({ ...prev, [docType]: blob }));
        setDocPreviews((prev) => ({ ...prev, [docType]: URL.createObjectURL(blob) }));
      })
      .catch((err) => {
        setDocPreviews((prev) => {
          const next = { ...prev };
          delete next[docType];
          return next;
        });
        setError(err instanceof Error ? err.message : 'Unable to read image file. Please try another photo.');
      });
  };

  const submitKycApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!dlNumber.trim() || !docFiles.dl) return setError('Driving License number and image are required.');
    if (!rcNumber.trim() || !docFiles.rc) return setError('Vehicle RC number and image are required.');
    if (!panNumber.trim() || !docFiles.pan) return setError('PAN Card number and image are required.');
    const aadhaarDigits = aadhaarNumber.replace(/\D/g, '');
    if (aadhaarDigits.length < 12 || !docFiles.aadhaar) {
      return setError('12-digit Aadhaar number and image are required.');
    }

    setLoading(true);
    try {
      setUploadStatus('Uploading Driving License...');
      const dlRes = await uploadRiderKycDocument(docFiles.dl, 'dl', phone, dlNumber);

      setUploadStatus('Uploading Vehicle RC...');
      const rcRes = await uploadRiderKycDocument(docFiles.rc, 'rc', phone, rcNumber);

      setUploadStatus('Uploading PAN Card...');
      const panRes = await uploadRiderKycDocument(docFiles.pan, 'pan', phone, panNumber);

      setUploadStatus('Uploading Aadhaar Card...');
      const aadhaarRes = await uploadRiderKycDocument(docFiles.aadhaar, 'aadhaar', phone, aadhaarDigits);

      setUploadStatus('Saving application...');
      const msg = await registerSelf({
        fullName,
        email,
        phone,
        riderCode: password,
        vehicleType,
        makeModel,
        plateNumber,
        rcNumber,
        rcImageUrl: rcRes.publicUrl,
        dlNumber,
        dlImageUrl: dlRes.publicUrl,
        panNumber,
        panImageUrl: panRes.publicUrl,
        aadhaarNumber: aadhaarDigits,
        aadhaarImageUrl: aadhaarRes.publicUrl,
      });

      setUploadStatus('');
      setNotice(msg);
      setStep(6);
    } catch (err) {
      setUploadStatus('');
      const msg = err instanceof Error ? err.message : 'Unable to submit application.';
      const lower = msg.toLowerCase();
      if (
        lower.includes('already registered') ||
        lower.includes('already in use') ||
        lower.includes('email-already-in-use') ||
        lower.includes('one portal')
      ) {
        setExistsPopup({ email: email.trim().toLowerCase(), message: msg });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const vehicleOptions = [
    { key: 'SCOOTER', label: 'Scooter', icon: 'electric_scooter' },
    { key: 'MOTORCYCLE', label: 'Motorcycle', icon: 'two_wheeler' },
    { key: 'BICYCLE', label: 'Bicycle', icon: 'pedal_bike' },
    { key: 'CAR', label: 'Car', icon: 'directions_car' },
  ];

  const docConfigs: Array<{
    key: RiderKycDocType;
    title: string;
    label: string;
    placeholder: string;
    value: string;
    onChange: (v: string) => void;
    icon: string;
    uppercase?: boolean;
  }> = [
    {
      key: 'dl',
      title: 'Driving License (DL)',
      label: 'DL Number *',
      placeholder: 'e.g. AP39 20210012345',
      value: dlNumber,
      onChange: (v) => setDlNumber(v.toUpperCase()),
      icon: 'badge',
      uppercase: true,
    },
    {
      key: 'rc',
      title: 'Vehicle RC',
      label: 'RC Number *',
      placeholder: 'e.g. AP39AB1234',
      value: rcNumber,
      onChange: (v) => setRcNumber(v.toUpperCase()),
      icon: 'description',
      uppercase: true,
    },
    {
      key: 'pan',
      title: 'PAN Card',
      label: 'PAN Number *',
      placeholder: 'e.g. ABCDE1234F',
      value: panNumber,
      onChange: (v) => setPanNumber(v.toUpperCase()),
      icon: 'credit_card',
      uppercase: true,
    },
    {
      key: 'aadhaar',
      title: 'Aadhaar Card',
      label: 'Aadhaar Number (12 digits) *',
      placeholder: 'e.g. 1234 5678 9012',
      value: aadhaarNumber,
      onChange: (v) => setAadhaarNumber(v),
      icon: 'fingerprint',
    },
  ];

  const resetSignup = () => {
    setStep(1);
    setOtpDigits(['', '', '', '', '', '']);
    setError('');
    setNotice('');
    setUploadStatus('');
  };

  return (
    <div className="bg-gradient-to-br from-orange-tint/60 via-surface-subtle to-surface min-h-screen flex items-center justify-center p-4 sm:p-6 font-body">
      <main
        className={`w-full ${
          mode === 'register' && step === 5 ? 'max-w-xl' : 'max-w-md'
        } bg-surface border border-brand-light rounded-3xl shadow-2xl overflow-hidden flex flex-col transition-all`}
      >
        {/* Form Panel */}
        <div className="flex flex-col">
          {/* Compact Mobile Header Strip */}
          <div className="lg:hidden bg-gradient-to-r from-[#F05A28] to-[#7B3F8C] px-6 py-5 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-white p-1 shadow-md shrink-0 flex items-center justify-center">
                <img
                  src="/decuise-logo.png"
                  alt="decuIse"
                  className="w-full h-full rounded-full object-cover"
                />
              </div>
              <div>
                <div className="font-headline text-lg font-bold leading-tight">decuIse Rider</div>
                <div className="text-[11px] text-white/85">Delivery Partner Portal</div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/20 text-[10px] font-label font-bold uppercase tracking-wide">
              {mode === 'login' ? 'Sign In' : 'Join Us'}
            </span>
          </div>

          <div className="p-6 sm:p-8 flex flex-col gap-5 flex-1 justify-start">
            {/* Desktop Logo & Title */}
            <div className="hidden lg:flex items-center justify-between gap-3 mb-1">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-surface-subtle border border-brand-light p-1 shadow-sm shrink-0 flex items-center justify-center">
                  <img
                    src="/decuise-logo.png"
                    alt="decuIse"
                    className="w-full h-full rounded-full object-cover"
                  />
                </div>
                <div>
                  <div className="font-headline text-xl font-bold text-brand-dark leading-tight">decuIse Rider</div>
                  <div className="text-[11px] text-muted-text font-label uppercase tracking-wider">Delivery Partner</div>
                </div>
              </div>
              {mode === 'register' && step < 6 && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLoginStep('email');
                    setError('');
                    setNotice('');
                  }}
                  className="font-label text-xs font-semibold text-muted-text hover:text-brand-orange"
                >
                  ← Sign In
                </button>
              )}
            </div>

            {/* ================= EMAIL-FIRST SIGN IN MODE ================= */}
            {mode === 'login' && loginStep === 'email' && (
              <form key="rider-email-step" onSubmit={handleCheckEmail} className="rider-auth-fade flex flex-col gap-4">
                <div>
                  <h1 className="font-headline text-2xl font-bold text-brand-dark">Rider Sign In</h1>
                  <p className="text-xs text-muted-text mt-1">
                    Enter your email address to continue.
                  </p>
                </div>

                <div>
                  <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3.5 top-1/2 -translate-y-1/2">mail</span>
                    <input
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light pl-10 pr-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:bg-white focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15 transition"
                    />
                  </div>
                </div>

                {error && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
                >
                  {loading ? 'Checking email...' : 'Continue'}
                </button>
              </form>
            )}

            {mode === 'login' && loginStep === 'password' && (
              <form key="rider-password-step" onSubmit={handleLogin} className="rider-auth-fade flex flex-col gap-4">
                <div>
                  <h1 className="font-headline text-2xl font-bold text-brand-dark">Enter Password</h1>
                  <p className="text-xs text-muted-text mt-1">
                    Sign in to access your delivery dashboard.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-subtle border border-brand-light">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-[18px] text-emerald-600">check_circle</span>
                    <span className="text-xs font-semibold text-brand-dark truncate">{email}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginStep('email');
                      setPassword('');
                      setError('');
                    }}
                    className="font-label text-xs font-semibold text-brand-orange hover:underline shrink-0"
                  >
                    Change
                  </button>
                </div>

                <div>
                  <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">Password</label>
                  <div className="relative">
                    <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3.5 top-1/2 -translate-y-1/2">lock</span>
                    <input
                      type={showCode ? 'text' : 'password'}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={4}
                      required
                      autoFocus
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light pl-10 pr-10 py-2.5 text-sm text-brand-dark focus:outline-none focus:bg-white focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCode((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                      aria-label={showCode ? 'Hide password' : 'Show password'}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {showCode ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                    {error}
                  </div>
                )}
                {notice && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-label">
                    {notice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {/* Account Not Found -> Create Rider Account Popup */}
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
                      <span className="material-symbols-outlined text-[22px]">two_wheeler</span>
                    </span>
                    <div>
                      <h2 className="font-headline text-base font-bold text-brand-dark">Account Not Found</h2>
                      <p className="text-xs text-muted-text mt-1 leading-relaxed">
                        No rider account exists for <strong className="text-brand-dark break-all">{email}</strong>.
                        Do you want to create a new Rider account?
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
                        resetSignup();
                        setMode('register');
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
                      <h2 className="font-headline text-base font-bold text-brand-dark">
                        Account Already Created
                      </h2>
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

            {/* ================= 4-STEP RIDER SIGNUP MODE ================= */}
            {mode === 'register' && (
              <div key={`rider-signup-step-${step}`} className="rider-auth-fade flex flex-col gap-4">
                {/* Stepper only shown starting on the Verify page (steps 2–5), NOT on Step 1 Signup */}
                {step >= 2 && step <= 5 && (
                  <div className="grid grid-cols-4 gap-1.5 pb-1">
                    {[
                      { n: 2, label: 'Verify' },
                      { n: 3, label: 'Password' },
                      { n: 4, label: 'Mobile' },
                      { n: 5, label: 'Docs' },
                    ].map((s) => (
                      <div key={s.n} className="flex flex-col gap-1">
                        <div
                          className={`h-1.5 rounded-full transition-colors ${
                            step >= s.n ? 'bg-brand-orange' : 'bg-brand-light'
                          }`}
                        />
                        <span
                          className={`font-label text-[10px] font-bold text-center ${
                            step === s.n
                              ? 'text-brand-orange'
                              : step > s.n
                                ? 'text-brand-dark'
                                : 'text-muted-text'
                          }`}
                        >
                          {s.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* STEP 1: Name (as per Gov ID) + Email */}
                {step === 1 && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendOtp();
                    }}
                    className="flex flex-col gap-4"
                  >
                    <div>
                      <h1 className="font-headline text-2xl font-bold text-brand-dark">Become a Delivery Partner</h1>
                      <p className="text-xs text-muted-text mt-1">
                        Enter your full name as printed on your Government ID and verify your email address.
                      </p>
                    </div>

                  <div>
                    <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
                      Full Name (as per Government ID) *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Ravi Kumar Reddy"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                    />
                  </div>

                  <div>
                    <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                    />
                    <span className="text-[11px] text-muted-text mt-1 block">
                      We&apos;ll send a 6-digit verification code to this email.
                    </span>
                  </div>

                  {error && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 disabled:opacity-60"
                  >
                    {loading ? 'Sending code...' : 'Send Email OTP →'}
                  </button>
                </form>
              )}

              {/* STEP 2: Verify 6-Digit Email OTP */}
              {step === 2 && (
                <form onSubmit={verifyOtp} className="flex flex-col gap-4">
                  <div>
                    <h1 className="font-headline text-xl font-bold text-brand-dark">Verify Your Email</h1>
                    <p className="text-xs text-muted-text mt-0.5">
                      Enter the 6-digit code sent to <strong className="text-brand-dark">{email}</strong>
                    </p>
                  </div>

                  <div className="grid grid-cols-6 gap-2" onPaste={handleOtpPaste}>
                    {otpDigits.map((digit, i) => (
                      <input
                        key={i}
                        ref={(el) => {
                          otpRefs.current[i] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(i, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(i, e)}
                        className="w-full aspect-square text-center rounded-xl bg-surface-subtle border border-brand-light font-headline text-lg font-bold text-brand-dark focus:outline-none focus:border-brand-orange focus:bg-white"
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setError('');
                      }}
                      className="font-label font-semibold text-muted-text hover:text-brand-dark"
                    >
                      ← Change email
                    </button>
                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={() => void sendOtp()}
                      className="font-label font-bold text-brand-orange disabled:text-muted-text"
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                    </button>
                  </div>

                  {error && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                      {error}
                    </div>
                  )}
                  {notice && !error && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-label">
                      {notice}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 disabled:opacity-60"
                  >
                    {loading ? 'Verifying...' : 'Verify & Continue →'}
                  </button>
                </form>
              )}

              {/* STEP 3: Set Password */}
              {step === 3 && (
                <form onSubmit={continueFromPassword} className="flex flex-col gap-3.5">
                  <div>
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-label text-[10px] font-bold mb-1.5">
                      <span className="material-symbols-outlined text-[12px]">verified</span>
                      Email Verified
                    </div>
                    <h1 className="font-headline text-xl font-bold text-brand-dark">Set Your Password</h1>
                    <p className="text-xs text-muted-text mt-0.5">
                      You&apos;ll use <strong className="text-brand-dark">{email}</strong> and this password to sign in.
                    </p>
                  </div>

                  <div>
                    <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
                      Create Password *
                    </label>
                    <div className="relative">
                      <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3.5 top-1/2 -translate-y-1/2">lock</span>
                      <input
                        type={showCode ? 'text' : 'password'}
                        placeholder="Minimum 6 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        minLength={6}
                        required
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light pl-10 pr-10 py-2.5 text-sm text-brand-dark focus:outline-none focus:bg-white focus:border-brand-orange"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCode((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                        aria-label={showCode ? 'Hide password' : 'Show password'}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {showCode ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
                      Confirm Password *
                    </label>
                    <div className="relative">
                      <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3.5 top-1/2 -translate-y-1/2">lock_reset</span>
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        placeholder="Re-enter your password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        minLength={6}
                        required
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light pl-10 pr-10 py-2.5 text-sm text-brand-dark focus:outline-none focus:bg-white focus:border-brand-orange"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      >
                        <span className="material-symbols-outlined text-[18px]">
                          {showConfirmPassword ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                      {error}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="px-4 py-3 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-bold text-brand-dark"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105"
                    >
                      Continue to Mobile &amp; Vehicle →
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 4: Mobile Number & Vehicle (NO Rider Code field) */}
              {step === 4 && (
                <form onSubmit={continueFromMobile} className="flex flex-col gap-3.5">
                  <div>
                    <h1 className="font-headline text-xl font-bold text-brand-dark">Mobile &amp; Vehicle Details</h1>
                    <p className="text-xs text-muted-text mt-0.5">
                      Enter your mobile number and select the vehicle you use for deliveries.
                    </p>
                  </div>

                  <div>
                    <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
                      Mobile Number *
                    </label>
                    <div className="relative">
                      <span className="material-symbols-outlined text-[18px] text-muted-text absolute left-3.5 top-1/2 -translate-y-1/2">call</span>
                      <input
                        type="tel"
                        placeholder="10-digit mobile number"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light pl-10 pr-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:bg-white focus:border-brand-orange"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">
                      Vehicle Type *
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {vehicleOptions.map((v) => (
                        <button
                          key={v.key}
                          type="button"
                          onClick={() => setVehicleType(v.key)}
                          className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-xl border text-[11px] font-label font-semibold transition-all ${
                            vehicleType === v.key
                              ? 'bg-brand-orange/10 border-brand-orange text-brand-orange'
                              : 'bg-surface-subtle border-brand-light text-brand-dark'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[20px]">{v.icon}</span>
                          <span>{v.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
                        Make / Model
                      </label>
                      <input
                        placeholder="e.g. Honda Activa"
                        value={makeModel}
                        onChange={(e) => setMakeModel(e.target.value)}
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                    <div>
                      <label className="block font-label text-xs font-semibold text-brand-dark mb-1">
                        License Plate
                      </label>
                      <input
                        placeholder="e.g. AP39AB1234"
                        value={plateNumber}
                        onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                        className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono uppercase text-brand-dark focus:outline-none focus:border-brand-orange"
                      />
                    </div>
                  </div>

                  {error && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                      {error}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="px-4 py-3 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-bold text-brand-dark"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105"
                    >
                      Upload Documents →
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 5: Upload Official KYC Documents */}
              {step === 5 && (
                <form onSubmit={submitKycApplication} className="flex flex-col gap-4">
                  <div>
                    <h1 className="font-headline text-xl font-bold text-brand-dark">Upload Official Documents</h1>
                    <p className="text-xs text-muted-text mt-0.5">
                      Enter your document numbers and upload clear photos. Details are saved securely in D1; images are
                      stored in Supabase Storage.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {docConfigs.map((doc) => {
                      const preview = docPreviews[doc.key];
                      return (
                        <div
                          key={doc.key}
                          className="rounded-2xl bg-surface-subtle border border-brand-light p-3.5 flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="w-8 h-8 rounded-lg bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center">
                                <span className="material-symbols-outlined text-[18px]">{doc.icon}</span>
                              </span>
                              <span className="font-headline text-xs font-bold text-brand-dark">{doc.title}</span>
                            </div>
                            {preview && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-[10px] font-bold">
                                Ready
                              </span>
                            )}
                          </div>

                          <div>
                            <label className="block font-label text-[11px] font-semibold text-muted-text mb-1">
                              {doc.label}
                            </label>
                            <input
                              placeholder={doc.placeholder}
                              value={doc.value}
                              onChange={(e) => doc.onChange(e.target.value)}
                              required
                              className={`w-full rounded-xl bg-surface border border-brand-light px-3 py-2 text-xs font-mono text-brand-dark focus:outline-none focus:border-brand-orange ${
                                doc.uppercase ? 'uppercase' : ''
                              }`}
                            />
                          </div>

                          <label className="cursor-pointer rounded-xl border-2 border-dashed border-brand-light hover:border-brand-orange bg-surface p-2.5 flex flex-col items-center justify-center gap-1.5 text-center transition-colors">
                            {preview ? (
                              <img
                                src={preview}
                                alt={doc.title}
                                className="w-full h-24 object-cover rounded-lg"
                              />
                            ) : (
                              <>
                                <span className="material-symbols-outlined text-[22px] text-brand-orange">
                                  cloud_upload
                                </span>
                                <span className="font-label text-[11px] font-semibold text-brand-dark">
                                  Tap to upload image
                                </span>
                                <span className="text-[10px] text-muted-text">JPG / PNG (max 10 MB)</span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleFileSelect(doc.key, e.target.files?.[0])}
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>

                  {uploadStatus && (
                    <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-label font-semibold">
                      <span className="w-3 h-3 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
                      <span>{uploadStatus}</span>
                    </div>
                  )}

                  {error && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                      {error}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setStep(4)}
                      className="px-4 py-3 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-bold text-brand-dark"
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 disabled:opacity-60"
                    >
                      {loading ? 'Submitting...' : 'Submit Application & Documents'}
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 6: Application Submitted */}
              {step === 6 && (
                <div className="py-4 text-center flex flex-col items-center gap-3">
                  <span className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 inline-flex items-center justify-center">
                    <span className="material-symbols-outlined text-[34px]">check_circle</span>
                  </span>
                  <h2 className="font-headline text-xl font-bold text-brand-dark">Application Submitted!</h2>
                  <p className="text-xs text-muted-text max-w-xs leading-relaxed">
                    {notice ||
                      'Your profile and official KYC documents have been submitted for review. You can sign in once an Admin approves your account.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      resetSignup();
                      setMode('login');
                    }}
                    className="mt-2 px-6 py-2.5 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-md hover:brightness-105"
                  >
                    Go to Rider Sign In
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      </main>
    </div>
  );
};

export const RiderDashboardPage: React.FC = () => {
  const [data, setData] = useState<RiderDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentConfirmedMap, setPaymentConfirmedMap] = useState<Record<string, boolean>>({});
  const [riderCoords, setRiderCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'sharing' | 'denied' | 'error'>('idle');
  const [lastPingAt, setLastPingAt] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]); // stores assignment_id (or order.id fallback)
  const [pickupPinMap, setPickupPinMap] = useState<Record<string, string>>({});
  const [deliveryPinMap, setDeliveryPinMap] = useState<Record<string, string>>({});
  const lastSentRef = useRef<number>(0);

  // Grab rider's current GPS once on load so pickup distances show immediately on incoming requests
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setRiderCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
    );
  }, []);

  const load = async () => {
    try {
      const res = await apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard');
      if (res.data) {
        setData(res.data);
        setError('');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load rider dashboard.';
      setError((prev) => prev || msg);
    } finally {
      setLoading(false);
    }
  };

  const hasIncomingOrders = Boolean(
    data?.available_orders?.some((o) => !dismissedIds.includes(o.assignment_id || o.id))
  );
  const { blocked: soundBlocked, enableSound } = useOrderAlertSound(hasIncomingOrders);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, []);

  const activeOrderIdsKey = (data?.active_orders ?? [])
    .filter((o) => o.status === 'RIDER_ASSIGNED' || o.status === 'PICKED_UP' || o.status === 'OUT_FOR_DELIVERY')
    .map((o) => o.id)
    .join(',');

  const lastPingAccuracyRef = useRef<number>(Infinity);

  const isRiderOnline =
    data?.rider?.availability === 'ONLINE' || data?.rider?.availability === 'ON_DELIVERY';

  const sendLocationPing = async (lat: number, lng: number, force = false, accuracy?: number) => {
    const activeIds = activeOrderIdsKey ? activeOrderIdsKey.split(',') : [];
    if (activeIds.length === 0 && !isRiderOnline) return;

    // Ignore coarse IP-based desktop browser geolocation (e.g., > 2 km accuracy)
    // when we already have a reasonably accurate GPS fix so the rider pin never jumps cities.
    if (
      typeof accuracy === 'number' &&
      Number.isFinite(accuracy) &&
      accuracy > 2000 &&
      lastPingAccuracyRef.current <= 2000
    ) {
      return;
    }

    const now = Date.now();
    if (!force && now - lastSentRef.current < 5000) return;
    lastSentRef.current = now;
    if (typeof accuracy === 'number' && Number.isFinite(accuracy)) {
      lastPingAccuracyRef.current = accuracy;
    }
    setRiderCoords({ lat, lng });
    try {
      if (activeIds.length > 0) {
        await Promise.all(
          activeIds.map((orderId) =>
            apiClient.post('/api/v1/riders/location', {
              order_id: orderId,
              latitude: lat,
              longitude: lng,
            })
          )
        );
      } else {
        await apiClient.post('/api/v1/riders/location', {
          latitude: lat,
          longitude: lng,
        });
      }
      setGpsStatus('sharing');
      setLastPingAt(new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }));
    } catch {
      setGpsStatus('error');
    }
  };

  // Automatically watch and broadcast live GPS whenever the rider is online OR on an active delivery
  useEffect(() => {
    if (!activeOrderIdsKey && !isRiderOnline) {
      setGpsStatus('idle');
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    setGpsStatus('sharing');
    // Immediately grab an initial GPS fix so Partner Active Riders map & customer tracking show the rider right away
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void sendLocationPing(pos.coords.latitude, pos.coords.longitude, true, pos.coords.accuracy);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        void sendLocationPing(pos.coords.latitude, pos.coords.longitude, false, pos.coords.accuracy);
      },
      (err) => {
        setGpsStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    // Heartbeat ping every 8s in case the rider is stationary and watchPosition doesn't fire
    const heartbeat = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void sendLocationPing(pos.coords.latitude, pos.coords.longitude, false, pos.coords.accuracy);
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 8000, timeout: 10000 }
      );
    }, 8000);
    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(heartbeat);
    };
  }, [activeOrderIdsKey, isRiderOnline]);

  const pingNow = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => void sendLocationPing(pos.coords.latitude, pos.coords.longitude, true, pos.coords.accuracy),
      (err) => setGpsStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (loading) return <RiderShell><div className="p-8 text-center text-muted-text">Loading rider feed...</div></RiderShell>;
  if (!data) {
    return (
      <RiderShell>
        <div className="p-8 max-w-md mx-auto text-center flex flex-col items-center gap-3">
          <div className="font-headline text-base font-bold text-brand-dark">Unable to load rider dashboard.</div>
          {error && (
            <div className="w-full rounded-xl bg-red-50 border border-red-200 text-red-700 px-3.5 py-2 text-xs font-semibold break-words">
              {error}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="px-5 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-sm hover:opacity-95"
          >
            Retry
          </button>
        </div>
      </RiderShell>
    );
  }

  const toggleOnline = async () => {
    const next = data.rider.availability === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
    await apiClient.post('/api/v1/riders/availability', { availability: next });
    await load();
  };

  const acceptOrder = async (orderId: string) => {
    setError('');
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/accept`);
      // Send an immediate GPS ping right after accepting so customer map shows rider instantly
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setRiderCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            void apiClient.post('/api/v1/riders/location', {
              order_id: orderId,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim delivery');
      await load();
    }
  };

  const rejectOrder = async (orderId: string, assignmentKey?: string) => {
    setError('');
    const key = assignmentKey || orderId;
    setDismissedIds((prev) => (prev.includes(key) ? prev : [...prev, key]));
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/reject`);
    } catch {
      // ignore if already expired/rotated
    } finally {
      await load();
    }
  };

  const expireOrder = async (orderId: string, assignmentKey?: string) => {
    const key = assignmentKey || orderId;
    // Immediately hide the expired card so it never stays stuck at 0s
    setDismissedIds((prev) => (prev.includes(key) ? prev : [...prev, key]));
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/reject`);
    } catch {
      // ignore if already expired/rotated
    } finally {
      await load();
    }
  };

  const advanceStatus = async (orderId: string, status: string, paymentConfirmed?: boolean, otpPin?: string) => {
    setError('');
    try {
      await apiClient.post(`/api/v1/riders/deliveries/${orderId}/status`, {
        status,
        payment_confirmed: paymentConfirmed,
        otp_pin: otpPin?.trim() || undefined,
      });
      if (status === 'PICKED_UP') {
        setPickupPinMap((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      }
      if (status === 'DELIVERED') {
        setDeliveryPinMap((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update delivery status');
    }
  };

  return (
    <RiderShell availability={data.rider.availability} onToggleAvailability={() => void toggleOnline()}>
      {/* Summary KPI Cards */}
      <section className="grid grid-cols-2 gap-3 tabular-nums">
        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[11px] font-semibold uppercase tracking-wide text-muted-text">
              Available Balance
            </span>
            <span className="w-8 h-8 rounded-xl bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">account_balance_wallet</span>
            </span>
          </div>
          <div className="font-headline text-2xl font-bold text-brand-dark leading-none">
            {formatMoney(data.rider.available_balance_minor)}
          </div>
          <div className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200/70 font-label text-[11px] font-semibold">
            Pending: {formatMoney(data.rider.pending_balance_minor)}
          </div>
        </div>

        <div className="bg-surface border border-brand-light rounded-2xl p-4 shadow-sm flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[11px] font-semibold uppercase tracking-wide text-muted-text">
              Completed
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[18px]">task_alt</span>
            </span>
          </div>
          <div className="font-headline text-2xl font-bold text-brand-dark leading-none">
            {data.rider.total_deliveries}
          </div>
          <div className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/70 font-label text-[11px] font-semibold">
            <span className="material-symbols-outlined text-[13px]">star</span>
            {data.rider.rating_avg.toFixed(2)} Rating
          </div>
        </div>
      </section>

      {hasIncomingOrders && soundBlocked && (
        <button
          type="button"
          onClick={enableSound}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-brand-orange text-white font-label text-xs font-bold shadow-md animate-pulse"
        >
          <span className="material-symbols-outlined text-[18px]">volume_up</span>
          New delivery request — Tap to play alert sound
        </button>
      )}

      {error && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-body text-xs">
          <span className="material-symbols-outlined text-[16px]">error</span>
          <span>{error}</span>
        </div>
      )}

      {/* Active Delivery Card */}
      {data.active_orders.map((o) => {
        const custName = (o as Order & { customer_name?: string }).customer_name || 'Customer';
        const custPhone = ((o as Order & { customer_phone?: string }).customer_phone || '').trim();
        const restPhone = ((o as Order & { restaurant_phone?: string }).restaurant_phone || '').trim();
        const isCOD = o.payment_method === 'CASH_ON_DELIVERY';
        const stepIdx =
          o.status === 'RIDER_ASSIGNED' ? 1 : o.status === 'PICKED_UP' ? 2 : o.status === 'OUT_FOR_DELIVERY' ? 3 : 0;

        return (
          <section
            key={o.id}
            className="bg-surface border border-brand-light rounded-2xl shadow-md overflow-hidden flex flex-col"
          >
            {/* Card Header Strip */}
            <div className="px-4 py-3 bg-gradient-to-r from-orange-tint via-surface to-surface border-b border-brand-light flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand-purple text-white font-label text-[11px] font-bold tracking-wide shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                  {o.status.replace(/_/g, ' ')}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-[11px] font-semibold ${
                    gpsStatus === 'sharing'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : gpsStatus === 'denied'
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-surface-subtle text-muted-text border border-brand-light'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      gpsStatus === 'sharing'
                        ? 'bg-emerald-500 animate-pulse'
                        : gpsStatus === 'denied'
                          ? 'bg-red-500'
                          : 'bg-muted-text'
                    }`}
                  />
                  {gpsStatus === 'sharing'
                    ? lastPingAt
                      ? `Live GPS · ${lastPingAt}`
                      : 'Live GPS'
                    : gpsStatus === 'denied'
                      ? 'Location blocked'
                      : 'GPS waiting'}
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-surface-subtle border border-brand-light font-mono text-[11px] font-bold text-brand-dark">
                {o.order_number}
              </span>
            </div>

            <div className="p-4 flex flex-col gap-3.5">
              {/* 3-Step Delivery Progress */}
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Assigned', idx: 1 },
                  { label: 'Picked Up', idx: 2 },
                  { label: 'Delivering', idx: 3 },
                ].map((s) => {
                  const done = stepIdx >= s.idx;
                  const active = stepIdx === s.idx;
                  return (
                    <div key={s.label} className="flex flex-col gap-1">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          done ? 'bg-brand-orange' : 'bg-brand-light'
                        }`}
                      />
                      <span
                        className={`font-label text-[10px] font-semibold ${
                          active ? 'text-brand-orange' : done ? 'text-brand-dark' : 'text-muted-text'
                        }`}
                      >
                        {s.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Pickup -> Dropoff Timeline */}
              <div className="rounded-xl bg-surface-subtle/70 border border-brand-light p-3 flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="flex flex-col items-center pt-1 shrink-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-brand-orange ring-4 ring-brand-orange/15" />
                      <span className="w-0.5 h-6 bg-brand-light mt-1" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-label font-bold uppercase tracking-wide text-muted-text">
                        Pickup
                      </div>
                      <div className="font-headline text-sm font-bold text-brand-dark truncate">
                        {o.restaurant_name}
                      </div>
                    </div>
                  </div>
                  {restPhone && (
                    <a
                      href={`tel:${restPhone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface border border-brand-light text-brand-dark font-label text-[11px] font-semibold hover:border-brand-orange shrink-0"
                      title={`Call ${o.restaurant_name}`}
                    >
                      <span className="material-symbols-outlined text-[14px] text-brand-orange">call</span>
                      <span>Call</span>
                    </a>
                  )}
                </div>

                <div className="flex items-start gap-2.5 -mt-1">
                  <div className="pt-0.5 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-dark ring-4 ring-brand-dark/10 block" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-label font-bold uppercase tracking-wide text-muted-text">
                      Dropoff Address
                    </div>
                    <p className="font-body text-xs text-brand-dark leading-relaxed mt-0.5">
                      {o.delivery_address_snapshot}
                    </p>
                  </div>
                </div>
              </div>

              {/* Customer Contact Card */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface border border-brand-light shadow-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">person</span>
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10px] font-label font-bold uppercase tracking-wide text-muted-text">
                      Customer
                    </div>
                    <div className="font-headline text-sm font-bold text-brand-dark truncate">{custName}</div>
                    <div className="font-mono text-xs text-muted-text truncate">
                      {custPhone || 'Phone number not available'}
                    </div>
                  </div>
                </div>
                {custPhone ? (
                  <a
                    href={`tel:${custPhone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 text-white font-label text-xs font-bold shadow-sm hover:brightness-110 active:scale-95 transition shrink-0"
                    aria-label={`Call ${custName}`}
                  >
                    <span className="material-symbols-outlined text-[17px]">call</span>
                    <span>Call</span>
                  </a>
                ) : (
                  <span className="px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] text-muted-text shrink-0">
                    No Phone
                  </span>
                )}
              </div>

              {/* Interactive Route Map */}
              <RiderRouteMap
                riderLat={riderCoords?.lat}
                riderLng={riderCoords?.lng}
                restaurantName={o.restaurant_name || 'Restaurant'}
                restaurantQuery={(o as Order & { restaurant_address?: string }).restaurant_address || o.restaurant_name}
                restaurantLat={(o as Order & { restaurant_latitude?: number | null }).restaurant_latitude}
                restaurantLng={(o as Order & { restaurant_longitude?: number | null }).restaurant_longitude}
                dropoffAddress={o.delivery_address_snapshot}
                dropoffLat={(o as Order & { delivery_latitude?: number | null }).delivery_latitude}
                dropoffLng={(o as Order & { delivery_longitude?: number | null }).delivery_longitude}
                status={o.status}
                orderNumber={o.order_number}
                customerName={custName}
                customerPhone={custPhone}
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={pingNow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-subtle border border-brand-light font-label text-[11px] font-semibold text-brand-dark hover:border-brand-orange transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px] text-brand-orange">my_location</span>
                  <span>Share Live Location Now</span>
                </button>
                <span className="text-[11px] text-muted-text">Auto-updates every 8s</span>
              </div>

              {/* Status Action Buttons */}
              {o.status === 'RIDER_ASSIGNED' && (() => {
                const pPin = (pickupPinMap[o.id] || '').replace(/\D/g, '').slice(0, 6);
                const validPin = pPin.length === 6 && new Set(pPin).size === 6;
                return (
                  <div className="flex flex-col gap-3 p-3.5 rounded-2xl bg-orange-tint/30 border border-brand-orange/30">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-label text-xs font-bold text-brand-dark">
                        <span className="material-symbols-outlined text-[16px] text-brand-orange">pin</span>
                        Restaurant Pickup PIN
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-muted-text">
                        {pPin.length}/6 digits
                      </span>
                    </div>
                    <OtpPinBoxes
                      value={pPin}
                      onChange={(next) => setPickupPinMap((prev) => ({ ...prev, [o.id]: next }))}
                      accent="orange"
                      ariaLabel="Restaurant Pickup PIN"
                    />
                    <button
                      type="button"
                      disabled={!validPin}
                      onClick={() => void advanceStatus(o.id, 'PICKED_UP', undefined, pPin)}
                      className="w-full py-3.5 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.99] transition disabled:opacity-45 disabled:shadow-none inline-flex items-center justify-center gap-2"
                    >
                      <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
                      <span>Verify PIN &amp; Confirm Pickup</span>
                    </button>
                  </div>
                );
              })()}
              {o.status === 'PICKED_UP' && (
                <button
                  type="button"
                  onClick={() => void advanceStatus(o.id, 'OUT_FOR_DELIVERY')}
                  className="w-full py-3.5 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.99] transition inline-flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">two_wheeler</span>
                  <span>Start Delivery</span>
                </button>
              )}
              {o.status === 'OUT_FOR_DELIVERY' && (() => {
                const dPin = (deliveryPinMap[o.id] || '').replace(/\D/g, '').slice(0, 6);
                const validPin = dPin.length === 6 && new Set(dPin).size === 6;
                return (
                  <div className="flex flex-col gap-3 p-3.5 rounded-2xl bg-surface-subtle border border-brand-light">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-[10px] font-bold uppercase ${
                            isCOD
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {isCOD ? 'Cash on Delivery' : 'Online Payment'}
                        </span>
                        <span className="text-xs text-muted-text">To Collect</span>
                      </div>
                      <span className="font-headline text-lg font-bold text-brand-dark tabular-nums">
                        {formatMoney(o.total_minor)}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-label text-xs font-bold text-brand-dark">
                          <span className="material-symbols-outlined text-[16px] text-emerald-600">pin</span>
                          Customer Delivery PIN
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-muted-text">
                          {dPin.length}/6 digits
                        </span>
                      </div>
                      <OtpPinBoxes
                        value={dPin}
                        onChange={(next) => setDeliveryPinMap((prev) => ({ ...prev, [o.id]: next }))}
                        accent="emerald"
                        ariaLabel="Customer Delivery PIN"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface border border-brand-light cursor-pointer hover:border-brand-orange/60 transition-colors">
                      <input
                        type="checkbox"
                        checked={Boolean(paymentConfirmedMap[o.id])}
                        onChange={(e) => setPaymentConfirmedMap((prev) => ({ ...prev, [o.id]: e.target.checked }))}
                        className="w-4 h-4 mt-0.5 accent-emerald-600 shrink-0"
                      />
                      <span className="font-body text-xs text-brand-dark leading-relaxed">
                        {isCOD
                          ? `I confirm Cash on Delivery (${formatMoney(o.total_minor)}) collected from customer`
                          : `I confirm Online Payment (${formatMoney(o.total_minor)}) is verified & completed`}
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={!paymentConfirmedMap[o.id] || !validPin}
                      onClick={() => void advanceStatus(o.id, 'DELIVERED', Boolean(paymentConfirmedMap[o.id]), dPin)}
                      className="w-full py-3.5 rounded-full bg-emerald-600 text-white font-label text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.99] transition disabled:opacity-45 disabled:shadow-none inline-flex items-center justify-center gap-2"
                    >
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                      <span>Verify PIN &amp; Complete Delivery</span>
                    </button>
                  </div>
                );
              })()}
            </div>
          </section>
        );
      })}

      {/* Available Requests */}
      <section className="flex flex-col gap-3">
        {(() => {
          const visibleRequests = data.available_orders.filter(
            (o) => !dismissedIds.includes(o.assignment_id || o.id)
          );
          return (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-base font-bold text-brand-dark">
                  Available requests ({visibleRequests.length})
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-brand-light font-label text-[11px] font-semibold text-muted-text">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Auto-refreshing
                </span>
              </div>

              {visibleRequests.length === 0 ? (
                <div className="bg-surface border border-brand-light rounded-2xl p-8 text-center flex flex-col items-center gap-2 shadow-sm">
                  <span className="w-12 h-12 rounded-full bg-surface-subtle text-muted-text inline-flex items-center justify-center mb-1">
                    <span className="material-symbols-outlined text-[24px]">two_wheeler</span>
                  </span>
                  <p className="font-headline text-sm font-bold text-brand-dark">No orders ready for pickup</p>
                  <p className="font-body text-xs text-muted-text max-w-xs">
                    Stay online to receive incoming delivery offers instantly.
                  </p>
                </div>
              ) : (
                visibleRequests.map((o) => {
                  const key = o.assignment_id || o.id;
                  return (
                    <AvailableOrderCard
                      key={key}
                      order={o}
                      riderCoords={riderCoords}
                      onAccept={(orderId) => void acceptOrder(orderId)}
                      onDismiss={(orderId) => void rejectOrder(orderId, key)}
                      onExpire={(orderId) => void expireOrder(orderId, key)}
                    />
                  );
                })
              )}
            </>
          );
        })()}
      </section>
    </RiderShell>
  );
};

export const RiderHistoryPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    apiClient.get<Order[]>('/api/v1/orders').then((r) => setOrders(r.data ?? []));
  }, []);

  return (
    <RiderShell>
      <h1 className="font-headline text-headline-md text-brand-dark">Delivery History</h1>
      {orders.length === 0 ? (
        <p className="text-muted-text">No deliveries completed yet.</p>
      ) : (
        orders.map((o) => (
          <div key={o.id} className="bg-surface border border-brand-light rounded-xl p-gutter-md flex justify-between items-center">
            <div>
              <div className="font-mono text-mono-sm font-bold">{o.order_number}</div>
              <div className="font-body text-body-sm text-muted-text">{o.restaurant_name}</div>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-subtle font-label text-label-sm">{o.status}</span>
          </div>
        ))
      )}
    </RiderShell>
  );
};

type EnrichedEarning = RiderEarning & {
  order_number?: string;
  restaurant_name?: string;
  restaurant_address?: string;
  delivery_address_snapshot?: string;
  restaurant_latitude?: number | null;
  restaurant_longitude?: number | null;
  delivery_latitude?: number | null;
  delivery_longitude?: number | null;
  accept_latitude?: number | null;
  accept_longitude?: number | null;
  order_total_minor?: number;
  payment_method?: string;
  delivered_at?: string;
  order_created_at?: string;
};

function calcDistanceKm(
  lat1?: number | null,
  lng1?: number | null,
  lat2?: number | null,
  lng2?: number | null
): number | null {
  if (
    typeof lat1 !== 'number' || typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' || typeof lng2 !== 'number' ||
    !Number.isFinite(lat1) || !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) || !Number.isFinite(lng2) ||
    (lat1 === 0 && lng1 === 0) || (lat2 === 0 && lng2 === 0)
  ) {
    return null;
  }
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export const RiderEarningsPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<RiderDashboardData | null>(null);
  const [ordersMap, setOrdersMap] = useState<Record<string, Order>>({});
  const [tab, setTab] = useState<'EARNINGS' | 'PAYOUTS'>('EARNINGS');
  const [selected, setSelected] = useState<EnrichedEarning | null>(null);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [pendingWithdrawMinor, setPendingWithdrawMinor] = useState<number>(0);
  const [missingPayoutErr, setMissingPayoutErr] = useState(false);
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    const [res, ordRes] = await Promise.all([
      apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard'),
      apiClient.get<Order[]>('/api/v1/orders').catch(() => ({ data: [] as Order[] })),
    ]);
    setData(res.data ?? null);
    const map: Record<string, Order> = {};
    for (const o of ordRes.data ?? []) {
      map[o.id] = o;
    }
    setOrdersMap(map);
  };
  useEffect(() => {
    void load();
  }, []);

  if (!data) return <RiderShell><div className="p-8 text-center text-muted-text">Loading earnings...</div></RiderShell>;

  const availMinor = data.rider.available_balance_minor ?? 0;
  const pendingMinor = data.rider.pending_balance_minor ?? 0;
  const totalEarnedMinor = (data.earnings ?? []).reduce((sum, e) => sum + (e.total_minor || 0), 0);

  const enrichedEarnings: EnrichedEarning[] = (data.earnings ?? []).map((raw) => {
    const e = raw as EnrichedEarning;
    const ord = ordersMap[e.order_id] as (Order & {
      restaurant_address?: string;
      restaurant_latitude?: number | null;
      restaurant_longitude?: number | null;
      delivery_latitude?: number | null;
      delivery_longitude?: number | null;
      delivered_at?: string;
    }) | undefined;
    return {
      ...e,
      order_number: e.order_number || ord?.order_number,
      restaurant_name: e.restaurant_name || ord?.restaurant_name,
      restaurant_address: e.restaurant_address || ord?.restaurant_address,
      delivery_address_snapshot: e.delivery_address_snapshot || ord?.delivery_address_snapshot,
      restaurant_latitude: e.restaurant_latitude ?? ord?.restaurant_latitude,
      restaurant_longitude: e.restaurant_longitude ?? ord?.restaurant_longitude,
      delivery_latitude: e.delivery_latitude ?? ord?.delivery_latitude,
      delivery_longitude: e.delivery_longitude ?? ord?.delivery_longitude,
      order_total_minor: e.order_total_minor ?? ord?.total_minor,
      payment_method: e.payment_method || ord?.payment_method,
      delivered_at: e.delivered_at || ord?.delivered_at || e.created_at,
    };
  });

  const savedPayout = (data.rider.payout_account_summary || '').trim();
  const payoutMethodLabel = savedPayout.toUpperCase().startsWith('BANK:')
    ? 'Bank Account'
    : savedPayout.toUpperCase().startsWith('WALLET:')
      ? 'Mobile Wallet'
      : 'UPI';
  const payoutMethodIcon = savedPayout.toUpperCase().startsWith('BANK:')
    ? 'account_balance'
    : savedPayout.toUpperCase().startsWith('WALLET:')
      ? 'account_balance_wallet'
      : 'qr_code_2';

  const requestPayout = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    setMissingPayoutErr(false);
    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setErr('Enter a valid withdrawal amount in ₹.');
      return;
    }
    const minor = Math.round(num * 100);
    if (minor > availMinor) {
      setErr(`Amount exceeds your available balance (${formatMoney(availMinor)}).`);
      return;
    }
    if (!savedPayout) {
      setMissingPayoutErr(true);
      setErr('Please add your payout details first so we can send the payout to you.');
      return;
    }
    setPendingWithdrawMinor(minor);
    setShowWithdrawModal(true);
  };

  const confirmWithdraw = async () => {
    if (pendingWithdrawMinor <= 0) return;
    setSubmitting(true);
    setErr('');
    try {
      await apiClient.post('/api/v1/riders/payouts', { amount_minor: pendingWithdrawMinor });
      setAmount('');
      setShowWithdrawModal(false);
      setPendingWithdrawMinor(0);
      setMsg('Payout request submitted successfully.');
      await load();
      setTab('PAYOUTS');
    } catch (error) {
      setShowWithdrawModal(false);
      setErr(error instanceof Error ? error.message : 'Unable to submit payout request.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  };

  const selectedPickupDist = selected
    ? calcDistanceKm(
        selected.accept_latitude,
        selected.accept_longitude,
        selected.restaurant_latitude,
        selected.restaurant_longitude
      )
    : null;

  const selectedDropDist = selected
    ? calcDistanceKm(
        selected.restaurant_latitude,
        selected.restaurant_longitude,
        selected.delivery_latitude,
        selected.delivery_longitude
      )
    : null;

  const selectedTotalDist =
    selectedPickupDist !== null && selectedDropDist !== null
      ? selectedPickupDist + selectedDropDist
      : selectedDropDist ?? selectedPickupDist;

  const fmtKm = (km: number | null) => {
    if (km === null) return '—';
    if (km < 1) return `${Math.round(km * 1000)} m`;
    return `${km.toFixed(2)} km`;
  };

  return (
    <RiderShell availability={data.rider.availability}>
      <div>
        <h1 className="font-headline text-xl font-bold text-brand-dark">Earnings &amp; Payouts</h1>
        <p className="text-xs text-muted-text mt-0.5">Track your delivery earnings, view order breakdowns &amp; withdraw funds.</p>
      </div>

      {/* Hero Wallet & Withdraw Card */}
      <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#F05A28] via-[#E5482E] to-[#7B3F8C] p-5 text-white shadow-md flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-label uppercase tracking-wider text-white/80">Available Balance</div>
            <div className="font-headline text-3xl font-bold tabular-nums mt-1">{formatMoney(availMinor)}</div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/profile/payout')}
            className="px-3 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white font-label text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[14px]">account_balance</span>
            <span>Payout Account</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
          <div className="rounded-xl bg-white/15 p-2.5">
            <div className="font-headline text-sm font-bold">{formatMoney(pendingMinor)}</div>
            <div className="text-[10px] text-white/80 uppercase mt-0.5">Pending</div>
          </div>
          <div className="rounded-xl bg-white/15 p-2.5">
            <div className="font-headline text-sm font-bold">{formatMoney(totalEarnedMinor)}</div>
            <div className="text-[10px] text-white/80 uppercase mt-0.5">Recent Earned</div>
          </div>
          <div className="rounded-xl bg-white/15 p-2.5">
            <div className="font-headline text-sm font-bold">{data.rider.total_deliveries}</div>
            <div className="text-[10px] text-white/80 uppercase mt-0.5">Trips</div>
          </div>
        </div>

        <form onSubmit={requestPayout} className="bg-white rounded-2xl p-2 flex items-center gap-2 shadow-sm">
          <div className="relative flex-1 min-w-0">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-label text-sm font-bold text-muted-text">₹</span>
            <input
              type="number"
              step="0.01"
              min="1"
              placeholder="Enter amount to withdraw"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full rounded-xl bg-transparent pl-7 pr-14 py-2 text-sm font-semibold text-brand-dark focus:outline-none"
            />
            {availMinor > 0 && (
              <button
                type="button"
                onClick={() => setAmount((availMinor / 100).toFixed(2))}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-lg bg-brand-orange/10 text-brand-orange font-label text-[10px] font-bold"
              >
                MAX
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={submitting || availMinor <= 0}
            className="px-5 py-2.5 rounded-xl bg-brand-orange text-white font-label text-xs font-bold shadow-sm hover:brightness-105 disabled:opacity-50 shrink-0"
          >
            {submitting ? 'Sending...' : 'Withdraw'}
          </button>
        </form>
      </section>

      {msg && (
        <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-label text-xs font-semibold">
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-label text-xs font-semibold">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{err}</span>
          </div>
          {missingPayoutErr && (
            <button
              type="button"
              onClick={() => navigate('/profile/payout')}
              className="px-3.5 py-1.5 rounded-full bg-red-600 text-white font-label text-[11px] font-bold hover:brightness-110 shrink-0"
            >
              Add Payout Account →
            </button>
          )}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="inline-flex items-center gap-1.5 bg-surface border border-brand-light rounded-2xl p-1.5 w-fit shadow-sm">
        <button
          type="button"
          onClick={() => setTab('EARNINGS')}
          className={`px-4 py-2 rounded-xl font-label text-xs font-semibold transition-colors ${
            tab === 'EARNINGS' ? 'bg-brand-orange text-white shadow-sm' : 'text-brand-dark hover:bg-surface-subtle'
          }`}
        >
          Order Earnings ({enrichedEarnings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('PAYOUTS')}
          className={`px-4 py-2 rounded-xl font-label text-xs font-semibold transition-colors ${
            tab === 'PAYOUTS' ? 'bg-brand-orange text-white shadow-sm' : 'text-brand-dark hover:bg-surface-subtle'
          }`}
        >
          Payout Requests ({(data.payouts ?? []).length})
        </button>
      </div>

      {/* TAB 1: Per-Order Earnings */}
      {tab === 'EARNINGS' && (
        <section className="bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden">
          {enrichedEarnings.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-text">No delivery earnings recorded yet.</div>
          ) : (
            <div className="divide-y divide-brand-light">
              {enrichedEarnings.map((e) => {
                const pickupKm = calcDistanceKm(
                  e.accept_latitude,
                  e.accept_longitude,
                  e.restaurant_latitude,
                  e.restaurant_longitude
                );
                const dropKm = calcDistanceKm(
                  e.restaurant_latitude,
                  e.restaurant_longitude,
                  e.delivery_latitude,
                  e.delivery_longitude
                );
                const totalKm =
                  pickupKm !== null && dropKm !== null ? pickupKm + dropKm : dropKm ?? pickupKm;
                const shortRef = e.order_number || `#${e.order_id.slice(-8).toUpperCase()}`;
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setSelected(e)}
                    className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-surface-subtle transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 inline-flex items-center justify-center shrink-0 mt-0.5">
                        <span className="material-symbols-outlined text-[20px]">two_wheeler</span>
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-headline text-sm font-bold text-brand-dark truncate">
                            {e.restaurant_name || 'Delivery Order'}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-subtle border border-brand-light text-muted-text">
                            {shortRef}
                          </span>
                        </div>
                        {e.delivery_address_snapshot && (
                          <p className="text-[11px] text-muted-text truncate mt-0.5">
                            Drop: {e.delivery_address_snapshot}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-text">
                          <span>{formatDate(e.delivered_at || e.created_at)}</span>
                          {totalKm !== null && (
                            <span className="px-1.5 py-0.5 rounded-full bg-brand-orange/10 text-brand-orange font-label text-[10px] font-bold">
                              {fmtKm(totalKm)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-headline text-sm font-bold text-emerald-700 tabular-nums">
                        +{formatMoney(e.total_minor)}
                      </span>
                      <span className="material-symbols-outlined text-[18px] text-muted-text">chevron_right</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: Payout Requests */}
      {tab === 'PAYOUTS' && (
        <section className="bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden">
          {(data.payouts ?? []).length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-text">No payout requests submitted yet.</div>
          ) : (
            <div className="divide-y divide-brand-light">
              {(data.payouts ?? []).map((p) => {
                const paid = ['PAID', 'COMPLETED', 'SETTLED'].includes((p.status || '').toUpperCase());
                return (
                  <div key={p.id} className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-headline text-sm font-bold text-brand-dark tabular-nums">
                        {formatMoney(p.amount_minor)}
                      </div>
                      <div className="text-[11px] text-muted-text mt-0.5">
                        {formatDate(p.requested_at)} · Ref #{p.id.slice(-8).toUpperCase()}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-[10px] font-bold uppercase border shrink-0 ${
                        paid
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Order Earning Full Details Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-brand-light shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-brand-light flex items-center justify-between gap-2 bg-surface-subtle/60">
              <div>
                <div className="font-headline text-base font-bold text-brand-dark">Delivery Earning Details</div>
                <div className="font-mono text-[11px] text-muted-text mt-0.5">
                  {selected.order_number || `#${selected.order_id.slice(-8).toUpperCase()}`} · {formatDate(selected.delivered_at || selected.created_at)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-8 h-8 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex flex-col gap-4">
              {/* Total Earning Banner */}
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-label font-bold uppercase text-emerald-700">Your Earning</div>
                  <div className="text-xs text-emerald-700/80 mt-0.5">Credited to rider wallet</div>
                </div>
                <div className="font-headline text-2xl font-bold text-emerald-700 tabular-nums">
                  {formatMoney(selected.total_minor)}
                </div>
              </div>

              {/* Pickup -> Dropoff Timeline */}
              <div className="rounded-2xl bg-surface-subtle border border-brand-light p-4 flex flex-col gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex flex-col items-center pt-1 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-orange ring-4 ring-brand-orange/15" />
                    <span className="w-0.5 h-7 bg-brand-light mt-1" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-label font-bold uppercase text-muted-text">Pickup</div>
                    <div className="font-headline text-sm font-bold text-brand-dark">
                      {selected.restaurant_name || 'Restaurant'}
                    </div>
                    {selected.restaurant_address && (
                      <div className="text-xs text-muted-text mt-0.5">{selected.restaurant_address}</div>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2.5 -mt-1">
                  <div className="pt-0.5 shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-dark ring-4 ring-brand-dark/10 block" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-label font-bold uppercase text-muted-text">Dropoff</div>
                    <div className="text-xs text-brand-dark leading-relaxed mt-0.5">
                      {selected.delivery_address_snapshot || 'Customer address'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Trip Distance (Pickup + Drop) & Payment Stats */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                  <div className="text-[10px] font-label uppercase text-muted-text">Pickup Dist.</div>
                  <div className="font-headline text-sm font-bold text-brand-orange mt-0.5 tabular-nums">
                    {fmtKm(selectedPickupDist)}
                  </div>
                  <div className="text-[10px] text-muted-text mt-0.5">On accept</div>
                </div>
                <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                  <div className="text-[10px] font-label uppercase text-muted-text">Drop Dist.</div>
                  <div className="font-headline text-sm font-bold text-brand-dark mt-0.5 tabular-nums">
                    {fmtKm(selectedDropDist)}
                  </div>
                  <div className="text-[10px] text-muted-text mt-0.5">To customer</div>
                </div>
                <div className="rounded-xl bg-surface-subtle border border-brand-light p-3">
                  <div className="text-[10px] font-label uppercase text-muted-text">Payment</div>
                  <div className="font-headline text-sm font-bold text-brand-dark mt-0.5">
                    {selected.payment_method === 'CASH_ON_DELIVERY'
                      ? 'COD'
                      : selected.payment_method
                        ? 'Online'
                        : '—'}
                  </div>
                  <div className="text-[10px] text-muted-text mt-0.5">
                    {selectedTotalDist !== null ? `Total ${fmtKm(selectedTotalDist)}` : 'Mode'}
                  </div>
                </div>
              </div>

              {/* Earning Breakdown */}
              <div className="rounded-2xl border border-brand-light p-4 flex flex-col gap-2 text-xs">
                <div className="font-label text-[11px] font-bold uppercase text-muted-text mb-1">Earning Breakdown</div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-text">Base Delivery Fee</span>
                  <span className="font-semibold text-brand-dark tabular-nums">
                    {formatMoney(selected.base_fee_minor ?? selected.total_minor)}
                  </span>
                </div>
                {(selected.tip_minor ?? 0) > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-text">Customer Tip</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      +{formatMoney(selected.tip_minor ?? 0)}
                    </span>
                  </div>
                )}
                {(selected.bonus_minor ?? 0) > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-text">Incentive / Bonus</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      +{formatMoney(selected.bonus_minor ?? 0)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 mt-1 border-t border-brand-light font-bold">
                  <span className="text-brand-dark">Total Earned</span>
                  <span className="text-emerald-700 tabular-nums">{formatMoney(selected.total_minor)}</span>
                </div>
                {typeof selected.order_total_minor === 'number' && selected.order_total_minor > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-muted-text pt-1">
                    <span>Order Bill Value</span>
                    <span className="tabular-nums">{formatMoney(selected.order_total_minor)}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelected(null)}
                className="w-full py-2.5 rounded-full bg-brand-dark text-white font-label text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Withdrawal / Select Saved Payout Account Modal */}
      {showWithdrawModal && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !submitting && setShowWithdrawModal(false)}
        >
          <div
            className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-brand-light shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-brand-light flex items-center justify-between gap-2 bg-surface-subtle/60">
              <div>
                <div className="font-headline text-base font-bold text-brand-dark">Confirm Withdrawal</div>
                <div className="text-[11px] text-muted-text mt-0.5">Select your saved payout account to receive funds.</div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowWithdrawModal(false)}
                className="w-8 h-8 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-5 flex flex-col gap-4">
              <div className="rounded-2xl bg-brand-orange/10 border border-brand-orange/25 p-4 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-label font-bold uppercase text-brand-orange">Withdrawal Amount</div>
                  <div className="text-xs text-muted-text mt-0.5">From available balance</div>
                </div>
                <div className="font-headline text-2xl font-bold text-brand-orange tabular-nums">
                  {formatMoney(pendingWithdrawMinor)}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-label font-bold uppercase text-muted-text">Saved Payout Account</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowWithdrawModal(false);
                      navigate('/profile/payout');
                    }}
                    className="text-[11px] font-label font-bold text-brand-orange hover:underline"
                  >
                    Change / Edit
                  </button>
                </div>

                <div className="rounded-2xl border-2 border-brand-orange bg-orange-tint/30 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-brand-orange text-white inline-flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]">{payoutMethodIcon}</span>
                    </span>
                    <div className="min-w-0">
                      <div className="font-headline text-sm font-bold text-brand-dark">{payoutMethodLabel}</div>
                      <div className="font-body text-xs text-muted-text break-all mt-0.5">{savedPayout}</div>
                    </div>
                  </div>
                  <span className="w-5 h-5 rounded-full bg-brand-orange text-white inline-flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[14px]">check</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowWithdrawModal(false)}
                  className="px-5 py-3 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-bold text-brand-dark"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void confirmWithdraw()}
                  className="flex-1 py-3 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-md hover:brightness-105 disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : `Confirm Withdraw ${formatMoney(pendingWithdrawMinor)}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </RiderShell>
  );
};

export const RiderProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [riderData, setRiderData] = useState<
    (Rider & { make_model?: string | null; plate_number?: string | null; payout_account_summary?: string | null }) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);

  const loadRider = async () => {
    try {
      const res = await apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard');
      if (res.data?.rider) {
        setRiderData(
          res.data.rider as Rider & {
            make_model?: string | null;
            plate_number?: string | null;
            payout_account_summary?: string | null;
          }
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRider();
  }, []);

  const toggleDuty = async () => {
    if (!riderData || toggling) return;
    setToggling(true);
    try {
      const next = riderData.availability === 'ONLINE' ? 'OFFLINE' : 'ONLINE';
      await apiClient.post('/api/v1/riders/availability', { availability: next });
      await loadRider();
    } finally {
      setToggling(false);
    }
  };

  const displayName = user?.full_name || 'Delivery Partner';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'R';
  const isOnline = riderData?.availability === 'ONLINE';
  const hasRealEmail = Boolean(user?.email && !user.email.endsWith('@decuise.rider'));

  const hasVehicle = Boolean(riderData?.vehicle_type || riderData?.plate_number);
  const hasPayout = Boolean((riderData?.payout_account_summary || '').trim());

  const vehicleSummary = riderData?.vehicle_type
    ? [
        riderData.vehicle_type.charAt(0) + riderData.vehicle_type.slice(1).toLowerCase(),
        riderData.make_model,
        riderData.plate_number,
      ]
        .filter(Boolean)
        .join(' · ')
    : 'Add your vehicle type & plate number';

  const rawPayout = (riderData?.payout_account_summary || '').trim();
  const payoutBadge = rawPayout
    ? rawPayout.toUpperCase().startsWith('BANK:')
      ? 'Bank'
      : rawPayout.toUpperCase().startsWith('WALLET:')
        ? 'Wallet'
        : 'UPI'
    : 'Setup';

  const payoutSummary = rawPayout || 'Add UPI ID, Bank Account or Wallet';

  const quickTiles = [
    { label: 'Vehicle', icon: 'two_wheeler', to: '/profile/vehicle' },
    { label: 'Payouts', icon: 'account_balance', to: '/profile/payout' },
    { label: 'History', icon: 'receipt_long', to: '/history' },
    { label: 'Earnings', icon: 'payments', to: '/earnings' },
  ];

  type RowItem = {
    label: string;
    sub: string;
    icon: string;
    iconBg: string;
    iconColor: string;
    to: string;
    badge?: string;
    badgeTone?: 'ok' | 'warn' | 'neutral';
  };

  const partnerRows: RowItem[] = [
    {
      label: 'Edit Profile & Account',
      sub: hasRealEmail ? user!.email : user?.phone || 'Partner identity & account info',
      icon: 'person',
      iconBg: 'bg-brand-orange/10',
      iconColor: 'text-brand-orange',
      to: '/profile/edit',
    },
    {
      label: 'Vehicle Details',
      sub: loading ? 'Loading...' : vehicleSummary,
      icon: 'two_wheeler',
      iconBg: 'bg-orange-50',
      iconColor: 'text-brand-orange',
      to: '/profile/vehicle',
      badge: loading ? undefined : hasVehicle ? 'Saved' : 'Setup',
      badgeTone: hasVehicle ? 'ok' : 'warn',
    },
    {
      label: 'Payout Account',
      sub: loading ? 'Loading...' : payoutSummary,
      icon: 'account_balance',
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-700',
      to: '/profile/payout',
      badge: loading ? undefined : payoutBadge,
      badgeTone: hasPayout ? 'ok' : 'warn',
    },
  ];

  const activityRows: RowItem[] = [
    {
      label: 'Earnings & Payout History',
      sub: 'Track trip earnings & withdraw balance',
      icon: 'account_balance_wallet',
      iconBg: 'bg-purple-50',
      iconColor: 'text-purple-700',
      to: '/earnings',
      badge: loading ? undefined : formatMoney(riderData?.available_balance_minor ?? 0),
      badgeTone: 'neutral',
    },
    {
      label: 'Delivery History',
      sub: 'View all completed orders & statuses',
      icon: 'history',
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-700',
      to: '/history',
      badge: loading ? undefined : `${riderData?.total_deliveries ?? 0} trips`,
      badgeTone: 'neutral',
    },
  ];

  const supportRows: RowItem[] = [
    {
      label: 'Notification Settings',
      sub: 'Delivery alerts, payouts & updates',
      icon: 'notifications',
      iconBg: 'bg-amber-50',
      iconColor: 'text-amber-700',
      to: '/profile/notifications',
    },
    {
      label: 'Help & Support',
      sub: 'FAQs, delivery issues & partner help',
      icon: 'support_agent',
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-700',
      to: '/profile/support',
    },
  ];

  const renderGroup = (title: string, items: RowItem[], includeSignOut = false) => (
    <div className="flex flex-col gap-1.5">
      <div className="px-1 font-label text-[11px] font-bold uppercase tracking-wider text-muted-text">
        {title}
      </div>
      <section className="bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden divide-y divide-brand-light">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => navigate(item.to)}
            className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-surface-subtle transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span
                className={`w-10 h-10 rounded-xl ${item.iconBg} ${item.iconColor} inline-flex items-center justify-center shrink-0`}
              >
                <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
              </span>
              <div className="min-w-0">
                <div className="font-label text-sm font-semibold text-brand-dark">{item.label}</div>
                <div className="font-body text-[11px] text-muted-text truncate mt-0.5">{item.sub}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {item.badge && (
                <span
                  className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold ${
                    item.badgeTone === 'ok'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : item.badgeTone === 'warn'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-surface-subtle text-brand-dark border border-brand-light tabular-nums'
                  }`}
                >
                  {item.badge}
                </span>
              )}
              <span className="material-symbols-outlined text-[19px] text-muted-text">chevron_right</span>
            </div>
          </button>
        ))}

        {includeSignOut && (
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-red-50/70 transition-colors"
          >
            <div className="flex items-center gap-3.5">
              <span className="w-10 h-10 rounded-xl bg-red-50 text-red-600 inline-flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">logout</span>
              </span>
              <div>
                <div className="font-label text-sm font-semibold text-red-600">Sign Out</div>
                <div className="font-body text-[11px] text-red-400">Log out of your rider partner session</div>
              </div>
            </div>
            <span className="material-symbols-outlined text-[19px] text-red-400 shrink-0">chevron_right</span>
          </button>
        )}
      </section>
    </div>
  );

  return (
    <RiderShell availability={riderData?.availability} onToggleAvailability={() => void toggleDuty()}>
      {/* Official Rider Gradient Hero */}
      <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#F05A28] via-[#E2452B] to-[#6E3482] p-5 pb-4 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm border border-white/25 text-white font-headline text-xl font-bold flex items-center justify-center shrink-0 shadow-inner">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-headline text-xl font-bold text-white truncate leading-tight">{displayName}</h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-white font-label text-[10px] font-bold uppercase">
                  <span className="material-symbols-outlined text-[12px]">verified</span>
                  Partner
                </span>
              </div>
              <p className="text-xs text-white/85 truncate mt-1">
                {user?.phone ? `${user.phone}` : ''}
                {user?.phone ? ' · ' : ''}
                {hasRealEmail ? user!.email : 'DECuise Delivery Partner'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void toggleDuty()}
            disabled={toggling || loading}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-[11px] font-bold shadow-sm transition shrink-0 ${
              isOnline ? 'bg-emerald-500 text-white' : 'bg-white/20 text-white hover:bg-white/30'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-white animate-pulse' : 'bg-white/60'}`} />
            <span>{isOnline ? 'ON DUTY' : 'OFF DUTY'}</span>
          </button>
        </div>

        {/* 3-Column Performance Strip */}
        <div className="grid grid-cols-3 gap-2 mt-4 tabular-nums">
          <div className="rounded-2xl bg-white/15 backdrop-blur-sm py-2.5 px-2 text-center border border-white/10">
            <div className="font-headline text-base font-bold text-white leading-tight">
              {loading ? '—' : formatMoney(riderData?.available_balance_minor ?? 0)}
            </div>
            <div className="text-[10px] font-label uppercase text-white/80 mt-0.5">Balance</div>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-sm py-2.5 px-2 text-center border border-white/10">
            <div className="font-headline text-base font-bold text-white leading-tight">
              {loading ? '—' : riderData?.total_deliveries ?? 0}
            </div>
            <div className="text-[10px] font-label uppercase text-white/80 mt-0.5">Deliveries</div>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-sm py-2.5 px-2 text-center border border-white/10">
            <div className="font-headline text-base font-bold text-white leading-tight inline-flex items-center gap-0.5">
              {loading ? '—' : (riderData?.rating_avg ?? 5).toFixed(2)}
              <span className="material-symbols-outlined text-[14px] text-amber-300">star</span>
            </div>
            <div className="text-[10px] font-label uppercase text-white/80 mt-0.5">Rating</div>
          </div>
        </div>

        {/* 4 Quick Action Tiles */}
        <div className="grid grid-cols-4 gap-2.5 mt-4">
          {quickTiles.map((tile) => (
            <button
              key={tile.label}
              type="button"
              onClick={() => navigate(tile.to)}
              className="flex flex-col items-center justify-center gap-1.5 py-3 px-1 rounded-2xl bg-white text-brand-dark shadow-sm hover:-translate-y-0.5 transition-transform"
            >
              <span className="w-8 h-8 rounded-full bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">{tile.icon}</span>
              </span>
              <span className="font-label text-[11px] font-bold truncate max-w-full">{tile.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Setup Checklist Banner when Vehicle or Payout is missing */}
      {!loading && (!hasVehicle || !hasPayout) && (
        <section className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 inline-flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]">assignment_late</span>
            </span>
            <div className="min-w-0">
              <div className="font-label text-xs font-bold text-amber-900">Complete your rider setup</div>
              <div className="text-[11px] text-amber-800/80">
                Add missing {!hasVehicle && !hasPayout ? 'vehicle & payout details' : !hasVehicle ? 'vehicle details' : 'payout account'} for smooth payouts.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(!hasPayout ? '/profile/payout' : '/profile/vehicle')}
            className="px-3.5 py-1.5 rounded-full bg-amber-600 text-white font-label text-[11px] font-bold hover:brightness-110 shrink-0"
          >
            Complete Now →
          </button>
        </section>
      )}

      {/* Categorized Official Menu Sections */}
      {renderGroup('Partner & Vehicle', partnerRows)}
      {renderGroup('Activity & Earnings', activityRows)}
      {renderGroup('Settings & Support', supportRows, true)}

      <div className="text-center text-[11px] font-label text-muted-text pb-2">
        DECuise Rider Partner App · Verified Delivery Ecosystem
      </div>
    </RiderShell>
  );
};

export const RiderVehiclePage: React.FC = () => {
  const navigate = useNavigate();
  const [availability, setAvailability] = useState<Rider['availability']>();
  const [vehicleType, setVehicleType] = useState('SCOOTER');
  const [makeModel, setMakeModel] = useState('');
  const [plate, setPlate] = useState('');
  const [payoutAcc, setPayoutAcc] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard').then((res) => {
      if (!active || !res.data?.rider) return;
      const r = res.data.rider as Rider & {
        make_model?: string | null;
        plate_number?: string | null;
        payout_account_summary?: string | null;
      };
      setAvailability(r.availability);
      if (r.vehicle_type) setVehicleType(r.vehicle_type);
      if (r.make_model) setMakeModel(r.make_model);
      if (r.plate_number) setPlate(r.plate_number);
      if (r.payout_account_summary) setPayoutAcc(r.payout_account_summary);
    });
    return () => {
      active = false;
    };
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved('');
    setErr('');
    setSaving(true);
    try {
      await apiClient.put('/api/v1/riders/vehicle', {
        vehicle_type: vehicleType,
        make_model: makeModel.trim(),
        plate_number: plate.trim().toUpperCase(),
        payout_account_summary: payoutAcc.trim(),
      });
      setSaved('Vehicle details updated successfully.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to save vehicle details.');
    } finally {
      setSaving(false);
    }
  };

  const vehicleOptions = [
    { key: 'BICYCLE', label: 'Bicycle', icon: 'pedal_bike' },
    { key: 'SCOOTER', label: 'Scooter', icon: 'electric_scooter' },
    { key: 'MOTORCYCLE', label: 'Motorcycle', icon: 'two_wheeler' },
    { key: 'CAR', label: 'Car', icon: 'directions_car' },
  ];

  return (
    <RiderShell availability={availability}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="w-9 h-9 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0 hover:border-brand-orange"
          aria-label="Back to Profile"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <div>
          <h1 className="font-headline text-xl font-bold text-brand-dark">Vehicle Details</h1>
          <p className="text-xs text-muted-text">Select the vehicle you use for DECuise deliveries.</p>
        </div>
      </div>

      <form onSubmit={save} className="flex flex-col gap-4">
        <section className="bg-surface border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-4">
          <div>
            <label className="block font-label text-xs font-semibold text-brand-dark mb-2">Vehicle Type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {vehicleOptions.map((v) => {
                const selected = vehicleType === v.key;
                return (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => setVehicleType(v.key)}
                    className={`flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-xl border font-label text-xs font-semibold transition-all ${
                      selected
                        ? 'bg-brand-orange/10 border-brand-orange text-brand-orange shadow-sm'
                        : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-brand-orange/50'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">{v.icon}</span>
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">Make / Model</label>
              <input
                placeholder="e.g. Honda Activa 6G"
                value={makeModel}
                onChange={(e) => setMakeModel(e.target.value)}
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
              />
            </div>
            <div>
              <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">License Plate Number</label>
              <input
                placeholder="e.g. AP 39 AB 1234"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono uppercase text-brand-dark focus:outline-none focus:border-brand-orange"
              />
            </div>
          </div>
        </section>

        {saved && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-label text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span>{saved}</span>
          </div>
        )}
        {err && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-label text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>{err}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Vehicle Details'}
        </button>
      </form>
    </RiderShell>
  );
};

export const RiderPayoutAccountPage: React.FC = () => {
  const navigate = useNavigate();
  const [availability, setAvailability] = useState<Rider['availability']>();
  const [vehicleType, setVehicleType] = useState('SCOOTER');
  const [makeModel, setMakeModel] = useState('');
  const [plate, setPlate] = useState('');
  const [method, setMethod] = useState<'UPI' | 'BANK' | 'WALLET'>('UPI');
  const [upiId, setUpiId] = useState('');
  const [upiName, setUpiName] = useState('');
  const [bankHolder, setBankHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAcc, setBankAcc] = useState('');
  const [bankAccConfirm, setBankAccConfirm] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [walletProvider, setWalletProvider] = useState('PhonePe');
  const [walletPhone, setWalletPhone] = useState('');
  const [currentSummary, setCurrentSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    let active = true;
    apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard').then((res) => {
      if (!active || !res.data?.rider) return;
      const r = res.data.rider as Rider & {
        make_model?: string | null;
        plate_number?: string | null;
        payout_account_summary?: string | null;
      };
      setAvailability(r.availability);
      if (r.vehicle_type) setVehicleType(r.vehicle_type);
      if (r.make_model) setMakeModel(r.make_model);
      if (r.plate_number) setPlate(r.plate_number);

      const raw = (r.payout_account_summary || '').trim();
      setCurrentSummary(raw);
      if (!raw) return;

      if (raw.toUpperCase().startsWith('BANK:')) {
        setMethod('BANK');
        const body = raw.slice(5).trim();
        const parts = body.split('|').map((p) => p.trim());
        for (const p of parts) {
          if (/^a\/c:/i.test(p)) {
            const num = p.replace(/^a\/c:/i, '').trim();
            setBankAcc(num);
            setBankAccConfirm(num);
          } else if (/^ifsc:/i.test(p)) {
            setBankIfsc(p.replace(/^ifsc:/i, '').trim().toUpperCase());
          } else if (/^holder:/i.test(p)) {
            setBankHolder(p.replace(/^holder:/i, '').trim());
          } else if (!bankName) {
            setBankName(p);
          }
        }
      } else if (raw.toUpperCase().startsWith('WALLET:')) {
        setMethod('WALLET');
        const body = raw.slice(7).trim();
        const parts = body.split('|').map((p) => p.trim());
        if (parts[0]) setWalletProvider(parts[0]);
        const mob = parts.find((p) => /^mobile:/i.test(p));
        if (mob) setWalletPhone(mob.replace(/^mobile:/i, '').trim());
      } else {
        setMethod('UPI');
        const clean = raw.replace(/^upi:\s*/i, '').trim();
        const m = clean.match(/^([^\s(]+)(?:\s*\((.+)\))?$/);
        if (m) {
          setUpiId(m[1] || '');
          if (m[2]) setUpiName(m[2].trim());
        } else {
          setUpiId(clean);
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved('');
    setErr('');

    let summary = '';
    if (method === 'UPI') {
      const id = upiId.trim();
      if (!id || !id.includes('@')) {
        setErr('Please enter a valid UPI ID (for example: name@ybl).');
        return;
      }
      summary = upiName.trim() ? `UPI: ${id} (${upiName.trim()})` : `UPI: ${id}`;
    } else if (method === 'BANK') {
      const holder = bankHolder.trim();
      const bName = bankName.trim();
      const acc = bankAcc.replace(/\s+/g, '');
      const acc2 = bankAccConfirm.replace(/\s+/g, '');
      const ifsc = bankIfsc.trim().toUpperCase();
      if (!holder) {
        setErr('Please enter the account holder name.');
        return;
      }
      if (!bName) {
        setErr('Please enter the bank name.');
        return;
      }
      if (acc.length < 6) {
        setErr('Please enter a valid bank account number.');
        return;
      }
      if (acc !== acc2) {
        setErr('Account numbers do not match.');
        return;
      }
      if (ifsc.length < 6) {
        setErr('Please enter a valid IFSC code.');
        return;
      }
      summary = `BANK: ${bName} | A/C: ${acc} | IFSC: ${ifsc} | Holder: ${holder}`;
    } else {
      const phoneDigits = walletPhone.replace(/\D/g, '');
      if (phoneDigits.length < 10) {
        setErr('Please enter a valid 10-digit mobile number.');
        return;
      }
      summary = `WALLET: ${walletProvider} | Mobile: ${phoneDigits}`;
    }

    setSaving(true);
    try {
      await apiClient.put('/api/v1/riders/vehicle', {
        vehicle_type: vehicleType,
        make_model: makeModel.trim(),
        plate_number: plate.trim().toUpperCase(),
        payout_account_summary: summary,
      });
      setCurrentSummary(summary);
      setSaved(`${method === 'UPI' ? 'UPI ID' : method === 'BANK' ? 'Bank account' : 'Wallet payout'} saved successfully.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to save payout account.');
    } finally {
      setSaving(false);
    }
  };

  const methodOptions: Array<{ key: 'UPI' | 'BANK' | 'WALLET'; label: string; desc: string; icon: string }> = [
    { key: 'UPI', label: 'UPI', desc: 'Instant transfer', icon: 'qr_code_2' },
    { key: 'BANK', label: 'Bank Account', desc: 'Direct IMPS / NEFT', icon: 'account_balance' },
    { key: 'WALLET', label: 'Wallet', desc: 'PhonePe / Paytm', icon: 'account_balance_wallet' },
  ];

  return (
    <RiderShell availability={availability}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="w-9 h-9 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0 hover:border-brand-orange"
          aria-label="Back to Profile"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <div>
          <h1 className="font-headline text-xl font-bold text-brand-dark">Payout Account</h1>
          <p className="text-xs text-muted-text">Choose how you want to receive withdrawals from your earnings.</p>
        </div>
      </div>

      {currentSummary && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-3">
          <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px]">verified</span>
          </span>
          <div className="min-w-0">
            <div className="text-[10px] font-label font-bold uppercase text-emerald-700">Saved Payout Method</div>
            <div className="text-xs font-semibold text-emerald-900 truncate mt-0.5">{currentSummary}</div>
          </div>
        </div>
      )}

      <form onSubmit={save} className="flex flex-col gap-4">
        {/* Select Payout Method */}
        <section className="bg-surface border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-3">
          <div className="font-label text-xs font-bold uppercase tracking-wide text-muted-text">
            Select Payout Method
          </div>
          <div className="grid grid-cols-3 gap-2">
            {methodOptions.map((opt) => {
              const active = method === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setMethod(opt.key);
                    setSaved('');
                    setErr('');
                  }}
                  className={`flex flex-col items-center justify-center gap-1 py-3.5 px-2 rounded-xl border text-center transition-all ${
                    active
                      ? 'bg-brand-orange/10 border-brand-orange text-brand-orange shadow-sm'
                      : 'bg-surface-subtle border-brand-light text-brand-dark hover:border-brand-orange/50'
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px]">{opt.icon}</span>
                  <span className="font-label text-xs font-bold leading-tight">{opt.label}</span>
                  <span className={`text-[10px] leading-tight ${active ? 'text-brand-orange/80' : 'text-muted-text'}`}>
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Dynamic Method Form */}
        <section className="bg-surface border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-3.5">
          {method === 'UPI' && (
            <>
              <div className="flex items-center gap-2.5 pb-3 border-b border-brand-light">
                <span className="w-9 h-9 rounded-xl bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">qr_code_2</span>
                </span>
                <div>
                  <div className="font-headline text-sm font-bold text-brand-dark">UPI Details</div>
                  <div className="text-[11px] text-muted-text">GPay, PhonePe, Paytm, BHIM or any valid UPI handle.</div>
                </div>
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">UPI ID *</label>
                <input
                  placeholder="e.g. yourname@ybl"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">
                  Account Holder Name (Optional)
                </label>
                <input
                  placeholder="Name registered on your UPI"
                  value={upiName}
                  onChange={(e) => setUpiName(e.target.value)}
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                />
              </div>
            </>
          )}

          {method === 'BANK' && (
            <>
              <div className="flex items-center gap-2.5 pb-3 border-b border-brand-light">
                <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">account_balance</span>
                </span>
                <div>
                  <div className="font-headline text-sm font-bold text-brand-dark">Direct Bank Account Details</div>
                  <div className="text-[11px] text-muted-text">Double-check your account number and IFSC code.</div>
                </div>
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">
                  Account Holder Name *
                </label>
                <input
                  placeholder="Full name as per bank passbook"
                  value={bankHolder}
                  onChange={(e) => setBankHolder(e.target.value)}
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                />
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">Bank Name *</label>
                <input
                  placeholder="e.g. HDFC Bank, SBI, ICICI Bank"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">
                    Account Number *
                  </label>
                  <input
                    placeholder="Enter account number"
                    value={bankAcc}
                    onChange={(e) => setBankAcc(e.target.value)}
                    required
                    className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:border-brand-orange"
                  />
                </div>
                <div>
                  <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">
                    Confirm Account Number *
                  </label>
                  <input
                    placeholder="Re-enter account number"
                    value={bankAccConfirm}
                    onChange={(e) => setBankAccConfirm(e.target.value)}
                    required
                    className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:border-brand-orange"
                  />
                </div>
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">IFSC Code *</label>
                <input
                  placeholder="e.g. HDFC0001234"
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono uppercase text-brand-dark focus:outline-none focus:border-brand-orange"
                />
              </div>
            </>
          )}

          {method === 'WALLET' && (
            <>
              <div className="flex items-center gap-2.5 pb-3 border-b border-brand-light">
                <span className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
                </span>
                <div>
                  <div className="font-headline text-sm font-bold text-brand-dark">Mobile Wallet Details</div>
                  <div className="text-[11px] text-muted-text">Receive payouts directly to your linked wallet number.</div>
                </div>
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">Wallet Provider *</label>
                <select
                  value={walletProvider}
                  onChange={(e) => setWalletProvider(e.target.value)}
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark focus:outline-none focus:border-brand-orange"
                >
                  <option value="PhonePe">PhonePe</option>
                  <option value="Paytm">Paytm</option>
                  <option value="Google Pay">Google Pay</option>
                  <option value="Amazon Pay">Amazon Pay</option>
                </select>
              </div>
              <div>
                <label className="block font-label text-xs font-semibold text-brand-dark mb-1.5">
                  Registered Mobile Number *
                </label>
                <input
                  type="tel"
                  placeholder="10-digit mobile number"
                  value={walletPhone}
                  onChange={(e) => setWalletPhone(e.target.value)}
                  required
                  className="w-full rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark focus:outline-none focus:border-brand-orange"
                />
              </div>
            </>
          )}
        </section>

        {saved && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-label text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">check_circle</span>
            <span>{saved}</span>
          </div>
        )}
        {err && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-label text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>{err}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
        >
          {saving ? 'Saving...' : `Save ${method === 'UPI' ? 'UPI' : method === 'BANK' ? 'Bank Account' : 'Wallet'} Details`}
        </button>
      </form>
    </RiderShell>
  );
};

export const RiderEditProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [availability, setAvailability] = useState<Rider['availability']>();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  useEffect(() => {
    apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard').then((res) => {
      if (res.data?.rider) setAvailability(res.data.rider.availability);
    });
  }, []);

  const hasRealEmail = Boolean(user?.email && !user.email.endsWith('@decuise.rider'));

  const handleDeleteAccount = async () => {
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteErr('Please type DELETE to confirm permanent account deletion.');
      return;
    }
    setDeleting(true);
    setDeleteErr('');
    try {
      await apiClient.delete('/api/v1/auth/account');
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      setDeleteErr(
        error instanceof Error ? error.message : 'Unable to delete account right now. Please try again.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <RiderShell availability={availability}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="w-9 h-9 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0 hover:border-brand-orange"
          aria-label="Back to Profile"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <div>
          <h1 className="font-headline text-xl font-bold text-brand-dark">Edit Profile &amp; Account</h1>
          <p className="text-xs text-muted-text">View your verified delivery partner account details.</p>
        </div>
      </div>

      <section className="bg-surface border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-4">
        <div>
          <label className="block font-label text-[11px] uppercase font-bold text-muted-text mb-1">Full Name</label>
          <div className="rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-semibold text-brand-dark">
            {user?.full_name || '—'}
          </div>
        </div>
        <div>
          <label className="block font-label text-[11px] uppercase font-bold text-muted-text mb-1">Mobile Number</label>
          <div className="rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm font-mono text-brand-dark">
            {user?.phone || 'Not provided'}
          </div>
        </div>
        <div>
          <label className="block font-label text-[11px] uppercase font-bold text-muted-text mb-1">Partner Email</label>
          <div className="rounded-xl bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-sm text-brand-dark truncate">
            {hasRealEmail ? user?.email : 'Signed in with Mobile Number & Rider Code'}
          </div>
        </div>
        <div>
          <label className="block font-label text-[11px] uppercase font-bold text-muted-text mb-1">Account Status</label>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-label text-xs font-bold">
            <span className="material-symbols-outlined text-[15px]">verified</span>
            Verified Delivery Partner
          </span>
        </div>
        <p className="text-[11px] text-muted-text pt-2 border-t border-brand-light">
          To update your registered name or mobile number, contact DECuise Partner Support.
        </p>
      </section>

      {/* Danger Zone: Permanent Account Deletion */}
      <section className="bg-red-50/60 border border-red-200 rounded-2xl p-5 flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-red-100 text-red-600 inline-flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]">delete_forever</span>
          </span>
          <div>
            <h2 className="font-headline text-sm font-bold text-red-700">Delete Account Permanently</h2>
            <p className="text-xs text-red-700/80 mt-0.5 leading-relaxed">
              Permanently delete your rider partner account, saved vehicle details, payout account, and login access.
              This action cannot be undone.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmText('');
            setDeleteErr('');
            setShowDeleteModal(true);
          }}
          className="w-full py-2.5 rounded-full bg-red-600 text-white font-label text-xs font-bold shadow-sm hover:brightness-110 inline-flex items-center justify-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[17px]">delete_forever</span>
          <span>Delete Account Permanently</span>
        </button>
      </section>

      {/* Permanent Delete Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !deleting && setShowDeleteModal(false)}
        >
          <div
            className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-red-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-red-100 bg-red-50/70 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-red-700">
                <span className="material-symbols-outlined text-[20px]">warning</span>
                <span className="font-headline text-base font-bold">Confirm Permanent Deletion</span>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setShowDeleteModal(false)}
                className="w-8 h-8 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3.5">
              <p className="text-xs text-brand-dark leading-relaxed">
                Your rider account <strong>{user?.full_name}</strong> ({user?.phone}) will be permanently deleted, along
                with your vehicle info, payout account, and notification settings.
              </p>
              <p className="text-[11px] text-muted-text">
                Make sure you have completed any active deliveries and withdrawn your available balance first.
              </p>

              <div>
                <label className="block font-label text-xs font-bold text-brand-dark mb-1.5">
                  Type <span className="font-mono text-red-600">DELETE</span> to confirm
                </label>
                <input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="DELETE"
                  autoComplete="off"
                  className="w-full rounded-xl bg-surface-subtle border border-red-200 px-3.5 py-2.5 text-sm font-mono uppercase text-brand-dark focus:outline-none focus:border-red-500"
                />
              </div>

              {deleteErr && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-label">
                  {deleteErr}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setShowDeleteModal(false)}
                  className="px-5 py-2.5 rounded-full bg-surface-subtle border border-brand-light font-label text-xs font-bold text-brand-dark"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting || confirmText.trim().toUpperCase() !== 'DELETE'}
                  onClick={() => void handleDeleteAccount()}
                  className="flex-1 py-2.5 rounded-full bg-red-600 text-white font-label text-xs font-bold shadow-sm hover:brightness-110 disabled:opacity-50"
                >
                  {deleting ? 'Deleting...' : 'Yes, Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </RiderShell>
  );
};

export const RiderNotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [availability, setAvailability] = useState<Rider['availability']>();
  const [prefs, setPrefs] = useState({
    delivery_assignments: true,
    delivery_updates: true,
    earnings_updates: true,
    operational_alerts: true,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');

  useEffect(() => {
    apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard').then((res) => {
      if (res.data?.rider) setAvailability(res.data.rider.availability);
    });
    apiClient.get<{
      rider_assignments?: boolean;
      order_updates?: boolean;
      payment_updates?: boolean;
      promotional?: boolean;
    }>('/api/v1/notifications/preferences').then((res) => {
      if (!res.data) return;
      setPrefs((prev) => ({
        delivery_assignments: res.data?.rider_assignments ?? prev.delivery_assignments,
        delivery_updates: res.data?.order_updates ?? prev.delivery_updates,
        earnings_updates: res.data?.payment_updates ?? prev.earnings_updates,
        operational_alerts: res.data?.promotional ?? prev.operational_alerts,
      }));
    }).catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true);
    setSaved('');
    try {
      await apiClient.put('/api/v1/notifications/preferences', {
        rider_assignments: prefs.delivery_assignments,
        order_updates: prefs.delivery_updates,
        payment_updates: prefs.earnings_updates,
        promotional: prefs.operational_alerts,
      });
      setSaved('Notification preferences saved.');
    } finally {
      setSaving(false);
    }
  };

  const rows: Array<{ key: keyof typeof prefs; title: string; desc: string; icon: string }> = [
    { key: 'delivery_assignments', title: 'New Delivery Assignments', desc: 'Instant push alerts when a new order is assigned to you.', icon: 'two_wheeler' },
    { key: 'delivery_updates', title: 'Delivery & Cancellation Alerts', desc: 'Updates when an order is ready, modified, or cancelled.', icon: 'notifications_active' },
    { key: 'earnings_updates', title: 'Earnings & Payouts', desc: 'Notifications when earnings are credited or payouts completed.', icon: 'payments' },
    { key: 'operational_alerts', title: 'Platform Announcements', desc: 'Important rider tips, incentives & operational notices.', icon: 'campaign' },
  ];

  return (
    <RiderShell availability={availability}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="w-9 h-9 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0 hover:border-brand-orange"
          aria-label="Back to Profile"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <div>
          <h1 className="font-headline text-xl font-bold text-brand-dark">Notification Settings</h1>
          <p className="text-xs text-muted-text">Control which push notifications you receive on your device.</p>
        </div>
      </div>

      <section className="bg-surface border border-brand-light rounded-2xl shadow-sm overflow-hidden divide-y divide-brand-light">
        {rows.map((r) => {
          const enabled = prefs[r.key];
          return (
            <div key={r.key} className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-brand-orange/10 text-brand-orange inline-flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[19px]">{r.icon}</span>
                </span>
                <div className="min-w-0">
                  <div className="font-label text-sm font-semibold text-brand-dark">{r.title}</div>
                  <div className="font-body text-[11px] text-muted-text mt-0.5">{r.desc}</div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => setPrefs((p) => ({ ...p, [r.key]: !p[r.key] }))}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  enabled ? 'bg-emerald-500' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                    enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </section>

      {saved && (
        <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-label text-xs font-semibold">
          <span className="material-symbols-outlined text-[16px]">check_circle</span>
          <span>{saved}</span>
        </div>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={() => void save()}
        className="w-full py-3 rounded-full bg-brand-orange text-white font-label text-sm font-bold shadow-md hover:brightness-105 disabled:opacity-60"
      >
        {saving ? 'Saving...' : 'Save Preferences'}
      </button>
    </RiderShell>
  );
};

export const RiderSupportPage: React.FC = () => {
  const navigate = useNavigate();
  const [availability, setAvailability] = useState<Rider['availability']>();

  useEffect(() => {
    apiClient.get<RiderDashboardData>('/api/v1/riders/dashboard').then((res) => {
      if (res.data?.rider) setAvailability(res.data.rider.availability);
    });
  }, []);

  const faqs = [
    {
      q: 'What if a customer is not answering calls?',
      a: 'Use the green Call button on your active order card to reach the customer. If unreachable after multiple tries, contact Partner Support before cancelling.',
    },
    {
      q: 'When are my delivery earnings paid out?',
      a: 'Earnings are credited immediately after you confirm delivery. Submit a withdrawal request anytime from the Earnings tab to receive funds to your saved Payout Account.',
    },
    {
      q: 'Why am I not receiving new delivery requests?',
      a: 'Ensure your availability toggle is set to ONLINE, location/GPS permission is enabled, and push notifications are turned on in your phone settings.',
    },
  ];

  return (
    <RiderShell availability={availability}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="w-9 h-9 rounded-full bg-surface border border-brand-light inline-flex items-center justify-center text-brand-dark shrink-0 hover:border-brand-orange"
          aria-label="Back to Profile"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
        </button>
        <div>
          <h1 className="font-headline text-xl font-bold text-brand-dark">Help &amp; Support</h1>
          <p className="text-xs text-muted-text">Quick answers &amp; DECuise Rider Partner assistance.</p>
        </div>
      </div>

      <section className="bg-surface border border-brand-light rounded-2xl p-5 shadow-sm flex flex-col gap-3">
        <div className="font-headline text-sm font-bold text-brand-dark">Frequently Asked Questions</div>
        <div className="flex flex-col gap-2.5">
          {faqs.map((f) => (
            <details key={f.q} className="rounded-xl bg-surface-subtle border border-brand-light p-3.5">
              <summary className="cursor-pointer font-label text-xs font-bold text-brand-dark">{f.q}</summary>
              <p className="font-body text-xs text-muted-text mt-2 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="bg-surface border border-brand-light rounded-2xl p-5 shadow-sm flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="font-headline text-sm font-bold text-brand-dark">Need urgent help on a delivery?</div>
          <p className="text-xs text-muted-text mt-0.5">Email our rider support team at support@decuise.in</p>
        </div>
        <a
          href="mailto:support@decuise.in"
          className="px-4 py-2 rounded-full bg-brand-orange text-white font-label text-xs font-bold shadow-sm inline-flex items-center gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]">mail</span>
          <span>Email Support</span>
        </a>
      </section>
    </RiderShell>
  );
};
