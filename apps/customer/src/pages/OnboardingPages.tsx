import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../lib/env';
import { isStrongPassword } from '@decuise/validation';
import { AccountAlreadyExistsError, useAuth } from '../context/AuthContext';
import { useLocationContext } from '../context/LocationContext';
import { DecuiseWritingAnimation } from '../components/DecuiseWritingAnimation';
import { AddressPickerMap, MiniMapPreview } from '../components/OsmMap';

type AddressTag = 'Home' | 'Office' | 'Other';

const OnboardingShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-surface-subtle md:flex md:items-center md:justify-center md:p-6 font-body antialiased">
    <main className="min-h-screen md:min-h-[640px] md:w-full md:max-w-[430px] md:rounded-[28px] md:border md:border-brand-light md:shadow-xl bg-brand-white px-6 pt-8 pb-8 flex flex-col justify-between">
      {children}
    </main>
  </div>
);

const AddressTagToggle: React.FC<{
  value: AddressTag;
  onChange: (v: AddressTag) => void;
}> = ({ value, onChange }) => {
  const options: Array<{ label: AddressTag; icon: string }> = [
    { label: 'Home', icon: 'home' },
    { label: 'Office', icon: 'work' },
    { label: 'Other', icon: 'near_me' },
  ];
  return (
    <div className="inline-flex items-center p-1 rounded-full bg-[#ECECEC] self-start">
      {options.map((opt) => {
        const active = value === opt.label;
        return (
          <button
            key={opt.label}
            type="button"
            onClick={() => onChange(opt.label)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-label text-label-md transition-all ${
              active
                ? 'bg-brand-white text-brand-orange shadow-sm'
                : 'text-brand-dark/80 hover:text-brand-dark'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {opt.icon}
            </span>
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export const OnboardingSetPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const pendingEmail = sessionStorage.getItem('decuise_pending_email') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = password.length >= 8 && confirmPassword.length >= 8;

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isStrongPassword(password)) {
      return setError('Password must be at least 8 characters and include letters and numbers.');
    }
    if (password !== confirmPassword) {
      return setError('Passwords do not match.');
    }
    sessionStorage.setItem('decuise_pending_password', password);
    navigate('/onboarding/name');
  };

  return (
    <OnboardingShell>
      <form onSubmit={handleNext} className="flex flex-col flex-1 justify-between">
        <div className="flex flex-col gap-4 pt-2">
          <div>
            <h1 className="font-display text-[22px] leading-[28px] font-bold text-brand-dark tracking-tight">
              Set your password
            </h1>
            <p className="font-body text-body-sm text-muted-text mt-1">
              {pendingEmail
                ? `Create a password for ${pendingEmail}.`
                : 'Create a strong password for your Decuise account.'}
            </p>
          </div>

          <div>
            <label htmlFor="onb-password" className="block font-label text-label-md text-brand-dark mb-1.5">
              Password<span className="text-error">*</span>
            </label>
            <div className="relative">
              <input
                id="onb-password"
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 chars (letters & numbers)"
                required
                className="w-full rounded-xl bg-[#EAEAEA] border border-transparent focus:border-brand-orange focus:bg-brand-white pl-4 pr-10 py-3 text-body-md text-brand-dark placeholder:text-muted-text focus:ring-0 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label="Toggle password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {showPwd ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="onb-confirm-password" className="block font-label text-label-md text-brand-dark mb-1.5">
              Confirm Password<span className="text-error">*</span>
            </label>
            <div className="relative">
              <input
                id="onb-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                required
                className="w-full rounded-xl bg-[#EAEAEA] border border-transparent focus:border-brand-orange focus:bg-brand-white pl-4 pr-10 py-3 text-body-md text-brand-dark placeholder:text-muted-text focus:ring-0 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label="Toggle confirm password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-text hover:text-brand-dark"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {showConfirm ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </div>

          {error && <p className="font-body text-body-sm text-error">{error}</p>}
        </div>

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
            type="submit"
            disabled={!canSubmit}
            className={`px-9 py-2.5 rounded-lg font-label text-label-lg transition-colors ${
              canSubmit
                ? 'bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-bold'
                : 'bg-[#EAEAEA] text-muted-text cursor-not-allowed'
            }`}
          >
            Next
          </button>
        </div>
      </form>
    </OnboardingShell>
  );
};

export const OnboardingNamePage: React.FC = () => {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const nameParts = (user?.full_name || '').trim().split(/\s+/);
  const [firstName, setFirstName] = useState(nameParts[0] || '');
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' '));
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [existsPopup, setExistsPopup] = useState<{ email?: string; message: string } | null>(null);

  const phoneDigits = phone.replace(/\D/g, '');
  const isValidPhone = phoneDigits.length >= 10;

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!firstName.trim()) {
      return setError('Please enter your first name.');
    }
    if (!isValidPhone) {
      return setError('Please enter a valid 10-digit mobile number.');
    }
    const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
    const cleanPhone = phone.trim();
    setSaving(true);
    try {
      const pendingEmail = sessionStorage.getItem('decuise_pending_email');
      const pendingPassword = sessionStorage.getItem('decuise_pending_password');

      if (!user && pendingEmail && pendingPassword) {
        await register(fullName, pendingEmail, cleanPhone, pendingPassword);
        sessionStorage.removeItem('decuise_pending_email');
        sessionStorage.removeItem('decuise_pending_password');
      } else if (user) {
        await apiClient.put('/api/v1/auth/profile', { full_name: fullName, phone: cleanPhone }).catch(() => {});
      }

      localStorage.setItem('decuise_customer_name', fullName);
      navigate('/onboarding/location');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create your account. Please try again.';
      const lower = msg.toLowerCase();
      if (
        err instanceof AccountAlreadyExistsError ||
        lower.includes('already registered') ||
        lower.includes('already in use') ||
        lower.includes('email-already-in-use') ||
        lower.includes('one portal')
      ) {
        setExistsPopup({
          email:
            (err instanceof AccountAlreadyExistsError ? err.email : undefined) ||
            sessionStorage.getItem('decuise_pending_email') ||
            undefined,
          message: msg,
        });
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingShell>
      <form onSubmit={handleNext} className="flex flex-col flex-1 justify-between">
        <div className="flex flex-col gap-5 pt-2">
          <div>
            <label htmlFor="onb-first-name" className="block font-label text-label-lg text-brand-dark mb-1.5">
              Enter your first name<span className="text-error">*</span>
            </label>
            <input
              id="onb-first-name"
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First name"
              required
              className="w-full rounded-xl bg-[#EAEAEA] border border-transparent focus:border-brand-orange focus:bg-brand-white px-4 py-3 text-body-md font-medium text-brand-dark placeholder:text-muted-text focus:ring-0 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="onb-last-name" className="block font-label text-label-lg text-brand-dark mb-1.5">
              Enter your second name
            </label>
            <input
              id="onb-last-name"
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Second name"
              className="w-full rounded-xl bg-[#EAEAEA] border border-transparent focus:border-brand-orange focus:bg-brand-white px-4 py-3 text-body-md font-medium text-brand-dark placeholder:text-muted-text focus:ring-0 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="onb-phone" className="block font-label text-label-lg text-brand-dark mb-1.5">
              Enter your mobile number<span className="text-error">*</span>
            </label>
            <input
              id="onb-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              required
              className="w-full rounded-xl bg-[#EAEAEA] border border-transparent focus:border-brand-orange focus:bg-brand-white px-4 py-3 text-body-md font-medium text-brand-dark placeholder:text-muted-text focus:ring-0 transition-colors"
            />
          </div>

          {error && <p className="font-body text-body-sm text-error">{error}</p>}
        </div>

        <div className="flex justify-end pt-6">
          <button
            type="submit"
            disabled={!firstName.trim() || !isValidPhone || saving}
            className={`px-9 py-2.5 rounded-lg font-label text-label-lg transition-colors ${
              firstName.trim() && isValidPhone && !saving
                ? 'bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-bold'
                : 'bg-[#EAEAEA] text-muted-text cursor-not-allowed'
            }`}
          >
            {saving ? 'Saving...' : 'Next'}
          </button>
        </div>
      </form>
      {existsPopup && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setExistsPopup(null)}
          role="dialog"
          aria-modal="true"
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
                <h2 className="font-headline text-base font-bold text-brand-dark">Account Already Created</h2>
                {existsPopup.email && (
                  <p className="font-mono text-[11px] font-semibold text-brand-dark break-all mt-0.5">
                    {existsPopup.email}
                  </p>
                )}
                <p className="font-body text-xs text-muted-text mt-1.5 leading-relaxed">{existsPopup.message}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setExistsPopup(null);
                  navigate('/login', { replace: true });
                }}
                className="px-5 py-2.5 rounded-full bg-brand-orange hover:bg-orange-hover text-white font-label text-xs font-bold transition-colors"
              >
                Back to Sign In
              </button>
            </div>
          </div>
        </div>
      )}
    </OnboardingShell>
  );
};

