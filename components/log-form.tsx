"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logBill, updateBill } from "@/lib/actions/bills";
import { billAmounts, lineNet, parseDiscount } from "@/lib/amounts";
import { unpackBags } from "@/lib/bags";
import { displayDate, isDate, lineTotal, money, moneyInput, parseMoney, parseQty, qtyInput, quantity, taxName } from "@/lib/format";
import { isGst, STATES, stateName, stateOf } from "@/lib/india";
import { METHODS, methodName, type Bill, type FormProduct, type Kind, type Person } from "@/lib/types";
import { BagCounter, bagsTotal } from "./bags";
import { Feedback } from "./feedback";
import { ProductPicker } from "./product-picker";
import { UpiCode, type Payee } from "./qr";
import { useSubmit } from "./use-submit";

type Row = {
  key: number; product: string; qty: string; price: string; discount: string; expiry: string;
  weighing: boolean; bags: string[]; tare: string;
  /** Just added by hand, so the cursor goes to its quantity. */
  fresh: boolean;
  /** Being swapped for another product. Also shown when there is none yet. */
  changing: boolean;
  /** Showing the less used buttons. */
  more: boolean;
  /** Rarely used boxes this item has open. */
  shown: ("discount" | "expiry")[];
};
/** Weighed bags kept on this device until they're logged. Has no prices, as the device may be shared. */
type Draft = { kind: Kind; rows: Pick<Row, "product" | "qty" | "bags" | "tare">[] };
function storeDraft(key: string, draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } catch {
    // Weighing still works without a copy on the device.
  }
}
const qtyText = (row: Row) => {
  if (!row.bags.length) return row.qty;
  const total = bagsTotal(row);
  return total ? qtyInput(total) : "";
};
type Props = {
  products: FormProduct[];
  people: Person[];
  shop: Payee;
  userId: number;
  today: string;
  kinds: Kind[];
  /** Product already chosen on the first item. */
  preset?: number;
  /** Products to offer as buttons. */
  recent?: number[];
  /** Bill to change, instead of logging a new one. */
  bill?: Bill;
};

const TEXT = {
  sell: { tab: "Sell", total: "Money in", person: "Customer", part: "Paid now", later: "Pay later", submit: "Log sale" },
  buy: { tab: "Buy", total: "Money out", person: "Supplier", part: "Paid now", later: "Pay later", submit: "Log purchase" },
  return: { tab: "Return", total: "Refund", person: "Customer", part: "Refunded now", later: "Take off what they owe", submit: "Log return" },
  damage: { tab: "Damaged", total: "Taken out of stock", person: "", part: "", later: "", submit: "Log damaged" },
} satisfies Record<Kind, object>;

