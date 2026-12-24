import { requireOwner } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { all } from "@/lib/db";
import { listBills, listExpenses, listParties, listProducts } from "@/lib/queries";
import { today } from "@/lib/format";
import { KIND_LABEL } from "@/lib/types";

type Rows = (string | number)[][];

const cash = (minor: number) => minor / 100;

const FILES: Record<string, (shop: number) => Promise<Rows>> = {
  products: async (shop) => [
    ["Name", "Product code", "Barcode", "Category", "Unit", "Buy price", "Sell price", "Tax %", "Low stock level", "Stock", "Notes"],
    ...(await listProducts(shop)).map((p) => [
      p.name, p.sku, p.barcode, p.category, p.unit, cash(p.buy_price), cash(p.sell_price),
      p.tax_rate / 100, p.low_stock / 1000, p.stock / 1000, p.notes,
    ]),
  ],
  log: async (shop) => [
    ["Date", "Type", "Number", "Product", "Quantity", "Unit", "Price each", "Total", "Tax included", "Price each is before tax", "Expiry", "Customer or supplier", "Bill total", "Bill paid at the time", "Logged by", "Note"],
    ...(await listBills(shop, {}, -1)).flatMap((bill) =>
      bill.lines.map((line) => [
        bill.date, KIND_LABEL[bill.kind], bill.number, line.product, line.qty / 1000, line.unit,
        cash(line.price), cash(line.total), cash(line.tax), bill.tax_added ? "Yes" : "No", line.expiry ?? "", bill.party,
        cash(bill.total), cash(bill.paid), bill.created_by, bill.note,
      ]),
    ),
  ],
  credit: async (shop) => [
    ["Name", "Type", "Phone", "Balance owed"],
    ...(await listParties(shop)).map((p) => [
      p.name, p.kind === "customer" ? "Customer owes you" : "You owe supplier", p.phone, cash(p.balance),
    ]),
  ],
  payments: async (shop) => [
    ["Date", "Name", "Type", "Amount", "Note"],
    ...(
      await all<{ date: string; name: string; kind: string; amount: number; note: string }>(
        `SELECT y.date, p.name, p.kind, y.amount, y.note FROM payments y JOIN parties p ON p.id = y.party_id
         WHERE p.shop_id = ? ORDER BY y.date DESC, y.id DESC`,
        [shop],
      )
    ).map((p) => [p.date, p.name, p.kind === "customer" ? "Received" : "Paid out", cash(p.amount), p.note]),
  ],
  expenses: async (shop) => [
    ["Date", "Spent on", "Amount", "Note"],
    ...(await listExpenses(shop, "0000-01-01", "9999-12-31")).map((e) => [e.date, e.category, cash(e.amount), e.note]),
  ],
};

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const user = await requireOwner();
  const { file } = await params;
  if (!Object.hasOwn(FILES, file)) return new Response("Not found", { status: 404 });
  return new Response(toCsv(await FILES[file](user.shop_id)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}-${today(user.timezone)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
