import Link from "@/components/link";
import { notFound } from "next/navigation";
import { BillList } from "@/components/bill-list";
import { DeleteButton } from "@/components/delete-button";
import { Panel } from "@/components/more";
import { PartyForm, PaymentForm } from "@/components/owner-forms";
import { UpiCode } from "@/components/qr";
import { deletePayment } from "@/lib/actions/money";
import { requireManager } from "@/lib/auth";
import { displayDate, money, today } from "@/lib/format";
import { isGst } from "@/lib/india";
import { getParty, listBills, listPayments } from "@/lib/queries";
import { methodName, payee } from "@/lib/types";

export const metadata = { title: "Credit" };

export default async function PartyPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireManager();
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const party = await getParty(user.shop_id, Number(id));
  if (!party) notFound();
  const [bills, payments] = await Promise.all([
    listBills(user.shop_id, { party: party.id }, 100),
    listPayments(party.id),
  ]);
  const customer = party.kind === "customer";
  const cash = (value: number) => money(value, user.currency);
  return (
    <>
      <p><Link href="/credit">All credit</Link></p>
      <h1>{party.name}</h1>
      <div className="split">
        <div>
          <section>
            <h2>{party.balance < 0 ? (customer ? "You owe them" : "They owe you") : customer ? "Owes you" : "You owe"}</h2>
            <p className="big">{cash(Math.abs(party.balance))}</p>
            {party.balance > 0 && <PaymentForm party={party} today={today(user.timezone)} currency={user.currency} />}
            {customer && party.balance > 0 && user.upi_id && isGst(user.currency) && (
              <UpiCode payee={payee(user)} amount={party.balance} />
            )}
          </section>
          <Panel title="Contact" about={party.phone || "Phone and tax number"}>
            <PartyForm party={party} currency={user.currency} />
          </Panel>
        </div>
        <div>
          <section>
            <h2>Payments</h2>
            {payments.length ? (
              <ul className="low-list lined">
                {payments.map((payment) => (
                  <li key={payment.id}>
                    <span>{displayDate(payment.date)}{(payment.method || payment.note) && (
                      <small> {[payment.method && methodName(payment.method, user.currency), payment.note].filter(Boolean).join(", ")}</small>
                    )}</span>
                    <span>
                      <strong>{cash(payment.amount)}</strong>{" "}
                      {user.role === "owner" && (
                        <DeleteButton id={payment.id} action={deletePayment} label={`Delete payment of ${cash(payment.amount)}`}
                          confirmText={`Delete this payment of ${cash(payment.amount)}? It will be owed again.`}>
                          Delete
                        </DeleteButton>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p>No later payments recorded. Money paid at the time is shown on each bill.</p>}
          </section>
          <section>
            <h2>Bills</h2>
            <BillList bills={bills} currency={user.currency} today={today(user.timezone)} />
            {bills.length === 100 && <p>Showing the latest 100.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
