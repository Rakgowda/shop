import Link from "next/link";
import { countBags, unpackBags } from "@/lib/bags";
import { displayDate, money, quantity } from "@/lib/format";
import { KIND_LABEL, type Bill, type Kind } from "@/lib/types";

const SIGN: Record<Kind, string> = { sell: "+", buy: "−", return: "−", damage: "" };

export function BillList({ bills, currency }: { bills: Bill[]; currency: string }) {
  return (
    <ul className="entries">
      {bills.map((bill) => {
        const items = bill.lines.slice(0, 3).map((line) =>
          `${quantity(line.qty)} ${line.unit} ${line.product}${line.bags && ` (${countBags(unpackBags(line.bags).length)})`}`,
        );
        if (bill.lines.length > 3) items.push(`${bill.lines.length - 3} more`);
        const details = [bill.party, bill.note].filter(Boolean).join(", ");
        const due = bill.total - bill.paid;
        return (
          <li key={bill.id} className={bill.kind}>
            <span className="kind">{KIND_LABEL[bill.kind]}</span>
            <div className="what">
              <Link href={`/bills/${bill.id}`}>{items.join(", ")}</Link>
              {details && <small>{details}</small>}
            </div>
            <time dateTime={bill.date}>{displayDate(bill.date)}</time>
            <strong>
              {bill.kind !== "damage" && `${SIGN[bill.kind]}${money(bill.total, currency)}`}
              {due > 0 && <small>{money(due, currency)} {bill.kind === "return" ? "off balance" : "on credit"}</small>}
            </strong>
          </li>
        );
      })}
    </ul>
  );
}
