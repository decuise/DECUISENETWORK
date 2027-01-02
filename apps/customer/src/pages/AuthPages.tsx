import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { isStrongPassword, isValidEmail } from '@decuise/validation';
import { AccountAlreadyExistsError, useAuth } from '../context/AuthContext';
import { apiClient, firebaseService } from '../lib/env';

const AccountExistsPopup: React.FC<{
  email?: string;
  message: string;
  onClose: () => void;
}> = ({ email, message, onClose }) => (
  <div
    className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
    onClick={onClose}
    role="dialog"
    aria-modal="true"
    aria-labelledby="account-exists-title"
  >
    <div
      className="bg-brand-white w-full max-w-sm rounded-3xl border border-brand-light shadow-2xl p-6 flex flex-col gap-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start gap-3">
        <span className="w-11 h-11 rounded-full bg-orange-tint text-brand-orange inline-flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[24px]">account_circle_off</span>
        </span>
        <div className="min-w-0">
          <h2 id="account-exists-title" className="font-headline text-base font-bold text-brand-dark">
            Account Already Created
          </h2>
          {email && (
            <p className="font-mono text-[11px] text-brand-dark font-semibold break-all mt-0.5">{email}</p>
          )}
          <p className="font-body text-xs text-muted-text mt-1.5 leading-relaxed">{message}</p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="px-5 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-xs font-bold transition-colors"
        >
          Use Another Email
        </button>
      </div>
    </div>
  </div>
);

function isAccountExistsMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes('already registered') ||
    lower.includes('already in use') ||
    lower.includes('email-already-in-use') ||
    lower.includes('one decuise portal') ||
    lower.includes('one portal')
  );
}

