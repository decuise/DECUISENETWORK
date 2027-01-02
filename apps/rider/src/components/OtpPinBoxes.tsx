import React, { useRef } from 'react';

interface OtpPinBoxesProps {
  value: string;
  onChange: (next: string) => void;
  accent?: 'orange' | 'emerald';
  ariaLabel?: string;
}

export const OtpPinBoxes: React.FC<OtpPinBoxesProps> = ({
  value,
  onChange,
  accent = 'orange',
  ariaLabel = '6-digit verification PIN',
}) => {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');
  const hasDuplicates = value.length === 6 && new Set(value).size !== 6;
  const isCompleteValid = value.length === 6 && !hasDuplicates;

  const focusBox = (idx: number) => {
    const clamped = Math.max(0, Math.min(5, idx));
    inputsRef.current[clamped]?.focus();
  };

  const handleChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const nextArr = [...digits];
      nextArr[idx] = '';
      onChange(nextArr.join(''));
      return;
    }
    const nextArr = [...digits];
    if (clean.length > 1) {
      // Handle paste or autofill into a box
      for (let k = 0; k < clean.length && idx + k < 6; k++) {
        nextArr[idx + k] = clean[k];
      }
      onChange(nextArr.join(''));
      focusBox(Math.min(5, idx + clean.length));
      return;
    }
    nextArr[idx] = clean;
    onChange(nextArr.join(''));
    if (idx < 5) focusBox(idx + 1);
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const nextArr = [...digits];
        nextArr[idx] = '';
        onChange(nextArr.join(''));
      } else if (idx > 0) {
        const nextArr = [...digits];
        nextArr[idx - 1] = '';
        onChange(nextArr.join(''));
        focusBox(idx - 1);
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      focusBox(idx - 1);
    } else if (e.key === 'ArrowRight' && idx < 5) {
      focusBox(idx + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    focusBox(Math.min(5, pasted.length));
  };

  const activeRing =
    accent === 'emerald'
      ? 'focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20'
      : 'focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/20';

  const filledBorder =
    hasDuplicates
      ? 'border-red-400 bg-red-50/40 text-red-700'
      : isCompleteValid
        ? 'border-emerald-500 bg-emerald-50/40 text-brand-dark'
        : accent === 'emerald'
          ? 'border-emerald-400/70 bg-white text-brand-dark'
          : 'border-brand-orange/60 bg-white text-brand-dark';

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-6 gap-2" role="group" aria-label={ariaLabel}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              inputsRef.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            value={d}
            placeholder="•"
            aria-label={`Digit ${i + 1}`}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={handlePaste}
            onFocus={(e) => e.currentTarget.select()}
            className={`w-full h-12 rounded-xl border-2 text-center font-mono text-xl font-extrabold outline-none transition-all placeholder:text-muted-text/40 ${
              d ? filledBorder : 'border-brand-light bg-white text-brand-dark'
            } ${activeRing}`}
          />
        ))}
      </div>
      {hasDuplicates && (
        <p className="text-[11px] text-red-600 font-medium">
          All 6 digits must be unique (no repeated digits).
        </p>
      )}
    </div>
  );
};