export const OnboardingLocationPage: React.FC = () => {
  const navigate = useNavigate();
  const { enableLocationAccess, detecting, locationError } = useLocationContext();

  const handleUseCurrent = async () => {
    const loc = await enableLocationAccess();
    if (loc) {
      navigate('/onboarding/confirm-address');
    }
  };

  return (
    <OnboardingShell>
      <div className="flex-1 flex flex-col items-center justify-center gap-8 px-2">
        {/* Map Pin Illustration */}
        <svg viewBox="0 0 220 150" className="w-52 h-auto" aria-hidden="true">
          {/* Folded map base */}
          <path d="M18 118 L34 74 L84 68 L136 74 L186 68 L202 118 L142 128 L78 122 Z" fill="#F3EEFA" />
          <path d="M34 74 L84 68 L78 122 L18 118 Z" fill="#EDE5F7" />
          <path d="M84 68 L136 74 L142 128 L78 122 Z" fill="#F8F5FD" />
          <path d="M136 74 L186 68 L202 118 L142 128 Z" fill="#EFE8F9" />
          {/* Roads */}
          <path d="M26 102 L195 92" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
          <path d="M98 70 L108 126" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <path d="M150 72 L162 124" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
          {/* Pulse rings */}
          <ellipse cx="110" cy="92" rx="34" ry="12" fill="#6D4AA6" fillOpacity="0.16" />
          <ellipse cx="110" cy="92" rx="18" ry="6.5" fill="#6D4AA6" fillOpacity="0.28" />
          {/* Sparkle rays */}
          <path d="M136 30 L146 20" stroke="#F4C400" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M144 42 L156 38" stroke="#F4C400" strokeWidth="4.5" strokeLinecap="round" />
          {/* Pin body */}
          <path
            d="M110 22 C93.5 22 80 35.4 80 52 C80 73.5 110 92 110 92 C110 92 140 73.5 140 52 C140 35.4 126.5 22 110 22 Z"
            fill="#6D08A6"
          />
          <circle cx="110" cy="51" r="11.5" fill="#FFFFFF" />
        </svg>

        <div className="w-full max-w-[290px] flex flex-col gap-3">
          <button
            type="button"
            disabled={detecting}
            onClick={() => void handleUseCurrent()}
            className="w-full py-3 rounded-lg bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-label text-label-lg font-bold transition-colors disabled:opacity-60"
          >
            {detecting ? 'Detecting location...' : 'Use my current Location'}
          </button>

          <button
            type="button"
            onClick={() => navigate('/onboarding/manual-address')}
            className="w-full py-3 rounded-lg bg-[#EAEAEA] hover:bg-[#DFDFDF] text-brand-dark font-label text-label-lg transition-colors"
          >
            Enter location Manually
          </button>

          {locationError && (
            <p className="font-body text-body-sm text-error text-center pt-1">{locationError}</p>
          )}
        </div>
      </div>

      <div className="flex justify-start pt-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-muted-text hover:text-brand-dark hover:bg-surface-subtle transition-colors"
        >
          <span className="material-symbols-outlined text-[24px]">chevron_left</span>
        </button>
      </div>
    </OnboardingShell>
  );
};

