import { lineNet } from "./amounts";
import { bagsText } from "./bags";
import { displayDate, money, percent, quantity, taxName } from "./format";
import { isGst, splitTax } from "./india";
import { KIND_LABEL, type Bill, type User } from "./types";

export function billTitle(bill: Bill, user: User): string {
  if (isGst(user.currency) && user.tax_number) {
    if (bill.kind === "sell") return bill.lines.some((line) => line.tax) ? "Tax invoice" : "Bill of supply";
    if (bill.kind === "return") return "Credit note";
  }
  return KIND_LABEL[bill.kind];
}

/** Tax lines for the bill: one for each rate, or CGST and SGST separately in India. */
export function taxRows(bill: Bill, currency: string): { label: string; tax: number }[] {
  const rates = new Map<number, { taxable: number; tax: number }>();
  for (const line of bill.lines) {
    if (!line.tax) continue;
    const sum = rates.get(line.tax_rate) ?? { taxable: 0, tax: 0 };
    sum.taxable += line.total - line.tax;
    sum.tax += line.tax;
    rates.set(line.tax_rate, sum);
  }
  const start = bill.tax_added ? "" : "Includes ";
  return [...rates]
    .sort((a, b) => a[0] - b[0])
    .flatMap(([rate, { taxable, tax }]) => {
      if (!isGst(currency)) return [{ label: `${start}${percent(rate)} ${taxName(currency)}`, tax }];
      const { cgst, sgst, igst } = splitTax(tax, Boolean(bill.state_code));
      const on = `on ${money(taxable, currency)}`;
      return igst
        ? [{ label: `${start}IGST ${percent(rate)} ${on}`, tax: igst }]
        : [
            { label: `${start}CGST ${percent(rate / 2)} ${on}`, tax: cgst },
            { label: `${start}SGST ${percent(rate / 2)} ${on}`, tax: sgst },
          ];
    });
}

export function whatsAppLink(bill: Bill, user: User): string {
  const cash = (value: number) => money(value, user.currency);
  const due = bill.total - bill.paid;
  const taxes = taxRows(bill, user.currency).map(({ label, tax }) => `${label}: ${cash(tax)}`);
  const text = [
    `*${user.shop_name}*`,
    ...(user.tax_number ? [`${isGst(user.currency) ? "GSTIN" : "Tax number"}: ${user.tax_number}`] : []),
    `${billTitle(bill, user)} no. ${bill.number}, ${displayDate(bill.date)}`,
    "",
    ...bill.lines.map(
      (line) =>
        `${line.product}: ${quantity(line.qty)} ${line.unit} x ${cash(line.price)}${line.discount ? ` less ${cash(line.discount)}` : ""} = ${cash(lineNet(line))}${line.bags && `\n${bagsText(line)}`}`,
    ),
    "",
    ...(bill.discount ? [`Discount: −${cash(bill.discount)}`] : []),
    ...(bill.tax_added ? taxes : []),
    `*Total: ${cash(bill.total)}*`,
    ...(bill.tax_added ? [] : taxes),
    ...(due > 0 && bill.kind !== "return" ? [`On credit: ${cash(due)}`] : []),
  ].join("\n");
  // Without a country code WhatsApp can't find the number, so let the person pick a chat.
  const phone = bill.party_phone.startsWith("+") ? bill.party_phone.replace(/\D/g, "") : "";
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
