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

/** The tax already inside a tax-inclusive total. Rate is in hundredths of a percent. */
export const taxWithin = (total: number, rate: number) =>
  Math.round((total * rate) / (10_000 + rate));

/**
 * What one line comes to. `total` always includes tax: `added` says whether the
 * price was typed without it, so it goes on top, or already has it inside.
 */
export function lineAmounts(qty: number, price: number, rate: number, added: boolean) {
  const amount = lineTotal(qty, price);
  if (!added) return { total: amount, tax: taxWithin(amount, rate) };
  const tax = Math.round((amount * rate) / 10_000);
  return { total: amount + tax, tax };
}

export const taxName = (currency: string) => (currency === "INR" ? "GST" : "tax");

export const percent = (rate: number) => `${rate / 100}%`;

export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** First day of the month that is `offset` months away from `date`. */
export function monthStart(date: string, offset = 0): string {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
}

export const GROUPS = ["day", "week", "month"] as const;
export type Group = (typeof GROUPS)[number];

/** First day of the day, Monday-based week or month that `date` falls in. */
export function bucketOf(date: string, group: Group): string {
  if (group === "day") return date;
  if (group === "month") return monthStart(date);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

export function bucketsBetween(from: string, to: string, group: Group): string[] {
  const buckets: string[] = [];
  let current = bucketOf(from, group);
  while (current <= to) {
    buckets.push(current);
    current = group === "month" ? monthStart(current, 1) : addDays(current, group === "week" ? 7 : 1);
  }
  return buckets;
}
