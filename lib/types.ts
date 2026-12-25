export type Result = { error?: string; message?: string; billId?: number };

export const KINDS = ["sell", "buy", "return", "damage"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (value: unknown): value is Kind => KINDS.includes(value as Kind);

export const KIND_LABEL: Record<Kind, string> = {
  sell: "Sale",
  buy: "Purchase",
  return: "Return",
  damage: "Damaged",
};

export const METHODS = ["cash", "online", "card"] as const;
export type Method = (typeof METHODS)[number];
export const isMethod = (value: unknown): value is Method => METHODS.includes(value as Method);
export const methodName = (method: string, currency: string) =>
  ({ cash: "Cash", online: currency === "INR" ? "UPI or bank" : "Bank transfer", card: "Card" })[method] ??
  "Not recorded";

export type User = {
  /** The person signed in. */
  account_id: number;
  /** The owner's account, which all of the shop's records belong to. */
  shop_id: number;
  role: "owner" | "manager" | "staff";
  name: string;
  email: string;
  shop_name: string;
  currency: string;
  timezone: string;
  address: string;
  phone: string;
  tax_number: string;
  upi_id: string;
};

/** Owners and managers. Staff only sell, and never see buy prices. */
export const canManage = (user: User) => user.role !== "staff";
/** What this person may log and see. */
export const kindsFor = (user: User): Kind[] => (canManage(user) ? [...KINDS] : ["sell", "return"]);

export type Product = {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  hsn: string;
  category: string;
  unit: string;
  buy_price: number;
  sell_price: number;
  /** Hundredths of a percent: 1800 is 18%. */
  tax_rate: number;
  low_stock: number;
  /** Usual weight of one empty bag, or 0. */
  bag_tare: number;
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

/** What the edit form needs. What the product earned must not reach a manager's browser. */
export type ProductDetails = Omit<Product, "sold" | "spent" | "earned" | "profit">;

/** What the log form needs. Buy prices are left out for staff. */
export type FormProduct = Pick<
  Product,
  "id" | "name" | "sku" | "barcode" | "unit" | "sell_price" | "tax_rate" | "bag_tare" | "stock"
> & { buy_price: number | null };

export type Line = {
  id: number;
  bill_id: number;
  product_id: number;
  product: string;
  unit: string;
  qty: number;
  price: number;
  discount: number;
  total: number;
  tax: number;
  tax_rate: number;
  hsn: string;
  expiry: string | null;
  /** Weights of the bags in `qty`, or ''. Read with unpackBags. */
  bags: string;
  bag_tare: number;
};

export type Bill = {
  id: number;
  kind: Kind;
  number: number;
  date: string;
  note: string;
  /** 1 when line prices don't include tax. `total` always does. */
  tax_added: number;
  /** Money off the whole bill, already taken out of `total`. */
  discount: number;
  method: string;
  state_code: string;
  party_tax_number: string;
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
  tax_number: string;
  /** Positive when they owe the shop (customer) or the shop owes them (supplier). */
  balance: number;
};

/** The shop details a browser needs for tax and payment codes. */
export const payee = ({ upi_id, shop_name, currency, tax_number }: User) => ({
  upi_id, shop_name, currency, tax_number,
});

export type Person = Pick<Party, "kind" | "name" | "tax_number">;

/** Names to suggest while typing. Staff only deal with customers. */
export function forPeople(parties: Party[], user: User): Person[] {
  return parties
    .filter((party) => canManage(user) || party.kind === "customer")
    .map(({ kind, name, tax_number }) => ({ kind, name, tax_number }));
}

export function forForm(products: Product[], user: User): FormProduct[] {
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    unit: p.unit,
    sell_price: p.sell_price,
    tax_rate: p.tax_rate,
    bag_tare: p.bag_tare,
    stock: p.stock,
    buy_price: canManage(user) ? p.buy_price : null,
  }));
}
