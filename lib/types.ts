export type Result = { error?: string; message?: string; billId?: number };

export const KINDS = ["sell", "buy", "return", "damage"] as const;
export type Kind = (typeof KINDS)[number];
/** What staff may log and see. */
export const STAFF_KINDS: Kind[] = ["sell", "return"];
export const isKind = (value: unknown): value is Kind => KINDS.includes(value as Kind);

export const KIND_LABEL: Record<Kind, string> = {
  sell: "Sale",
  buy: "Purchase",
  return: "Return",
  damage: "Damaged",
};

export type User = {
  /** The person signed in. */
  account_id: number;
  /** The owner's account, which all of the shop's records belong to. */
  shop_id: number;
  role: "owner" | "staff";
  name: string;
  email: string;
  shop_name: string;
  currency: string;
  timezone: string;
  address: string;
  phone: string;
  tax_number: string;
};

export type Product = {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string;
  buy_price: number;
  sell_price: number;
  /** Hundredths of a percent: 1800 is 18%. */
  tax_rate: number;
  low_stock: number;
  notes: string;
  archived: number;
  /** 0 when there is no photo, otherwise changes with each upload. */
  photo: number;
  stock: number;
  sold: number;
  spent: number;
  earned: number;
  profit: number;
};

/** What the log form needs. Buy prices are left out for staff. */
export type FormProduct = Pick<
  Product,
  "id" | "name" | "sku" | "barcode" | "unit" | "sell_price" | "tax_rate" | "stock"
> & { buy_price: number | null };

export type Line = {
  id: number;
  bill_id: number;
  product_id: number;
  product: string;
  unit: string;
  qty: number;
  price: number;
  total: number;
  tax: number;
  tax_rate: number;
  expiry: string | null;
};

export type Bill = {
  id: number;
  kind: Kind;
  number: number;
  date: string;
  note: string;
  /** 1 when line prices don't include tax. `total` always does. */
  tax_added: number;
  total: number;
  paid: number;
  party_id: number | null;
  party: string;
  party_phone: string;
  created_by: string;
  lines: Line[];
};

export type Party = {
  id: number;
  kind: "customer" | "supplier";
  name: string;
  phone: string;
  /** Positive when they owe the shop (customer) or the shop owes them (supplier). */
  balance: number;
};

export function forForm(products: Product[], user: User): FormProduct[] {
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    unit: p.unit,
    sell_price: p.sell_price,
    tax_rate: p.tax_rate,
    stock: p.stock,
    buy_price: user.role === "owner" ? p.buy_price : null,
  }));
}
