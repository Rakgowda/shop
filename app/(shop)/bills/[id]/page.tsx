import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/delete-button";
import { PrintButton } from "@/components/print-button";
import { deleteBill } from "@/lib/actions/bills";
import { requireUser } from "@/lib/auth";
import { displayDate, money, percent, quantity, taxName } from "@/lib/format";
import { listBills } from "@/lib/queries";
import { lineAmount, taxByRate, whatsAppLink } from "@/lib/receipt";
import { KIND_LABEL, STAFF_KINDS } from "@/lib/types";

export const metadata = { title: "Bill" };

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const owner = user.role === "owner";
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [bill] = await listBills(
    user.shop_id,
    { id: Number(id), kinds: owner ? undefined : STAFF_KINDS },
    1,
  );
  if (!bill) notFound();
  const cash = (value: number) => money(value, user.currency);
  const priced = bill.kind !== "damage";
  const due = bill.total - bill.paid;
  const taxes = taxByRate(bill).map(([rate, tax]) => (
    <tr key={rate}>
      <th>{!bill.tax_added && "Includes "}{percent(rate)} {taxName(user.currency)}</th>
      <td>{cash(tax)}</td>
    </tr>
  ));

  return (
    <>
      <div className="actions no-print">
        {priced && <PrintButton />}
        {(bill.kind === "sell" || bill.kind === "return") && (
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
          {user.tax_number && <p>Tax number: {user.tax_number}</p>}
        </header>
        <p>
          <strong>{KIND_LABEL[bill.kind]} no. {bill.number}</strong><br />
          {displayDate(bill.date)}
          {bill.party && (
            <><br />{bill.kind === "buy" ? "Supplier" : "Customer"}:{" "}
              {owner ? <Link href={`/credit/${bill.party_id}`}>{bill.party}</Link> : bill.party}</>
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
                    {line.expiry && `, expires ${displayDate(line.expiry)}`}
                  </small>
                </td>
                {priced && <td>{cash(lineAmount(bill, line))}</td>}
              </tr>
            ))}
          </tbody>
          {priced && (
            <tfoot>
              {bill.tax_added > 0 && taxes}
              <tr className="total"><th>Total</th><td>{cash(bill.total)}</td></tr>
              {!bill.tax_added && taxes}
              {due > 0 && (
                <>
                  <tr><th>{bill.kind === "return" ? "Refunded" : "Paid"}</th><td>{cash(bill.paid)}</td></tr>
                  <tr><th>{bill.kind === "return" ? "Taken off balance" : "On credit"}</th><td>{cash(due)}</td></tr>
                </>
              )}
            </tfoot>
          )}
        </table>
        {bill.note && <p className="notes">{bill.note}</p>}
      </article>
    </>
  );
}
