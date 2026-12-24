// Money is stored as whole cents/paise and quantities as whole thousandths,
// so sums and stock checks never suffer floating point drift.

export const CURRENCIES = {
  AED: "UAE dirham",
  AUD: "Australian dollar",
  CAD: "Canadian dollar",
  EUR: "Euro",
  GBP: "British pound",
  INR: "Indian rupee",
  NGN: "Nigerian naira",
  PHP: "Philippine peso",
  SGD: "Singapore dollar",
  USD: "US dollar",
  ZAR: "South African rand",
} as const;

export function parseScaled(input: string, decimals: number): number | null {
  const match = /^(\d{1,9})(?:\.(\d+))?$/.exec(input.trim());
  if (!match) return null;
  const fraction = match[2] ?? "";
  if (fraction.length > decimals) return null;
  return Number(match[1] + fraction.padEnd(decimals, "0"));
}

export const parseMoney = (input: string) => parseScaled(input, 2);
export const parseQty = (input: string) => parseScaled(input, 3);

export function lineTotal(qty: number, price: number): number {
  return Math.round((qty * price) / 1000);
}

export function money(minor: number, currency: string): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
  }).format(minor / 100);
}

export function quantity(milli: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(milli / 1000);
}

/** Plain value for an <input>, e.g. 1250 -> "12.50" */
export const moneyInput = (minor: number) => (minor / 100).toFixed(2);
export const qtyInput = (milli: number) => String(milli / 1000);

/** Today as YYYY-MM-DD in the shop's own time zone. */
export function today(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function displayDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
