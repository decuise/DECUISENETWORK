import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { isStrongPassword, isValidEmail } from '@decuise/validation';
import { useAuth } from '../context/AuthContext';
import { firebaseService } from '../lib/env';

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
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCardShell title="Welcome back" subtitle="Sign in to reorder favorites and track live deliveries.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
        <div>
          <label htmlFor="cust-email" className="block font-label text-label-md text-brand-dark mb-1.5">Email address</label>
          <input
            id="cust-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="cust-password" className="font-label text-label-md text-brand-dark">Password</label>
            <Link to="/forgot-password" className="font-label text-label-sm text-on-orange-tint hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="cust-password"
              type={showPwd ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full rounded-DEFAULT bg-surface-subtle border border-brand-light px-3.5 py-2.5 pr-10 text-body-md text-brand-dark focus:border-brand-dark focus:ring-0"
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

        {error && <p className="font-body text-body-sm text-error">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center px-6 py-3 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-lg hover:bg-orange-hover transition-colors mt-1 disabled:opacity-50"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <div className="relative flex items-center justify-center">
        <span className="border-t border-brand-light w-full"></span>
        <span className="bg-surface px-3 font-label text-label-sm text-muted-text shrink-0">or</span>
        <span className="border-t border-brand-light w-full"></span>
      </div>

      <button
        type="button"
        disabled={loading}
        onClick={() => void handleGoogle()}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark hover:bg-surface-subtle transition-colors disabled:opacity-50"
      >
        <span className="material-symbols-outlined text-[18px]">login</span>
        <span>Continue with Google</span>
      </button>

      <p className="font-body text-body-sm text-muted-text text-center">
        New to decuIse?{' '}
        <Link to="/register" className="font-label text-on-orange-tint hover:underline">
          Create an account
        </Link>
      </p>
    </AuthCardShell>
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) return setError('Full name is required.');
    if (!isValidEmail(email)) return setError('Enter a valid email address.');
    if (!isStrongPassword(password)) return setError('Password must be 8+ chars with letters and numbers.');
    setLoading(true);
    try {
      await register(fullName, email, phone, password);
      navigate('/verify-email');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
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
            setError(err instanceof Error ? err.message : 'Google Sign-In failed');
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
    </AuthCardShell>
  );
};

export const VerifyEmailPage: React.FC = () => {
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();

  return (
    <AuthCardShell title="Verify your email" subtitle="Check your inbox for a verification link to activate full ordering.">
      <div className="p-4 rounded-lg bg-orange-tint border border-brand-orange/30 flex items-start gap-3">
        <span className="material-symbols-outlined text-brand-orange text-[22px]">mark_email_unread</span>
        <p className="font-body text-body-sm text-on-orange-tint">
          We sent a verification link to your email address. Click the link, then return here to start ordering.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row gap-gutter-sm">
        <button
          type="button"
          onClick={async () => {
            if (firebaseService.isConfigured) await firebaseService.resendVerification();
            setSent(true);
          }}
          className="flex-1 px-4 py-2.5 rounded-full bg-surface border border-brand-light font-label text-label-md text-brand-dark hover:bg-surface-subtle transition-colors"
        >
          {sent ? 'Verification Sent' : 'Resend Email'}
        </button>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex-1 px-4 py-2.5 rounded-full bg-brand-orange text-on-brand-orange font-label text-label-md hover:bg-orange-hover transition-colors"
        >
          Continue to Home
        </button>
      </div>
    </AuthCardShell>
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