const AuthCardShell: React.FC<{ title: string; subtitle: string; children: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => (
  <div className="bg-surface-subtle text-on-surface font-body antialiased min-h-screen flex items-center justify-center p-gutter-md">
    <main className="w-full max-w-md bg-surface border border-brand-light rounded-xl p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-lg">
      <Link to="/" className="flex items-center gap-gutter-sm self-start">
        <img src="/decuise-logo.png" alt="decuIse" className="w-10 h-10 rounded-full object-cover shrink-0" />
        <span className="font-headline text-headline-sm text-brand-dark tracking-tight">decuIse</span>
      </Link>
      <div>
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-brand-dark">{title}</h1>
        <p className="font-body text-body-md text-muted-text mt-1 text-balance">{subtitle}</p>
      </div>
      {children}
    </main>
  </div>
);

export const LoginPage: React.FC = () => {
  const { user, login, loginWithGoogle, loginWithApple } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const getReturnTo = () => {
    const stateReturn = (location.state as { returnTo?: string } | null)?.returnTo;
    if (stateReturn && stateReturn.startsWith('/')) return stateReturn;
    try {
      const stored = sessionStorage.getItem('decuise_return_to');
      if (stored && stored.startsWith('/')) return stored;
    } catch {
      // ignore storage errors
    }
    return null;
  };
  const consumeReturnTo = (fallback: string) => {
    const target = getReturnTo();
    try {
      sessionStorage.removeItem('decuise_return_to');
    } catch {
      // ignore storage errors
    }
    return target || fallback;
  };
  const [mode, setMode] = useState<'main' | 'email'>('main');
  const [otpEmail, setOtpEmail] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [existsPopup, setExistsPopup] = useState<{ email?: string; message: string } | null>(null);

  // If user returns from native Google/Apple redirect sign-in, proceed automatically
  React.useEffect(() => {
    if (user) {
      navigate(consumeReturnTo('/onboarding/name'), { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    setLoading(true);
    try {
      await login(email, password);
      navigate(consumeReturnTo('/'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      if (err instanceof AccountAlreadyExistsError || isAccountExistsMessage(msg)) {
        setExistsPopup({ email: email.trim().toLowerCase(), message: msg });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const done = await loginWithGoogle();
      sessionStorage.removeItem('decuise_pending_email');
      sessionStorage.removeItem('decuise_pending_password');
      if (done) {
        navigate(consumeReturnTo('/onboarding/name'));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
      if (err instanceof AccountAlreadyExistsError || isAccountExistsMessage(msg)) {
        setExistsPopup({
          email: err instanceof AccountAlreadyExistsError ? err.email : undefined,
          message: msg,
        });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleApple = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const done = await loginWithApple();
      sessionStorage.removeItem('decuise_pending_email');
      sessionStorage.removeItem('decuise_pending_password');
      if (done) {
        navigate(consumeReturnTo('/onboarding/name'));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Apple Sign-In failed';
      if (err instanceof AccountAlreadyExistsError || isAccountExistsMessage(msg)) {
        setExistsPopup({
          email: err instanceof AccountAlreadyExistsError ? err.email : undefined,
          message: msg,
        });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailOtpContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const cleaned = otpEmail.trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
      return setError('Please enter a valid email address.');
    }
    setLoading(true);
    try {
      // 1. Check whether account already exists (and whether it belongs to the Customer portal)
      let exists = false;
      let roleMatch: boolean | undefined = undefined;
      let existingPortal: string | undefined = undefined;
      try {
        const res = await apiClient.post<{
          exists: boolean;
          role_match?: boolean;
          existing_portal?: string;
        }>('/api/v1/auth/check-email', { email: cleaned, expected_role: 'CUSTOMER' });
        exists = Boolean(res.data?.exists);
        roleMatch = res.data?.role_match;
        existingPortal = res.data?.existing_portal;
      } catch {
        exists = await firebaseService.checkEmailExists(cleaned);
      }

      if (exists && roleMatch === false) {
        setExistsPopup({
          email: cleaned,
          message: existingPortal
            ? `This email is already registered as a ${existingPortal} account. Each email can only be used on one DECuise portal. Please use a different email for Customer.`
            : 'This email is already registered on another DECuise portal. Please use a different email for Customer.',
        });
        return;
      }

      if (exists) {
        // Existing customer -> ask for password to sign in
        setEmail(cleaned);
        setPassword('');
        setInfo('Account found! Enter your password to continue.');
        setMode('email');
        return;
      }

      // 2. New user -> ALWAYS send Resend email OTP first, then verify OTP before setting password
      sessionStorage.setItem('decuise_pending_email', cleaned);
      try {
        await apiClient.post('/api/v1/auth/send-email-otp', { email: cleaned });
        navigate('/verify-email', { state: { email: cleaned } });
      } catch (otpErr) {
        const msg = otpErr instanceof Error ? otpErr.message : '';
        if (msg.toLowerCase().includes('not found') || msg.includes('404')) {
          setError('Email OTP service is not deployed on api.decuise.in yet. Please deploy backend/rust-api to enable Resend OTP emails.');
        } else {
          setError(msg || 'Unable to send OTP to this email. Please try again.');
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-subtle md:flex md:items-center md:justify-center md:p-8 font-body antialiased">
      <div className="min-h-screen md:min-h-0 md:w-full md:max-w-[920px] md:rounded-[28px] md:overflow-hidden md:shadow-xl md:border md:border-brand-light bg-brand-white flex flex-col md:grid md:grid-cols-2">
        {/* Hero Illustration (top on mobile, left panel on laptop/desktop) */}
        <div className="relative w-full h-[320px] sm:h-[360px] md:h-auto md:min-h-[540px] shrink-0 overflow-hidden bg-brand-white">
          <img
            src="/login-hero.jpg"
            alt="DeCuise — Good Food. On Time."
            className="w-full h-full object-cover object-center"
          />
        </div>

        {/* Sign-in Panel (overlapping bottom sheet on mobile, right panel on laptop/desktop) */}
        <main className="relative -mt-6 md:mt-0 flex-1 rounded-t-[28px] md:rounded-none bg-brand-white px-6 pt-6 pb-8 md:px-10 md:py-10 flex flex-col justify-center gap-5 shadow-[0_-4px_20px_rgba(36,35,31,0.06)] md:shadow-none">
          <h1 className="font-display text-[26px] leading-[32px] font-bold text-brand-orange tracking-tight">
            Welcome to Decuise
          </h1>

          {mode === 'main' ? (
            <>
              {/* Email Address OTP Form */}
              <form onSubmit={handleEmailOtpContinue} className="flex flex-col gap-3">
                <div>
                  <label htmlFor="cust-otp-email" className="block font-label text-label-md text-brand-dark mb-1.5">
                    Email Address
                  </label>
                  <div className="flex items-center rounded-xl bg-[#EFEFEF] border border-transparent focus-within:border-brand-orange px-3 py-2.5 transition-colors">
                    <span className="material-symbols-outlined text-[18px] text-muted-text mr-2.5 shrink-0" aria-hidden="true">
                      mail
                    </span>
                    <input
                      id="cust-otp-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="Enter your email address"
                      required
                      className="w-full bg-transparent border-0 p-0 text-body-md text-brand-dark placeholder:text-muted-text/70 focus:ring-0"
                    />
                  </div>
                </div>

                {error && <p className="font-body text-body-sm text-error">{error}</p>}
                {info && <p className="font-body text-body-sm text-brand-orange">{info}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-[#EFEA5A] hover:bg-[#E5DF46] active:scale-[0.99] text-brand-dark font-label text-[16px] font-bold transition-all disabled:opacity-60"
                >
                  {loading ? 'Sending OTP...' : 'Continue'}
                </button>
              </form>

              <div className="border-t border-brand-dark/15" />

              {/* Social / Mail Buttons */}
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleApple()}
                  className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-[#EFEFEF] hover:bg-[#E5E5E5] text-brand-dark font-label text-label-lg transition-colors disabled:opacity-50"
                >
                  <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                  </svg>
                  <span className="text-muted-text font-medium">{loading ? 'Connecting...' : 'Continue with Apple'}</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleGoogle()}
                  className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-[#EFEFEF] hover:bg-[#E5E5E5] text-brand-dark font-label text-label-lg transition-colors disabled:opacity-50"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                    <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                  </svg>
                  <span className="text-muted-text font-medium">{loading ? 'Connecting...' : 'Continue with Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfo('');
                    setMode('email');
                  }}
                  className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-[#EFEFEF] hover:bg-[#E5E5E5] text-brand-dark font-label text-label-lg transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px] text-brand-dark" aria-hidden="true">mail</span>
                  <span className="text-muted-text font-medium">Continue with Mail</span>
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfo('');
                  setMode('main');
                }}
                className="inline-flex items-center gap-1 self-start font-label text-label-md text-muted-text hover:text-brand-dark"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
                <span>Back</span>
              </button>

              <div>
                <label htmlFor="cust-email" className="block font-label text-label-md text-brand-dark mb-1.5">
                  Email address
                </label>
                <input
                  id="cust-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full rounded-xl bg-[#EFEFEF] border border-transparent focus:border-brand-orange px-3.5 py-2.5 text-body-md text-brand-dark focus:ring-0"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="cust-password" className="font-label text-label-md text-brand-dark">
                    Password
                  </label>
                  <Link to="/forgot-password" className="font-label text-label-sm text-brand-orange hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="cust-password"
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                    className="w-full rounded-xl bg-[#EFEFEF] border border-transparent focus:border-brand-orange px-3.5 py-2.5 pr-10 text-body-md text-brand-dark focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
                  >
                    <span className="material-symbols-outlined text-[20px]">{showPwd ? 'visibility_off' : 'visibility'}</span>
                  </button>
                </div>
              </div>

              {info && <p className="font-body text-body-sm text-brand-orange">{info}</p>}
              {error && <p className="font-body text-body-sm text-error">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-label text-[16px] font-bold transition-colors disabled:opacity-50 mt-1"
              >
                {loading ? 'Signing in...' : 'Sign in'}
              </button>

              <p className="font-body text-body-sm text-muted-text text-center pt-1">
                New to decuIse?{' '}
                <Link to="/register" className="font-label text-brand-orange hover:underline">
                  Create an account
                </Link>
              </p>
            </form>
          )}
        </main>
      </div>

      {existsPopup && (
        <AccountExistsPopup
          email={existsPopup.email}
          message={existsPopup.message}
          onClose={() => setExistsPopup(null)}
        />
      )}
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [existsPopup, setExistsPopup] = useState<{ email?: string; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) return setError('Full name is required.');
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    if (!isStrongPassword(password)) return setError('Password must be 8+ chars with letters and numbers.');
    setLoading(true);
    try {
      await register(fullName, email, phone, password);
      await apiClient.post('/api/v1/auth/send-email-otp', {}).catch(() => {});
      navigate('/verify-email');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      if (err instanceof AccountAlreadyExistsError || isAccountExistsMessage(msg)) {
        setExistsPopup({ email: email.trim().toLowerCase(), message: msg });
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell title="Create your account" subtitle="Join decuIse for fast, reliable local food delivery.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">Full name</label>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
          />
        </div>
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">Email address</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
          />
        </div>
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">Phone number</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
          />
        </div>
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
          />
        </div>
        {error && <p className="font-body text-body-sm text-error">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center px-6 py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover transition-colors disabled:opacity-50"
        >
          {loading ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <button
        type="button"
        disabled={loading}
        onClick={async () => {
          setError('');
          setLoading(true);
          try {
            await loginWithGoogle();
            navigate('/');
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
            if (err instanceof AccountAlreadyExistsError || isAccountExistsMessage(msg)) {
              setExistsPopup({
                email: err instanceof AccountAlreadyExistsError ? err.email : undefined,
                message: msg,
              });
            } else {
              setError(msg);
            }
          } finally {
            setLoading(false);
          }
        }}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark hover:bg-surface-subtle transition-colors disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-[18px]">login</span>
        <span>Sign up with Google</span>
      </button>
      <p className="font-body text-body-sm text-muted-text text-center">
        Already have an account?{' '}
        <Link to="/login" className="font-label text-on-orange-tint hover:underline">
          Sign in
        </Link>
      </p>
      {existsPopup && (
        <AccountExistsPopup
          email={existsPopup.email}
          message={existsPopup.message}
          onClose={() => setExistsPopup(null)}
        />
      )}
    </AuthCardShell>
  );
};

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const [name, domain] = parts;
  if (name.length <= 2) return `${name[0] || ''}***@${domain}`;
  return `${name.slice(0, 2)}***${name.slice(-1)}@${domain}`;
}

export const VerifyEmailPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as { email?: string } | null) || null;
  const activeEmail =
    routeState?.email || user?.email || sessionStorage.getItem('decuise_pending_email') || '';
  const OTP_LEN = 6;
  const [digits, setDigits] = useState<string[]>(Array(OTP_LEN).fill(''));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(30);
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  React.useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const code = digits.join('');
  const isComplete = code.length === OTP_LEN;

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    // Handle pasting multiple digits
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && idx + i < OTP_LEN; i += 1) {
        next[idx + i] = cleaned[i];
      }
      setDigits(next);
      const focusIdx = Math.min(idx + cleaned.length, OTP_LEN - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[idx] = cleaned;
      return next;
    });
    if (idx < OTP_LEN - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    if (!isComplete || verifying) return;
    setError('');
    setNotice('');
    setVerifying(true);
    try {
      await apiClient.post('/api/v1/auth/verify-email-otp', {
        email: activeEmail || undefined,
        code,
      });
      setNotice('Email verified successfully!');
      setTimeout(() => navigate('/onboarding/set-password'), 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired code.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setError('');
    setNotice('');
    setResending(true);
    try {
      await apiClient.post('/api/v1/auth/send-email-otp', {
        email: activeEmail || undefined,
      });
      setCooldown(30);
      setNotice('A new code has been sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend code right now.');
    } finally {
      setResending(false);
    }
  };

  const targetText = activeEmail ? maskEmail(activeEmail) : 'your email';
  const formattedTimer = `0:${String(cooldown).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-surface-subtle md:flex md:items-center md:justify-center md:p-6 font-body antialiased">
      <main className="min-h-screen md:min-h-[620px] md:w-full md:max-w-[430px] md:rounded-[28px] md:border md:border-brand-light md:shadow-xl bg-brand-white px-6 pt-10 pb-8 flex flex-col justify-between">
        {/* Top OTP Section */}
        <div className="flex flex-col gap-5">
          <h1 className="font-display text-[22px] leading-[30px] font-bold text-brand-dark tracking-tight">
            Enter 6-digit code sent via Email {targetText}
          </h1>

          {/* Individual OTP Digit Boxes */}
          <div className="grid grid-cols-6 gap-2.5 max-w-[340px]">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={OTP_LEN}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                aria-label={`OTP digit ${idx + 1}`}
                className="w-full aspect-square text-center font-display text-[22px] font-semibold text-brand-dark rounded-xl bg-[#EAEAEA] border-2 border-transparent focus:border-brand-orange focus:bg-brand-white focus:ring-0 transition-colors p-0"
              />
            ))}
          </div>

          {/* Resend Pill */}
          <div className="self-start">
            <button
              type="button"
              disabled={cooldown > 0 || resending}
              onClick={() => void handleResend()}
              className={`px-3.5 py-1.5 rounded-md font-label text-label-sm transition-colors ${
                cooldown > 0 || resending
                  ? 'bg-[#E5E5E5] text-muted-text cursor-not-allowed'
                  : 'bg-[#E5E5E5] hover:bg-[#DADADA] text-brand-dark cursor-pointer'
              }`}
            >
              {resending
                ? 'Sending code...'
                : cooldown > 0
                  ? `Resend code via Email in (${formattedTimer})`
                  : 'Resend code via Email'}
            </button>
          </div>

          {error && <p className="font-body text-body-sm text-error">{error}</p>}
          {notice && <p className="font-body text-body-sm text-success">{notice}</p>}
        </div>

        {/* Bottom Navigation Bar (Back Arrow + Next Button) */}
        <div className="flex items-center justify-between pt-6">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-muted-text hover:text-brand-dark hover:bg-surface-subtle transition-colors"
          >
            <span className="material-symbols-outlined text-[24px]">chevron_left</span>
          </button>

          <button
            type="button"
            disabled={!isComplete || verifying}
            onClick={() => void handleVerify()}
            className={`px-8 py-2.5 rounded-lg font-label text-label-lg transition-colors ${
              isComplete && !verifying
                ? 'bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-bold cursor-pointer'
                : 'bg-[#EAEAEA] text-muted-text cursor-not-allowed'
            }`}
          >
            {verifying ? 'Verifying...' : 'Next'}
          </button>
        </div>
      </main>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) return setError('Enter a valid email.');
    try {
      if (firebaseService.isConfigured) await firebaseService.sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email');
    }
  };

  return (
    <AuthCardShell title="Reset your password" subtitle="We will send a password reset link to your email.">
      {sent ? (
        <div className="flex flex-col gap-4">
          <p className="font-body text-body-md text-brand-dark">
            If an account exists for <strong>{email}</strong>, a reset link has been sent.
          </p>
          <Link to="/login" className="font-label text-label-md text-on-orange-tint hover:underline">
            Back to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
          <div>
            <label className="block font-label text-label-md text-brand-dark mb-1.5">Email address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
            />
          </div>
          {error && <p className="font-body text-body-sm text-error">{error}</p>}
          <button
            type="submit"
            className="w-full px-6 py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover transition-colors"
          >
            Send Reset Link
          </button>
        </form>
      )}
    </AuthCardShell>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStrongPassword(password)) return setError('Password must be 8+ chars with letters and numbers.');
    try {
      const code = params.get('oobCode') || '';
      if (firebaseService.isConfigured && code) await firebaseService.confirmReset(code, password);
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  return (
    <AuthCardShell title="Choose a new password" subtitle="Enter your new account password below.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div>
          <label className="block font-label text-label-md text-brand-dark mb-1.5">New Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
          />
        </div>
        {error && <p className="font-body text-body-sm text-error">{error}</p>}
        <button
          type="submit"
          className="w-full px-6 py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover transition-colors"
        >
          Update Password
        </button>
      </form>
    </AuthCardShell>
  );
};
