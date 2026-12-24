import { displayDate, money, percent, quantity } from "./format";
import { KIND_LABEL, type Bill, type User } from "./types";

/** Tax inside the bill, grouped by rate. */
export function taxByRate(bill: Bill): [rate: number, tax: number][] {
  const rates = new Map<number, number>();
  for (const line of bill.lines)
    if (line.tax) rates.set(line.tax_rate, (rates.get(line.tax_rate) ?? 0) + line.tax);
  return [...rates].sort((a, b) => a[0] - b[0]);
}

export function whatsAppLink(bill: Bill, user: User): string {
  const cash = (value: number) => money(value, user.currency);
  const due = bill.total - bill.paid;
  const text = [
    `*${user.shop_name}*`,
    `${KIND_LABEL[bill.kind]} no. ${bill.number}, ${displayDate(bill.date)}`,
    "",
    ...bill.lines.map(
      (line) => `${line.product}: ${quantity(line.qty)} ${line.unit} x ${cash(line.price)} = ${cash(line.total)}`,
    ),
    "",
    `*Total: ${cash(bill.total)}*`,
    ...taxByRate(bill).map(([rate, tax]) => `Includes ${percent(rate)} tax: ${cash(tax)}`),
    ...(due > 0 && bill.kind === "sell" ? [`On credit: ${cash(due)}`] : []),
  ].join("\n");
  // Without a country code WhatsApp can't find the number, so let the person pick a chat.
  const phone = bill.party_phone.startsWith("+") ? bill.party_phone.replace(/\D/g, "") : "";
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
