import Link from "@/components/link";
import { notFound } from "next/navigation";
import { LogForm } from "@/components/log-form";
import { requireOwner } from "@/lib/auth";
import { today } from "@/lib/format";
import { getProduct, listBills, listParties, listProducts } from "@/lib/queries";
import { forForm, forPeople, KIND_LABEL, payee } from "@/lib/types";

export const metadata = { title: "Edit entry" };

export default async function EditBill({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireOwner();
  const { id } = await params;
  if (!/^\d{1,15}$/.test(id)) notFound();
  const [[bill], products, parties] = await Promise.all([
    listBills(user.shop_id, { id: Number(id) }, 1),
    listProducts(user.shop_id),
    listParties(user.shop_id),
  ]);
  if (!bill) notFound();
  // A bill can still list products that have since been removed.
  const missing = new Set(
    bill.lines.map((line) => line.product_id).filter((id) => !products.some((p) => p.id === id)),
  );
  const removed = await Promise.all([...missing].map((id) => getProduct(user.shop_id, id)));
  return (
    <div className="narrow">
      <h1>Edit {KIND_LABEL[bill.kind].toLowerCase()} no. {bill.number}</h1>
      <LogForm products={forForm([...products, ...removed.filter((p) => p !== undefined)], user)}
        people={forPeople(parties, user)} shop={payee(user)} userId={user.account_id}
        today={today(user.timezone)} kinds={[bill.kind]} bill={bill} />
      <p className="after-list"><Link href={`/bills/${bill.id}`}>Cancel</Link></p>
    </div>
  );
}
