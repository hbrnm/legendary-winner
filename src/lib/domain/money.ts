export const CURRENCIES = ["RON", "EUR", "USD", "GBP", "MDL"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const CURRENCY_STORAGE_KEY = "camara-currency-v1";
export const CURRENCY_CHANGE_EVENT = "camara-currency-change";

const FORMATTERS = new Map<string, Intl.NumberFormat>();

function isCurrencyCode(value: string | null | undefined): value is CurrencyCode {
  return value === "RON" || value === "EUR" || value === "USD" || value === "GBP" || value === "MDL";
}

export function getActiveCurrency(): CurrencyCode {
  if (typeof window === "undefined") return "RON";
  try {
    const stored = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    return isCurrencyCode(stored) ? stored : "RON";
  } catch {
    return "RON";
  }
}

export function setActiveCurrency(currency: CurrencyCode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
  } catch {
    // Preferința rămâne neschimbată dacă stocarea locală nu este disponibilă.
  }
  window.dispatchEvent(new Event(CURRENCY_CHANGE_EVENT));
}

export function currencyUnitLabel(currency: CurrencyCode = getActiveCurrency(), locale: "ro" | "en" = "ro"): string {
  if (currency === "RON") return locale === "en" ? "RON" : "lei";
  return currency;
}

function getFormatter(currency: CurrencyCode): Intl.NumberFormat {
  const intlLocale = currency === "USD" || currency === "GBP" ? "en-US" : "ro-RO";
  const key = `${intlLocale}:${currency}`;
  let formatter = FORMATTERS.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocale, { style: "currency", currency });
    FORMATTERS.set(key, formatter);
  }
  return formatter;
}

/** Rotunjire la bani (2 zecimale), fără erorile de virgulă mobilă. */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function sumMoney(values: Iterable<number>): number {
  let cents = 0;
  for (const v of values) cents += Math.round(v * 100);
  return cents / 100;
}

export function formatRon(value: number | null | undefined, currency?: CurrencyCode): string {
  if (value == null || Number.isNaN(value)) return "—";
  return getFormatter(currency ?? getActiveCurrency()).format(value);
}

export const formatMoney = formatRon;

/** Citește o sumă scrisă de om: „12,50”, „12.5”, „12 lei”, „€12.50”. Întoarce null dacă nu e validă. */
export function parseMoney(input: string): number | null {
  const cleaned = input
    .trim()
    .replace(/^(?:€|\$|£)\s*/i, "")
    .replace(/\s*(?:lei|ron|eur|usd|gbp|mdl|€|\$|£)\s*$/i, "")
    .replace(/\s/g, "")
    .replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return roundMoney(Number(cleaned));
}
