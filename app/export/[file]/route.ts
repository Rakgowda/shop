import { requireOwner } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { all } from "@/lib/db";
import { listBills, listExpenses, listParties, listProducts } from "@/lib/queries";
import { bagWeights, unpackBags } from "@/lib/bags";
import { gstMonth } from "@/lib/gst";
import { addDays, isDate, monthStart, today } from "@/lib/format";
import { listItems, readItemFilter, type ItemFilter } from "@/lib/items";
import { KIND_LABEL, type User } from "@/lib/types";

type Rows = (string | number)[][];

const cash = (minor: number) => minor / 100;

const FILES: Record<string, (shop: number, user: User, month: string, items: ItemFilter) => Promise<Rows>> = {
  products: async (shop) => [
    ["Name", "Product code", "Barcode", "HSN code", "Category", "Unit", "Buy price", "Sell price", "Tax %", "Low stock level", "Empty bag weight", "Stock", "Notes"],
    ...(await listProducts(shop)).map((p) => [
      p.name, p.sku, p.barcode, p.hsn, p.category, p.unit, cash(p.buy_price), cash(p.sell_price),
      p.tax_rate / 100, p.low_stock / 1000, p.bag_tare / 1000, p.stock / 1000, p.notes,
    ]),
  ],
  items: async (shop, _user, _month, filter) => [
    ["Item", "Unit", "Bought", "Bags bought", "Bought for", "Sold", "Bags sold", "Sold for", "Damaged", "In stock now"],
    ...(await listItems(shop, filter)).map((i) => [
      i.name, i.unit, i.bought / 1000, i.bags_bought, cash(i.spent), i.sold / 1000, i.bags_sold, cash(i.earned),
      i.damaged / 1000, i.stock / 1000,
    ]),
  ],
  log: async (shop) => [
    ["Date", "Type", "Number", "Product", "Quantity", "Unit", "Price each", "Item discount", "Total after discounts", "Tax included", "Price each is before tax", "Expiry", "Customer or supplier", "Customer or supplier tax number", "Bill discount", "Bill total", "Bill paid at the time", "Paid by", "Logged by", "Note", "Bags", "Bag weights", "Empty bag weight"],
    ...(await listBills(shop, {}, -1)).flatMap((bill) =>
      bill.lines.map((line) => [
        bill.date, KIND_LABEL[bill.kind], bill.number, line.product, line.qty / 1000, line.unit,
        cash(line.price), cash(line.discount), cash(line.total), cash(line.tax), bill.tax_added ? "Yes" : "No", line.expiry ?? "", bill.party,
        bill.party_tax_number, cash(bill.discount), cash(bill.total), cash(bill.paid), bill.method, bill.created_by, bill.note,
        ...(line.bags ? [unpackBags(line.bags).length, bagWeights(unpackBags(line.bags)), line.bag_tare / 1000] : ["", "", ""]),
      ]),
    ),
  ],
  credit: async (shop) => [
    ["Name", "Type", "Phone", "Tax number", "Balance owed"],
    ...(await listParties(shop)).map((p) => [
      p.name, p.kind === "customer" ? "Customer owes you" : "You owe supplier", p.phone, p.tax_number, cash(p.balance),
    ]),
  ],
  payments: async (shop) => [
    ["Date", "Name", "Type", "Amount", "Paid by", "Note"],
    ...(
      await all<{ date: string; name: string; kind: string; amount: number; method: string; note: string }>(
        `SELECT y.date, p.name, p.kind, y.amount, y.method, y.note FROM payments y JOIN parties p ON p.id = y.party_id
         WHERE p.shop_id = ? ORDER BY y.date DESC, y.id DESC`,
        [shop],
      )
    ).map((p) => [p.date, p.name, p.kind === "customer" ? "Received" : "Paid out", cash(p.amount), p.method, p.note]),
  ],
  expenses: async (shop) => [
    ["Date", "Spent on", "Amount", "Paid by", "Note"],
    ...(await listExpenses(shop, "0000-01-01", "9999-12-31")).map((e) => [e.date, e.category, cash(e.amount), e.method, e.note]),
  ],
  "gst-bills": async (_shop, user, month) => [
    ["Date", "Type", "Number", "Customer or supplier", "GSTIN", "Place of supply", "GST %", "Taxable value", "CGST", "SGST", "IGST", "Total"],
    ...(await gstMonth(user, month, addDays(monthStart(month, 1), -1))).bills.map((b) => [
      b.date, KIND_LABEL[b.kind], b.number, b.party, b.gstin, b.place, b.rate / 100, cash(b.taxable),
      cash(b.cgst), cash(b.sgst), cash(b.igst), cash(b.taxable + b.cgst + b.sgst + b.igst),
    ]),
  ],
  "gst-hsn": async (_shop, user, month) => [
    ["HSN code", "Unit", "Quantity sold", "GST %", "Taxable value", "CGST", "SGST", "IGST"],
    ...(await gstMonth(user, month, addDays(monthStart(month, 1), -1))).hsn.map((h) => [
      h.hsn, h.unit, h.qty / 1000, h.rate / 100, cash(h.taxable), cash(h.cgst), cash(h.sgst), cash(h.igst),
    ]),
  ],
};

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const user = await requireOwner();
  const { file } = await params;
  if (!Object.hasOwn(FILES, file)) return new Response("Not found", { status: 404 });
  const date = today(user.timezone);
  const query = new URL(request.url).searchParams;
  const asked = `${query.get("month")}-01`;
  const month = isDate(asked) ? asked : monthStart(date);
  const items = readItemFilter((name) => query.get(name), date);
  const label =
    file === "items" ? `${items.from}-to-${items.to}` : file.startsWith("gst") ? month.slice(0, 7) : date;
  return new Response(toCsv(await FILES[file](user.shop_id, user, month, items)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}-${label}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
