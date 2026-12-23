// The currency prefilled for new items. Remembered per device after the first save so
// non-EUR users type "USD" or "CHF" only once; deployments can set VITE_DEFAULT_CURRENCY.

const KEY = 'plato:moneda';

const clean = (code: unknown) => {
  const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return /^[A-Z]{3}$/.test(c) ? c : '';
};

export function getDefaultCurrency(): string {
  let stored = '';
  try {
    stored = clean(localStorage.getItem(KEY));
  } catch {
    /* storage unavailable */
  }
  return stored || clean(import.meta.env?.VITE_DEFAULT_CURRENCY) || 'EUR';
}

export function rememberCurrency(code: string) {
  const c = clean(code);
  if (!c) return;
  try {
    localStorage.setItem(KEY, c);
  } catch {
    /* storage unavailable */
  }
}

const SYMBOLS: Record<string, string> = {
  EUR: '€',
  USD: '$',
  GBP: '£',
  JPY: '¥',
};

/** Compact display symbol (`EUR` → `€`, `USD` → `$`, others stay 3-letter). */
export function currencySymbol(code: string): string {
  const c = clean(code) || 'EUR';
  return SYMBOLS[c] ?? c;
}

/** Compact price label (e.g. `3.76 €`). */
export function formatPrice(amount: number, currency: string): string {
  return `${amount.toFixed(2).replace('.', ',')} ${currencySymbol(currency)}`;
}
