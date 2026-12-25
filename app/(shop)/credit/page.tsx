import Link from "@/components/link";
import { requireManager } from "@/lib/auth";
import { money } from "@/lib/format";
import { listParties } from "@/lib/queries";
import type { Party } from "@/lib/types";

export const metadata = { title: "Credit" };

export default async function Credit() {
  const user = await requireManager();
  const parties = await listParties(user.shop_id);
  const side = (kind: Party["kind"], title: string, empty: string) => {
    const people = parties.filter((party) => party.kind === kind);
    const owed = people.reduce((sum, party) => sum + Math.max(0, party.balance), 0);
    return (
      <section>
        <h2>{title}</h2>
        <p className="big">{money(owed, user.currency)}</p>
        {people.length ? (
          <ul className="low-list lined">
            {people.map((party) => (
              <li key={party.id}>
                <Link href={`/credit/${party.id}`}>{party.name}</Link>
                <span>
                  {party.balance === 0 ? "Settled"
                    : party.balance > 0 ? money(party.balance, user.currency)
                    : `${money(-party.balance, user.currency)} in credit`}
                </span>
              </li>
            ))}
          </ul>
        ) : <p>{empty}</p>}
      </section>
    );
  };
  return (
    <>
      <h1>Credit</h1>
      <div className="halves">
        {side("customer", "Customers owe you", "Add a customer's name when you log a sale and they'll show here.")}
        {side("supplier", "You owe suppliers", "Add a supplier's name when you log a purchase and they'll show here.")}
      </div>
    </>
  );
}