export const OnboardingConfirmAddressPage: React.FC = () => {
  const { user } = useAuth();
  const { detected, setManualLocation } = useLocationContext();
  const navigate = useNavigate();
  const [tag, setTag] = useState<AddressTag>('Other');
  const [lat, setLat] = useState<number>(detected?.latitude || 16.5449);
  const [lng, setLng] = useState<number>(detected?.longitude || 81.5212);
  const [city, setCity] = useState<string>(detected?.city || '');
  const [stateVal, setStateVal] = useState<string>(detected?.state || '');
  const [postalCode, setPostalCode] = useState<string>(detected?.postal_code || '');
  const [country, setCountry] = useState<string>(detected?.country || 'IN');
  const [addressText, setAddressText] = useState(() => {
    if (!detected) return '';
    return [detected.line1, detected.city, detected.state, detected.postal_code].filter(Boolean).join(', ');
  });
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handlePinMove = async (nextLat: number, nextLng: number) => {
    setLat(nextLat);
    setLng(nextLng);
    setConfirmed(false);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${nextLat}&lon=${nextLng}`
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          display_name?: string;
          address?: {
            house_number?: string;
            road?: string;
            neighbourhood?: string;
            suburb?: string;
            city?: string;
            town?: string;
            village?: string;
            state?: string;
            postcode?: string;
            country_code?: string;
          };
        };
        const a = data.address || {};
        const line = [a.house_number, a.road].filter(Boolean).join(' ') || a.neighbourhood || a.suburb || '';
        const nextCity = a.city || a.town || a.village || '';
        const nextState = a.state || '';
        const nextPostal = a.postcode || '';
        const formatted = [line, nextCity, nextState, nextPostal].filter(Boolean).join(', ') || data.display_name || '';
        if (formatted) setAddressText(formatted);
        if (nextCity) setCity(nextCity);
        if (nextState) setStateVal(nextState);
        if (nextPostal) setPostalCode(nextPostal);
        if (a.country_code) setCountry(a.country_code.toUpperCase());
      }
    } catch {
      // Keep previous address text if reverse geocode fails
    }
  };

  const handleConfirm = async () => {
    setError('');
    if (!addressText.trim()) {
      return setError('Please enter or confirm your address.');
    }
    setSaving(true);
    try {
      const nextLoc = {
        label: addressText.trim(),
        line1: addressText.trim(),
        city: city || detected?.city || '',
        state: stateVal || detected?.state || '',
        postal_code: postalCode || detected?.postal_code || '',
        country: country || detected?.country || 'IN',
        latitude: lat,
        longitude: lng,
      };
      setManualLocation(nextLoc);

      if (user) {
        await apiClient
          .post('/api/v1/customers/addresses', {
            label: tag,
            address_line1: nextLoc.line1,
            city: nextLoc.city || 'Local',
            state: nextLoc.state,
            postal_code: nextLoc.postal_code,
            country: nextLoc.country,
            latitude: nextLoc.latitude,
            longitude: nextLoc.longitude,
            is_default: true,
          })
          .catch(() => {});
      }
      setConfirmed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingShell>
      <div className="flex flex-col gap-3.5 pt-2">
        <span className="font-label text-label-md text-brand-dark">Save Address as</span>

        <AddressTagToggle value={tag} onChange={setTag} />

        <div className="flex flex-col gap-1">
          <AddressPickerMap latitude={lat} longitude={lng} onChange={(la, ln) => void handlePinMove(la, ln)} />
          <span className="font-body text-[11px] text-muted-text">
            Drag the pin or tap on the map to adjust your exact delivery spot.
          </span>
        </div>

        <textarea
          rows={3}
          value={addressText}
          onChange={(e) => {
            setAddressText(e.target.value);
            setConfirmed(false);
          }}
          placeholder="Detected address will appear here..."
          className="w-full rounded-xl bg-[#EAEAEA] border border-transparent focus:border-brand-orange focus:bg-brand-white px-4 py-3 text-body-md text-brand-dark placeholder:text-muted-text focus:ring-0 resize-none"
        />

        {error && <p className="font-body text-body-sm text-error">{error}</p>}
        {confirmed && <p className="font-body text-body-sm text-success">Location confirmed!</p>}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleConfirm()}
          className="self-start px-6 py-2.5 rounded-lg bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-label text-label-md font-bold transition-colors disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Confirm Location'}
        </button>
      </div>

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
          onClick={async () => {
            if (!confirmed && addressText.trim()) {
              await handleConfirm();
            }
            navigate('/onboarding/welcome');
          }}
          className="px-9 py-2.5 rounded-lg bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-label text-label-lg font-bold transition-colors"
        >
          Next
        </button>
      </div>
    </OnboardingShell>
  );
};

export const OnboardingManualAddressPage: React.FC = () => {
  const { user } = useAuth();
  const { detected, setManualLocation } = useLocationContext();
  const navigate = useNavigate();
  const [tag, setTag] = useState<AddressTag>('Other');
  const [houseNo, setHouseNo] = useState('');
  const [floorNo, setFloorNo] = useState('');
  const [buildingStreet, setBuildingStreet] = useState(detected?.line1 || '');
  const [areaLocality, setAreaLocality] = useState(
    detected ? [detected.city, detected.state, detected.postal_code].filter(Boolean).join(', ') : ''
  );
  const [instructions, setInstructions] = useState('');
  const [photoName, setPhotoName] = useState('');
  const [useAccount, setUseAccount] = useState(false);
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleUseAccount = (checked: boolean) => {
    setUseAccount(checked);
    if (checked) {
      setReceiverName(user?.full_name || localStorage.getItem('decuise_customer_name') || '');
      setReceiverPhone(user?.phone || '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!houseNo.trim() || !floorNo.trim()) {
      return setError('House/Flat Number and Floor Number are required.');
    }
    const line1 = [houseNo.trim(), floorNo.trim(), buildingStreet.trim()].filter(Boolean).join(', ');
    const fullLabel = `${line1}${areaLocality.trim() ? `, ${areaLocality.trim()}` : ''}`;
    const finalTag = tag === 'Other' && customLabel.trim() ? customLabel.trim() : tag;

    setSaving(true);
    try {
      setManualLocation({
        label: fullLabel,
        line1,
        city: detected?.city || areaLocality.trim().split(',')[0] || '',
        state: detected?.state || '',
        postal_code: detected?.postal_code || '',
        country: detected?.country || 'IN',
        latitude: detected?.latitude || 0,
        longitude: detected?.longitude || 0,
      });

      if (user) {
        await apiClient
          .post('/api/v1/customers/addresses', {
            label: finalTag,
            address_line1: line1,
            address_line2: areaLocality.trim(),
            city: detected?.city || areaLocality.trim().split(',')[0] || 'Local',
            state: detected?.state || '',
            postal_code: detected?.postal_code || '',
            country: detected?.country || 'IN',
            delivery_instructions: instructions.trim(),
            latitude: detected?.latitude || 0,
            longitude: detected?.longitude || 0,
            is_default: true,
          })
          .catch(() => {});
      }
      navigate('/onboarding/welcome');
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingShell>
      <form onSubmit={handleSave} className="flex flex-col flex-1 justify-between gap-5">
        <div className="flex flex-col gap-3.5 pt-1">
          <span className="font-label text-label-md text-brand-dark">Save Address as</span>
          <AddressTagToggle value={tag} onChange={setTag} />

          <input
            type="text"
            value={houseNo}
            onChange={(e) => setHouseNo(e.target.value)}
            placeholder="House/Flat Number*"
            required
            className="w-full rounded-xl bg-brand-white border border-brand-dark/20 focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
          />
          <input
            type="text"
            value={floorNo}
            onChange={(e) => setFloorNo(e.target.value)}
            placeholder="Floor Number*"
            required
            className="w-full rounded-xl bg-brand-white border border-brand-dark/20 focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
          />
          <input
            type="text"
            value={buildingStreet}
            onChange={(e) => setBuildingStreet(e.target.value)}
            placeholder="Building/Street (recommended)"
            className="w-full rounded-xl bg-brand-white border border-brand-dark/20 focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
          />

          <div>
            <label className="block font-label text-[11px] text-muted-text mb-1">Area/Locality</label>
            <div className="flex items-stretch gap-2.5">
              <textarea
                rows={2}
                value={areaLocality}
                onChange={(e) => setAreaLocality(e.target.value)}
                placeholder="Area, City, State, Pincode"
                className="flex-1 rounded-xl bg-brand-white border border-brand-dark/20 focus:border-brand-orange px-3.5 py-2 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0 resize-none"
              />
              <MiniMapPreview
                latitude={detected?.latitude || 0}
                longitude={detected?.longitude || 0}
                onClick={() => navigate('/onboarding/confirm-address')}
              />
            </div>
          </div>

          <div className="pt-1">
            <span className="block font-label text-label-md text-brand-dark mb-2">
              Photos and Instructions (Recommended)
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="cursor-pointer rounded-xl bg-[#EAEAEA] hover:bg-[#E0E0E0] p-3 flex flex-col items-center justify-center gap-1 text-center min-h-[82px] transition-colors">
                <span className="material-symbols-outlined text-[22px] text-brand-dark">photo_camera</span>
                <span className="font-label text-[10px] leading-tight text-brand-dark/80 truncate max-w-full">
                  {photoName || 'Upload Image of Building/Area'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => setPhotoName(e.target.files?.[0]?.name || '')}
                />
              </label>

              <textarea
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Add instructions"
                className="rounded-xl bg-[#EAEAEA] border border-transparent focus:border-brand-orange px-3 py-2 text-[12px] text-brand-dark placeholder:text-muted-text focus:ring-0 resize-none"
              />
            </div>
          </div>

          <div className="pt-1 flex flex-col gap-2.5">
            <span className="font-label text-label-md text-brand-dark">Receiver Instructions</span>
            <label className="inline-flex items-center gap-2 font-body text-[12px] text-muted-text cursor-pointer self-start">
              <input
                type="checkbox"
                checked={useAccount}
                onChange={(e) => toggleUseAccount(e.target.checked)}
                className="rounded border-brand-light text-brand-orange focus:ring-brand-orange"
              />
              Use from account
            </label>
            <input
              type="text"
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              placeholder="Receiver Name"
              className="w-full rounded-xl bg-brand-white border border-brand-dark/20 focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
            />
            <div className="relative">
              <input
                type="tel"
                value={receiverPhone}
                onChange={(e) => setReceiverPhone(e.target.value)}
                placeholder="Receiver Number"
                className="w-full rounded-xl bg-brand-white border border-brand-dark/20 focus:border-brand-orange pl-3.5 pr-10 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
              />
              <span
                className="material-symbols-outlined text-[20px] text-brand-dark absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                contacts
              </span>
            </div>
            {tag === 'Other' && (
              <input
                type="text"
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                placeholder="Save Address as (e.g. Friend's Home)"
                className="w-full rounded-xl bg-brand-white border border-brand-dark/20 focus:border-brand-orange px-3.5 py-2.5 text-body-sm text-brand-dark placeholder:text-muted-text focus:ring-0"
              />
            )}
          </div>

          {error && <p className="font-body text-body-sm text-error">{error}</p>}
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="inline-flex items-center justify-center w-10 h-10 -ml-2 rounded-full text-muted-text hover:text-brand-dark hover:bg-surface-subtle transition-colors"
          >
            <span className="material-symbols-outlined text-[24px]">chevron_left</span>
          </button>

          <button
            type="submit"
            disabled={saving}
            className="px-9 py-2.5 rounded-lg bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-label text-label-lg font-bold transition-colors disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Next'}
          </button>
        </div>
      </form>
    </OnboardingShell>
  );
};

export const OnboardingWelcomePage: React.FC = () => {
  const navigate = useNavigate();

  React.useEffect(() => {
    const timer = setTimeout(() => {
      navigate('/', { replace: true });
    }, 2800);
    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div className="min-h-screen bg-surface-subtle md:flex md:items-center md:justify-center md:p-6 font-body antialiased">
      <main className="min-h-screen md:min-h-[640px] md:w-full md:max-w-[430px] md:rounded-[28px] md:border md:border-brand-light md:shadow-xl bg-brand-white px-6 py-10 flex flex-col items-center justify-between">
        <div className="h-4" />

        <DecuiseWritingAnimation showWelcome />

        <button
          type="button"
          onClick={() => navigate('/', { replace: true })}
          className="decuise-fade-up-late w-full max-w-[260px] py-3 rounded-xl bg-[#EFEA5A] hover:bg-[#E5DF46] text-brand-dark font-label text-label-lg font-bold transition-colors"
        >
          Start Ordering
        </button>
      </main>
    </div>
  );
};
