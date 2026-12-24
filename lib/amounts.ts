import { lineTotal, parseMoney, parseScaled } from "./format.ts";

export type AmountLine = {
  qty: number;
  price: number;
  /** Money off this line, before any discount on the whole bill. */
  discount: number;
  /** Hundredths of a percent: 1800 is 18%. */
  rate: number;
};

export type TaxMode = {
  /** Prices were typed without tax, so it goes on top. */
  added: boolean;
  /** CGST and SGST must be equal, so work out half the tax and double it. */
  halves: boolean;
};

/** Reads "50" as money off and "10%" as a share of `base`. Null when it isn't valid. */
export function parseDiscount(input: string, base: number): number | null {
  const text = input.trim();
  if (!text) return 0;
  let discount: number | null;
  if (text.endsWith("%")) {
    const rate = parseScaled(text.slice(0, -1), 2);
    discount = rate === null ? null : Math.round((base * rate) / 10_000);
  } else discount = parseMoney(text);
  return discount === null || discount > base ? null : discount;
}

export const lineNet = (line: Omit<AmountLine, "rate">) =>
  lineTotal(line.qty, line.price) - line.discount;

function withTax(amount: number, rate: number, { added, halves }: TaxMode) {
  const parts = halves ? 2 : 1;
  const base = added ? 10_000 : 10_000 + rate;
  const tax = Math.round((amount * rate) / base / parts) * parts;
  return { total: added ? amount + tax : amount, tax };
}

/**
 * Totals for a bill. A discount on the whole bill is shared across its lines in
 * proportion, so tax and profit are right for each product. `total` includes tax.
 */
export function billAmounts(lines: AmountLine[], discount: number, mode: TaxMode) {
  const subtotal = lines.reduce((sum, line) => sum + lineNet(line), 0);
  let running = 0;
  let shared = 0;
  const amounts = lines.map((line) => {
    const net = lineNet(line);
    running += net;
    const upTo = subtotal ? Math.round((discount * running) / subtotal) : 0;
    const share = upTo - shared;
    shared = upTo;
    return withTax(net - share, line.rate, mode);
  });
  return {
    lines: amounts,
    subtotal,
    total: amounts.reduce((sum, line) => sum + line.total, 0),
    tax: amounts.reduce((sum, line) => sum + line.tax, 0),
  };
}
