import Link from "@/components/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { PrintButton } from "@/components/print-button";
import { UpiCode } from "@/components/qr";
import { deleteBill } from "@/lib/actions/bills";
import { requireUser } from "@/lib/auth";
import { lineNet } from "@/lib/amounts";
import { bagsText } from "@/lib/bags";
import { displayDate, money, quantity } from "@/lib/format";
import { isGst, stateName, stateOf } from "@/lib/india";
import { getParty, listBills } from "@/lib/queries";
import { billTitle, taxRows, whatsAppLink } from "@/lib/receipt";
import { canManage, kindsFor, methodName, payee } from "@/lib/types";

export const metadata = { title: "Bill" };

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [bill] = await listBills(
    user.shop_id,
    { id: Number(id), kinds: kindsFor(user) },
    1,
  );
  if (!bill) notFound();
  const cash = (value: number) => money(value, user.currency);
  const priced = bill.kind !== "damage";
  const due = bill.total - bill.paid;
  const taxes = taxRows(bill, user.currency).map(({ label, tax }) => (
    <tr key={label}><th>{label}</th><td>{cash(tax)}</td></tr>
  ));
  const gst = isGst(user.currency);
  const place = stateName(bill.state_code || stateOf(user.tax_number));
  // Part of this bill may have been paid since, on the Credit page.
  const party = due > 0 && bill.kind === "sell" && bill.party_id ? await getParty(user.shop_id, bill.party_id) : undefined;
  const toPay = Math.min(due, party?.balance ?? 0);
  return (
    <>
      <div className="actions no-print">
        {priced && <PrintButton />}
        {priced && (
          <a className="button" href={whatsAppLink(bill, user)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
        )}
        {owner && <Link className="button" href={`/bills/${bill.id}/edit`}>Edit</Link>}
        {owner && (
          <DeleteButton id={bill.id} action={deleteBill} label="Delete this entry"
            confirmText="Delete this entry? Stock and balances will be recalculated. This can't be undone.">
            Delete
          </DeleteButton>
        )}
      </div>
      <article className="receipt">
        <header>
          <h1>{user.shop_name}</h1>
          {user.address && <p className="notes">{user.address}</p>}
          {user.phone && <p>{user.phone}</p>}
          {user.tax_number && <p>{gst ? "GSTIN" : "Tax number"}: {user.tax_number}</p>}
        </header>
        <p>
          <strong>{billTitle(bill, user)} no. {bill.number}</strong><br />
          {displayDate(bill.date)}
          {bill.party && (
            <><br />{bill.kind === "buy" ? "Supplier" : "Customer"}:{" "}
              {canManage(user) ? <Link href={`/credit/${bill.party_id}`}>{bill.party}</Link> : bill.party}</>
          )}
          {bill.party_tax_number && <><br />{bill.kind === "buy" ? "Supplier" : "Customer"} GSTIN: {bill.party_tax_number}</>}
          {gst && user.tax_number && bill.kind !== "damage" && place && (
            <><br />{bill.kind === "buy" ? "Supplier's state" : "Place of supply"}: {place}</>
          )}
          {bill.created_by && <><br />Logged by {bill.created_by}</>}
        </p>
        <table>
          <thead><tr><th>Item</th>{priced && <th>Amount</th>}</tr></thead>
          <tbody>
            {bill.lines.map((line) => (
              <tr key={line.id}>
                <td>
                  {line.product}
                  <small>
                    {quantity(line.qty)} {line.unit}{priced && ` x ${cash(line.price)}`}
                    {line.discount > 0 && `, less ${cash(line.discount)}`}
                    {line.expiry && `, expires ${displayDate(line.expiry)}`}
                    {line.bags && <><br />{bagsText(line)}</>}
                    {line.hsn && <><br />HSN {line.hsn}</>}
                  </small>
                </td>
                {priced && <td>{cash(lineNet(line))}</td>}
              </tr>
            ))}
          </tbody>
          {priced && (
            <tfoot>
              {bill.discount > 0 && <tr><th>Discount</th><td>−{cash(bill.discount)}</td></tr>}
              {bill.tax_added > 0 && taxes}
              <tr className="total"><th>Total</th><td>{cash(bill.total)}</td></tr>
              {!bill.tax_added && taxes}
              {due <= 0 && bill.method && (
                <tr><th>{bill.kind === "return" ? "Refunded by" : "Paid by"}</th><td>{methodName(bill.method, user.currency)}</td></tr>
              )}
              {due > 0 && (
                <>
                  <tr><th>{bill.kind === "return" ? "Refunded" : "Paid"}{bill.method && ` by ${methodName(bill.method, user.currency)}`}</th><td>{cash(bill.paid)}</td></tr>
                  <tr><th>{bill.kind === "return" ? "Taken off balance" : "On credit"}</th><td>{cash(due)}</td></tr>
                </>
              )}
            </tfoot>
          )}
        </table>
        {user.upi_id && gst && toPay > 0 && (
          <UpiCode payee={payee(user)} amount={toPay} note={`Bill ${bill.number}`} />
        )}
        {bill.note && <p className="notes">{bill.note}</p>}
      </article>
    </>
  );
}