export function LogForm({ products, people, shop, userId, today, kinds, preset, recent, bill }: Props) {
  const { currency } = shop;
  const gst = isGst(currency);
  const homeState = stateOf(shop.tax_number);
  const nextKey = useRef(1);
  const priceFor = (id: string, kind: Kind) => {
    const product = products.find((p) => String(p.id) === id);
    if (!product) return "";
    return moneyInput((kind === "buy" ? product.buy_price : product.sell_price) ?? 0);
  };
  /** The product's usual empty bag, to start from when weighing. */
  const tareFor = (id: string) => {
    const tare = products.find((p) => String(p.id) === id)?.bag_tare;
    return tare ? qtyInput(tare) : "";
  };
  const newRow = (kind: Kind, product = "", qty = ""): Row => ({
    key: nextKey.current++, product, qty, price: priceFor(product, kind), discount: "", expiry: "",
    weighing: false, bags: [], tare: "", fresh: false, changing: false, more: false, shown: [],
  });
  const firstRows = (kind: Kind): Row[] => (preset ? [{ ...newRow(kind, String(preset)), key: 0 }] : []);

  const [kind, setKind] = useState<Kind>(bill?.kind ?? kinds[0]);
  const [rows, setRows] = useState<Row[]>(() =>
    bill
      ? bill.lines.map((line) => ({
          key: nextKey.current++,
          product: String(line.product_id),
          qty: qtyInput(line.qty),
          price: moneyInput(line.price),
          discount: line.discount ? moneyInput(line.discount) : "",
          expiry: line.expiry ?? "",
          weighing: Boolean(line.bags),
          bags: unpackBags(line.bags).map(qtyInput),
          tare: line.bag_tare ? qtyInput(line.bag_tare) : "",
          fresh: false,
          changing: false,
          more: false,
          shown: [...(line.discount ? ["discount" as const] : []), ...(line.expiry ? ["expiry" as const] : [])],
        }))
      : firstRows(kinds[0]),
  );
  const [later, setLater] = useState(Boolean(bill && bill.paid !== bill.total));
  const [paidNow, setPaidNow] = useState(
    bill && bill.paid > 0 && bill.paid < bill.total ? moneyInput(bill.paid) : "",
  );
  const unrecorded = Boolean(bill && bill.paid > 0 && !bill.method);
  const [method, setMethod] = useState(unrecorded ? "" : bill?.method || "cash");
  const [billDiscount, setBillDiscount] = useState(bill?.discount ? moneyInput(bill.discount) : "");
  const [gstin, setGstin] = useState(bill?.party_tax_number ?? "");
  const [state, setState] = useState(bill?.state_code ?? "");
  // True while the GSTIN came from a saved customer, so it goes when the name changes.
  const [gstinFilled, setGstinFilled] = useState(false);
  const [taxAdded, setTaxAdded] = useState(Boolean(bill?.tax_added));
  const [party, setParty] = useState(bill?.party ?? "");
  const [note, setNote] = useState(bill?.note ?? "");
  const [date, setDate] = useState(bill?.date ?? today);
  const draftKey = `weighing-${userId}-${preset ?? ""}`;
  const [recovered, setRecovered] = useState(false);
  const [draftRead, setDraftRead] = useState(false);
  const { result, pending, onSubmit } = useSubmit(bill ? updateBill : logBill, () => {
    if (bill) return;
    storeDraft(draftKey, null);
    setRecovered(false);
    setRows(firstRows(kind));
    setLater(false);
    setPaidNow("");
    setBillDiscount("");
    choosePerson("");
    setNote("");
  });

  // Read after the first render, because the server can't see what this device kept.
  useEffect(() => {
    if (bill) return;
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) ?? "null") as Draft | null;
      if (draft && kinds.includes(draft.kind)) {
        setKind(draft.kind);
        setRows(draft.rows.map(({ product, qty, bags, tare }) => ({
          ...newRow(draft.kind, products.some((p) => String(p.id) === product) ? product : "", qty),
          bags: bags.map(String), tare, weighing: bags.length > 0,
        })));
        setRecovered(true);
      }
    } catch {
      // Storage is off or the draft is damaged: start with an empty form.
    }
    setDraftRead(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!draftRead) return;
    storeDraft(draftKey, rows.some((row) => row.bags.length)
      ? { kind, rows: rows.map(({ product, qty, bags, tare }) => ({ product, qty, bags, tare })) }
      : null);
  }, [draftRead, draftKey, kind, rows]);

  const words = TEXT[kind];
  const priced = kind !== "damage";
  const tax = taxName(currency);
  // An edited bill keeps the tax rate it was made with, as the server does.
  const rateFor = (id: string) =>
    (bill?.lines.findLast((line) => String(line.product_id) === id) ??
      products.find((p) => String(p.id) === id))?.tax_rate ?? 0;
  const showTax = priced && (taxAdded || rows.some((row) => rateFor(row.product) > 0));
  const payment = !later ? "full" : paidNow.trim() ? "part" : "later";
  // Until there is an item, the only thing to do is find one.
  const started = rows.length > 0 || Boolean(bill);
  const lines = rows.map((row) => {
    const qty = parseQty(qtyText(row)) ?? 0;
    const price = parseMoney(row.price) ?? 0;
    const discount = parseDiscount(row.discount, lineTotal(qty, price)) ?? 0;
    return { qty, price, discount, rate: rateFor(row.product) };
  });
  const beforeDiscount = lines.reduce((sum, line) => sum + lineNet(line), 0);
  const offBill = parseDiscount(billDiscount, beforeDiscount) ?? 0;
  const totals = billAmounts(lines, offBill, { added: taxAdded, halves: gst && !state });
  const saved = offBill + lines.reduce((sum, line) => sum + line.discount, 0);
  const amountNow = payment === "full" ? totals.total : payment === "part" ? (parseMoney(paidNow) ?? 0) : 0;
  const change = (key: number, values: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...values } : row)));

  /** Fills in the state too, when the GSTIN shows it's a different one from the shop's. */
  function chooseGstin(value: string) {
    const typed = value.toUpperCase().replace(/\s/g, "");
    setGstin(typed);
    const code = stateOf(typed);
    if (typed.length === 15 && homeState && code) setState(code === homeState ? "" : code);
  }

  function choosePerson(name: string, forKind = kind) {
    setParty(name);
    const wanted = name.trim().toLowerCase();
    const known = people.find(
      (person) => person.kind === (forKind === "buy" ? "supplier" : "customer") && person.name.toLowerCase() === wanted,
    );
    if (known?.tax_number) {
      chooseGstin(known.tax_number);
      setGstinFilled(true);
    } else if (gstinFilled || !name) {
      setGstin("");
      setState("");
      setGstinFilled(false);
    }
  }

  /** Each scan of the same product adds one more of it. */
  function addScanned(product: FormProduct) {
    const id = String(product.id);
    const added = newRow(kind, id, "1");
    setRows((current) =>
      current.some((row) => row.product === id && !row.weighing)
        ? current.map((row) =>
            row.product === id && !row.weighing ? { ...row, qty: qtyInput((parseQty(row.qty) ?? 0) + 1000) } : row,
          )
        : [...current, added],
    );
  }

  // Named on the closed box, so a date or discount set earlier can't be missed.
  const extras = [
    date !== today && isDate(date) && displayDate(date),
    note && "note",
    priced && offBill > 0 && "discount",
    priced && gstin && "GSTIN",
    priced && state && stateName(state),
  ].filter(Boolean).join(", ");
  const show = (row: Row, box: Row["shown"][number]) => change(row.key, { shown: [...row.shown, box] });
  const finder = { products, currency, buying: kind === "buy" };
  const ways = [
    ...(unrecorded ? [["", "Not recorded"] as const] : []),
    ...METHODS.map((option) => [option, methodName(option, currency)] as const),
  ];

  return (
    <form onSubmit={onSubmit} className={`till ${kind}`}>
      {bill && <input type="hidden" name="id" value={bill.id} />}
      {!bill && (
        <fieldset className="switch">
          <legend className="sr-only">What are you logging?</legend>
          {kinds.map((option) => (
            <label key={option}>
              <input type="radio" name="kind" value={option} checked={kind === option}
                onChange={() => {
                  setKind(option);
                  // Customers and suppliers are different people.
                  if ((option === "buy") !== (kind === "buy")) choosePerson("", option);
                  setRows(rows.map((row) => ({ ...row, price: priceFor(row.product, option) })));
                }} />
              <span>{TEXT[option].tab}</span>
            </label>
          ))}
        </fieldset>
      )}

      {recovered && (
        <div className="recovered" role="status">
          <p>The bags you weighed earlier are still here. Check the prices, or clear them if they&apos;re already logged.</p>
          <button type="button" onClick={() => { setRows(firstRows(kind)); setRecovered(false); }}>Clear</button>
        </div>
      )}
      {rows.map((row, index) => {
        const product = products.find((p) => String(p.id) === row.product);
        const total = lineNet(lines[index]);
        return (
          <fieldset key={row.key} className="item">
            <legend className="sr-only">Item {index + 1}{product && `: ${product.name}`}</legend>
            <input type="hidden" name="product" value={row.product} />
            {!product || row.changing ? (
              <div className="wide">
                {product && <button type="button" className="quiet" onClick={() => change(row.key, { changing: false })}>Keep {product.name}</button>}
                <ProductPicker {...finder} label={product ? `Change ${product.name} to` : "Choose the product"} autoFocus={row.changing}
                  onPick={(next) => change(row.key, {
                    product: String(next.id),
                    changing: false,
                    price: priceFor(String(next.id), kind),
                    // A weight typed for this entry stays.
                    tare: row.weighing && row.tare === tareFor(row.product) ? tareFor(String(next.id)) : row.tare,
                  })} />
              </div>
            ) : (
              <div className="item-head wide">
                <div>
                  <strong>{product.name}</strong>
                  <small>{quantity(product.stock)} {product.unit} in stock</small>
                </div>
                {priced && total > 0 && <span>{money(total, currency)}</span>}
              </div>
            )}
            <label>
              Quantity{product && ` (${product.unit})`}
              <input name="qty" inputMode="decimal" autoComplete="off" required readOnly={row.bags.length > 0}
                autoFocus={row.fresh} value={qtyText(row)}
                onChange={(event) => change(row.key, { qty: event.target.value })} />
            </label>
            {priced && (
              <label>
                Price each{showTax && taxAdded && ` before ${tax}`}
                <input name="price" inputMode="decimal" autoComplete="off" required value={row.price}
                  onChange={(event) => change(row.key, { price: event.target.value })} />
              </label>
            )}
            <input type="hidden" name="bags" value={row.bags.map((bag) => (parseQty(bag) ? bag.trim() : "0")).join(" ")} />
            <input type="hidden" name="bag_tare" value={row.tare} />
            {row.weighing && (
              <BagCounter bags={row.bags} tare={row.tare} unit={product?.unit ?? ""}
                onChange={(values) => change(row.key, values)}
                onClose={() => change(row.key, {
                  weighing: false, bags: [], tare: "", qty: qtyText(row),
                })} />
            )}
            {priced && (row.shown.includes("discount") ? (
              <label>
                Discount
                <input name="discount" autoComplete="off" placeholder="50 or 10%" value={row.discount}
                  onChange={(event) => change(row.key, { discount: event.target.value })} />
              </label>
            ) : <input type="hidden" name="discount" value={row.discount} />)}
            {kind === "buy" && (row.shown.includes("expiry") ? (
              <label>
                Expiry date
                <input name="expiry" type="date" value={row.expiry}
                  onChange={(event) => change(row.key, { expiry: event.target.value })} />
              </label>
            ) : <input type="hidden" name="expiry" value={row.expiry} />)}
            <div className="item-tools wide">
              {!row.weighing && (
                <button type="button" className="quiet"
                  onClick={() => change(row.key, { weighing: true, tare: tareFor(row.product) })}>Weigh bags one by one</button>
              )}
              {!row.more && (
                <button type="button" className="quiet" aria-label={`More for ${product?.name ?? `item ${index + 1}`}`}
                  onClick={() => change(row.key, { more: true })}>More</button>
              )}
              {row.more && priced && !row.shown.includes("discount") && (
                <button type="button" className="quiet" onClick={() => show(row, "discount")}>Add discount</button>
              )}
              {row.more && kind === "buy" && !row.shown.includes("expiry") && (
                <button type="button" className="quiet" onClick={() => show(row, "expiry")}>Add expiry date</button>
              )}
              {row.more && product && !row.changing && (
                <button type="button" className="quiet" onClick={() => change(row.key, { changing: true })}>Change product</button>
              )}
              <button type="button" className="quiet danger" aria-label={`Remove ${product?.name ?? `item ${index + 1}`}`}
                onClick={() => {
                  if (row.bags.length && !confirm(`Remove this item and its ${row.bags.length} weighed bags?`)) return;
                  setRows(rows.filter((other) => other.key !== row.key));
                }}>
                Remove
              </button>
            </div>
          </fieldset>
        );
      })}

      <ProductPicker {...finder} label={rows.length ? "Add another item" : "Find a product"}
        recent={rows.length ? [] : (recent ?? []).flatMap((id) => products.find((p) => p.id === id) ?? [])}
        onPick={(product) => setRows([...rows, { ...newRow(kind, String(product.id)), fresh: true }])}
        onCode={addScanned} />

      {showTax && (
        <fieldset className="switch small">
          <legend className="sr-only">Do your prices include {tax}?</legend>
          {[false, true].map((added) => (
            <label key={String(added)}>
              <input type="radio" name="tax_added" value={added ? "1" : "0"} checked={taxAdded === added}
                onChange={() => setTaxAdded(added)} />
              <span>{added ? `Add ${tax} on top` : `Price includes ${tax}`}</span>
            </label>
          ))}
        </fieldset>
      )}

      {started && priced && (
        <div className="fields">
          <fieldset className="ways wide">
            <legend>{kind === "return" ? "Refunded by" : "Paid by"}</legend>
            {ways.map(([option, name]) => (
              <label key={option}>
                <input type="radio" name="way" checked={!later && method === option}
                  onChange={() => { setMethod(option); setLater(false); }} />
                <span>{name}</span>
              </label>
            ))}
            <label>
              <input type="radio" name="way" checked={later} onChange={() => setLater(true)} />
              <span>{words.later}</span>
            </label>
          </fieldset>
          <input type="hidden" name="payment" value={payment} />
          <input type="hidden" name="method" value={payment === "later" ? "" : method} />
          <label className="wide">
            {words.person}{!later && " (optional)"}
            <input name="party" maxLength={120} list="people" autoComplete="off" value={party}
              required={later} onChange={(event) => choosePerson(event.target.value)} />
            <datalist id="people">
              {people
                .filter((person) => person.kind === (kind === "buy" ? "supplier" : "customer"))
                .map((person) => <option key={person.name} value={person.name} />)}
            </datalist>
          </label>
          {later && (
            <label className={payment === "part" ? "" : "wide"}>
              {words.part} (optional)
              <input name="paid" inputMode="decimal" autoComplete="off" value={paidNow}
                onChange={(event) => setPaidNow(event.target.value)} />
              {payment === "part" && totals.total > amountNow && <small>{money(totals.total - amountNow, currency)} left to pay</small>}
            </label>
          )}
          {payment === "part" && (
            <label>
              {words.part} by
              <select value={method} onChange={(event) => setMethod(event.target.value)}>
                {ways.map(([option, name]) => <option key={option} value={option}>{name}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {started && (
        <details className="extra">
          <summary>More options{extras && <small>{extras}</small>}</summary>
          <div className="fields">
            <label className="wide">
              Date
              <input name="date" type="date" max={today} value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <label className="wide">
              Note
              <input name="note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
            {priced && (
              <>
              <label className="wide">
                Discount on the whole bill
                <input name="bill_discount" autoComplete="off" value={billDiscount}
                  onChange={(event) => setBillDiscount(event.target.value)} />
                <small>Amount off, or 10%{taxAdded && showTax && `. Comes off before ${tax} is added.`}</small>
              </label>
              {gst && (
                <>
                  <label className="wide">
                    {words.person} GSTIN
                    <input name="tax_number" maxLength={20} autoComplete="off" value={gstin}
                      onChange={(event) => { chooseGstin(event.target.value); setGstinFilled(false); }} />
                  </label>
                  <label className="wide">
                    {words.person}&apos;s state
                    <select name="state_code" value={state} onChange={(event) => setState(event.target.value)}>
                      <option value="">Same as my shop{homeState && ` (${stateName(homeState)})`}</option>
                      {STATES.filter(([code]) => code !== homeState).map(([code, name]) => (
                        <option key={code} value={code}>{name}</option>
                      ))}
                    </select>
                    <small>{state ? "Another state: the bill shows IGST" : "Same state: the bill shows CGST and SGST"}</small>
                  </label>
                </>
              )}
              </>
            )}
          </div>
        </details>
      )}
      {kind === "sell" && method === "online" && shop.upi_id && amountNow > 0 && (
        <UpiCode payee={shop} amount={amountNow} />
      )}
      <div className={started ? "till-foot" : "till-foot idle"}>
        <Feedback result={result} />
        {result.billId && kind !== "damage" && <Link href={`/bills/${result.billId}`}>Print or share the bill</Link>}
        {started && (
          <div>
            <output className="readout">
              <span>{words.total}</span>
              {priced && <strong>{money(totals.total, currency)}</strong>}
              {priced && saved > 0 && <span className="tax">After {money(saved, currency)} discount</span>}
              {priced && totals.tax > 0 && <span className="tax">Includes {money(totals.tax, currency)} {tax}</span>}
            </output>
            <button className="primary" disabled={pending}>{bill ? "Save changes" : words.submit}</button>
          </div>
        )}
      </div>
    </form>
  );
}
