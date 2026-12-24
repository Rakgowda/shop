import { parseQty, qtyInput, quantity } from "./format.ts";

export const MAX_BAGS = 500;
const MAX_QTY = 999_999_999_999;

/** Reads "55" as one bag, and "50 x 10" as ten bags of 50. */
export function parseBags(input: string): number[] | null {
  const [weight, times, extra] = input.split(/[x×*]/i);
  const qty = parseQty(weight);
  const count = times === undefined ? 1 : /^\s*\d{1,4}\s*$/.test(times) ? Number(times) : 0;
  if (!qty || !count || count > MAX_BAGS || extra !== undefined) return null;
  return Array(count).fill(qty);
}

/** What's in the bags without the bags themselves, or null if one weighs no more than an empty bag. */
export function bagsQty(bags: number[], tare: number): number | null {
  if (bags.some((bag) => bag <= tare)) return null;
  const qty = bags.reduce((sum, bag) => sum + bag, 0) - tare * bags.length;
  return qty <= MAX_QTY ? qty : null;
}

export const packBags = (bags: number[]) => bags.join(" ");
export const unpackBags = (stored: string) => (stored ? stored.split(" ").map(Number) : []);
export const countBags = (count: number) => `${count} ${count === 1 ? "bag" : "bags"}`;

/** "55 + 53 + 50 × 10", with equal bags in a row grouped. */
export function bagWeights(bags: number[]): string {
  const groups: { bag: number; count: number }[] = [];
  for (const bag of bags) {
    const last = groups.at(-1);
    if (last?.bag === bag) last.count++;
    else groups.push({ bag, count: 1 });
  }
  return groups.map(({ bag, count }) => qtyInput(bag) + (count > 1 ? ` × ${count}` : "")).join(" + ");
}

/** The line printed on a bill, or "" if the item wasn't weighed bag by bag. */
export function bagsText({ bags, bag_tare, unit }: { bags: string; bag_tare: number; unit: string }): string {
  const weights = unpackBags(bags);
  if (!weights.length) return "";
  const text = `${countBags(weights.length)}: ${bagWeights(weights)} ${unit}`;
  return bag_tare ? `${text}, less ${quantity(bag_tare)} ${unit} for each empty bag` : text;
}
