import Link from "next/link";
import { countBags, unpackBags } from "@/lib/bags";
import { addDays, displayDate, money, quantity } from "@/lib/format";
import { KIND_LABEL, type Bill, type Kind } from "@/lib/types";

const SIGN: Record<Kind, string> = { sell: "+", buy: "−", return: "−", damage: "" };

/** Entries under a heading for each day, newest first as they arrive. */
export function BillList({ bills, currency, today }: { bills: Bill[]; currency: string; today: string }) {
  const yesterday = addDays(today, -1);
  return (
    <div className="entries">
      {[...Map.groupBy(bills, (bill) => bill.date)].map(([date, entries]) => (
        <section key={date}>
          <h3><time dateTime={date}>{date === today ? "Today" : date === yesterday ? "Yesterday" : displayDate(date)}</time></h3>
          <Entries bills={entries} currency={currency} />
        </section>
      ))}
    </div>
  );
}

function Entries({ bills, currency }: { bills: Bill[]; currency: string }) {
  return (
    <ul>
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
