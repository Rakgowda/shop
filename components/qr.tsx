import { create } from "qrcode";
import { money } from "@/lib/format";
import { upiLink } from "@/lib/india";
import type { User } from "@/lib/types";

export type Payee = Pick<User, "upi_id" | "shop_name" | "currency" | "tax_number">;

/** A code any UPI app can scan, with the amount already filled in. */
export function UpiCode({ payee, amount, note = "" }: { payee: Payee; amount: number; note?: string }) {
  const { modules } = create(upiLink(payee.upi_id, payee.shop_name, amount, note), { errorCorrectionLevel: "M" });
  let path = "";
  for (let y = 0; y < modules.size; y++)
    for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
  const text = `Scan to pay ${money(amount, payee.currency)} by UPI`;
  return (
    <figure className="upi">
      {/* Four blank squares on each side, which scanners need. */}
      <svg viewBox={`-4 -4 ${modules.size + 8} ${modules.size + 8}`} role="img" aria-label={text}>
        <path d={path} />
      </svg>
      <figcaption>{text}<small>{payee.upi_id}</small></figcaption>
    </figure>
  );
}
