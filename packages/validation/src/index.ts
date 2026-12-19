export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s\-()]{7,20}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  return PHONE_RE.test(phone.trim());
}

export function isStrongPassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /[0-9]/.test(password);
}

export function formatMoney(minorUnits: number, currency = 'INR'): string {
  const amount = minorUnits / 100;
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return currency === 'INR' ? `₹${amount.toFixed(2)}` : `$${amount.toFixed(2)}`;
  }
}

export function validateRequiredFields(
  fields: Record<string, string | number | null | undefined>
): ValidationResult {
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === null || value === undefined || String(value).trim() === '') {
      errors[key] = 'This field is required';
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateImageUpload(
  file: File,
  maxBytes = 5 * 1024 * 1024
): { valid: boolean; error?: string } {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    return { valid: false, error: 'Only JPEG, PNG, and WebP images are allowed.' };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `File size exceeds ${(maxBytes / (1024 * 1024)).toFixed(1)} MB limit.`,
    };
  }
  return { valid: true };
}

export function validateDocumentUpload(
  file: File,
  maxBytes = 10 * 1024 * 1024
): { valid: boolean; error?: string } {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(file.type)) {
    return { valid: false, error: 'Only PDF, JPEG, PNG, and WebP files are allowed.' };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `Document size exceeds ${(maxBytes / (1024 * 1024)).toFixed(1)} MB limit.`,
    };
  }
  return { valid: true };
}
