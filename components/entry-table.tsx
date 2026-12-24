import Link from "next/link";
import { deleteEntry } from "@/lib/actions";
import { displayDate, lineTotal, money, quantity } from "@/lib/format";
import type { Entry } from "@/lib/queries";
import { DeleteButton } from "./delete-button";

type Props = { entries: Entry[]; currency: string; showProduct?: boolean };

export function EntryTable({ entries, currency, showProduct = true }: Props) {
  return (
    <ul className="entries">
      {entries.map((entry) => {
        const details = [entry.party, entry.note].filter(Boolean).join(", ");
        const total = money(lineTotal(entry.qty, entry.price), currency);
        return (
          <li key={entry.id} className={entry.kind}>
            <span className="kind">{entry.kind === "buy" ? "Bought" : "Sold"}</span>
            <div className="what">
              {showProduct && <Link href={`/products/${entry.product_id}`}>{entry.product}</Link>}
              <span>
                {quantity(entry.qty)} {entry.unit} at {money(entry.price, currency)}
              </span>
              {details && <small>{details}</small>}
            </div>
            <time dateTime={entry.date}>{displayDate(entry.date)}</time>
            <strong>{entry.kind === "buy" ? "−" : "+"}{total}</strong>
            <DeleteButton
              id={entry.id}
              action={deleteEntry}
              label={`Delete entry: ${entry.kind} ${quantity(entry.qty)} ${entry.unit} of ${entry.product}`}
              confirmText={`Delete this entry for ${quantity(entry.qty)} ${entry.unit} of ${entry.product}? Stock will be recalculated.`}
            >
              Delete
            </DeleteButton>
          </li>
        );
      })}
    </ul>
  );
}
