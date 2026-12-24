"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logBill, updateBill } from "@/lib/actions/bills";
import { billAmounts, lineNet, parseDiscount } from "@/lib/amounts";
import { unpackBags } from "@/lib/bags";
import { lineTotal, money, moneyInput, parseMoney, parseQty, qtyInput, quantity, taxName } from "@/lib/format";
import { isGst, STATES, stateName, stateOf } from "@/lib/india";
import { METHODS, methodName, type Bill, type FormProduct, type Kind, type Person } from "@/lib/types";
import { BagCounter, bagsTotal } from "./bags";
import { Feedback } from "./feedback";
import { UpiCode, type Payee } from "./qr";
import { ScanButton } from "./scan";
import { useSubmit } from "./use-submit";

type Row = {
  key: number; product: string; qty: string; price: string; discount: string; expiry: string;
  weighing: boolean; bags: string[]; tare: string;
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
type Payment = "full" | "later" | "part";
type Props = {
  products: FormProduct[];
  people: Person[];
  shop: Payee;
  userId: number;
  today: string;
  kinds: Kind[];
  /** Product already chosen on the first item. */
  preset?: number;
  /** Bill to change, instead of logging a new one. */
  bill?: Bill;
};

const TEXT = {
  sell: { tab: "Sell", total: "Money in", person: "Customer", full: "Paid in full", later: "Pay later", submit: "Log sale" },
  buy: { tab: "Buy", total: "Money out", person: "Supplier", full: "Paid in full", later: "Pay later", submit: "Log purchase" },
  return: { tab: "Return", total: "Refund", person: "Customer", full: "Refunded in full", later: "Take off what they owe", submit: "Log return" },
  damage: { tab: "Damaged", total: "", person: "", full: "", later: "", submit: "Log damaged stock" },
} satisfies Record<Kind, object>;

export function LogForm({ products, people, shop, userId, today, kinds, preset, bill }: Props) {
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
    weighing: false, bags: [], tare: "",
  });
  const firstRow = (kind: Kind): Row => ({ ...newRow(kind, preset ? String(preset) : ""), key: 0 });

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
        }))
      : [firstRow(kinds[0])],
  );
  const [payment, setPayment] = useState<Payment>(
    !bill || bill.paid === bill.total ? "full" : bill.paid === 0 ? "later" : "part",
  );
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
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const draftKey = `weighing-${userId}-${preset ?? ""}`;
  const [recovered, setRecovered] = useState(false);
  const [draftRead, setDraftRead] = useState(false);
  const { result, pending, onSubmit } = useSubmit(bill ? updateBill : logBill, () => {
    if (bill) return;
    storeDraft(draftKey, null);
    setRecovered(false);
    setRows([firstRow(kind)]);
    setPayment("full");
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
  const showTax = priced && (taxAdded || products.some((p) => p.tax_rate > 0));
  // An edited bill keeps the tax rate it was made with, as the server does.
  const rateFor = (id: string) =>
    (bill?.lines.findLast((line) => String(line.product_id) === id) ??
      products.find((p) => String(p.id) === id))?.tax_rate ?? 0;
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

  function addCode(value: string) {
    const wanted = value.trim().toLowerCase();
    if (!wanted) return;
    const product = products.find((p) => [p.barcode, p.sku].some((c) => c.toLowerCase() === wanted));
    if (!product) return setCodeError(`No product has the code ${value.trim()}.`);
    setCodeError("");
    setCode("");
    const id = String(product.id);
    const added = newRow(kind, id, "1");
    setRows((current) => {
      if (current.some((row) => row.product === id && !row.weighing))
        return current.map((row) =>
          row.product === id && !row.weighing ? { ...row, qty: qtyInput((parseQty(row.qty) ?? 0) + 1000) } : row,
        );
      return [...current.filter((row) => row.product), added];
    });
  }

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

      {priced && (
        <output className="readout">
          <span>{words.total}</span>
          <strong>{money(totals.total, currency)}</strong>
          {saved > 0 && <span className="tax">After {money(saved, currency)} discount</span>}
          {totals.tax > 0 && <span className="tax">Includes {money(totals.tax, currency)} {tax}</span>}
        </output>
      )}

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

      <div className="code-row">
        <label>
          Scan or type a product code
          <input value={code} autoComplete="off" onChange={(event) => setCode(event.target.value)}
            onKeyDown={(event) => {
              // Handheld scanners type the code and press Enter.
              if (event.key !== "Enter") return;
              event.preventDefault();
              addCode(code);
            }} />
        </label>
        <ScanButton onScan={addCode} />
      </div>
      <div aria-live="polite">{codeError && <p className="feedback error">{codeError}</p>}</div>

      {recovered && (
        <div className="recovered" role="status">
          <p>The bags you weighed earlier are still here. Check the prices, or clear them if they&apos;re already logged.</p>
          <button type="button" onClick={() => { setRows([firstRow(kind)]); setRecovered(false); }}>Clear</button>
        </div>
      )}
      {rows.map((row, index) => {
        const product = products.find((p) => String(p.id) === row.product);
        return (
          <fieldset key={row.key} className="item">
            <legend className="sr-only">Item {index + 1}</legend>
            <label className="wide">
              Product
              <select name="product" value={row.product} required
                onChange={(event) =>
                  change(row.key, {
                    product: event.target.value,
                    price: priceFor(event.target.value, kind),
                    // A weight typed for this entry stays.
                    tare: row.weighing && row.tare === tareFor(row.product) ? tareFor(event.target.value) : row.tare,
                  })
                }>
                <option value="" disabled>Choose a product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku ? `${p.name} (${p.sku})` : p.name}</option>
                ))}
              </select>
            </label>
            <label>
              Quantity{product && ` (${product.unit})`}
              <input name="qty" inputMode="decimal" autoComplete="off" required readOnly={row.bags.length > 0}
                value={qtyText(row)}
                onChange={(event) => change(row.key, { qty: event.target.value })} />
              {product && <small>{quantity(product.stock)} in stock</small>}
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
            {row.weighing ? (
              <BagCounter bags={row.bags} tare={row.tare} unit={product?.unit ?? ""}
                onChange={(values) => change(row.key, values)}
                onClose={() => change(row.key, {
                  weighing: false, bags: [], tare: "", qty: qtyText(row),
                })} />
            ) : (
              <button type="button" className="wide" onClick={() => change(row.key, { weighing: true, tare: tareFor(row.product) })}>Weigh bags one by one</button>
            )}
            {priced && (
              <label>
                Discount (optional)
                <input name="discount" autoComplete="off" value={row.discount}
                  onChange={(event) => change(row.key, { discount: event.target.value })} />
                <small>Amount off, or 10%</small>
              </label>
            )}
            {kind === "buy" && (
              <label>
                Expiry date (optional)
                <input name="expiry" type="date" value={row.expiry}
                  onChange={(event) => change(row.key, { expiry: event.target.value })} />
              </label>
            )}
            {rows.length > 1 && (
              <button type="button" className="delete" aria-label={`Remove item ${index + 1}`}
                onClick={() => setRows(rows.filter((other) => other.key !== row.key))}>
                Remove
              </button>
            )}
          </fieldset>
        );
      })}
      <button type="button" onClick={() => setRows([...rows, newRow(kind)])}>Add another item</button>

      <div className="fields">
        {priced && (
          <>
            <label>
              Payment
              <select name="payment" value={payment} onChange={(event) => setPayment(event.target.value as Payment)}>
                <option value="full">{words.full}</option>
                <option value="part">Part now</option>
                <option value="later">{words.later}</option>
              </select>
            </label>
            {payment === "part" && (
              <label>
                Amount now
                <input name="paid" inputMode="decimal" autoComplete="off" required value={paidNow}
                  onChange={(event) => setPaidNow(event.target.value)} />
              </label>
            )}
            {payment !== "later" && (
              <label>
                {kind === "return" ? "Refunded by" : "Paid by"}
                <select name="method" value={method} onChange={(event) => setMethod(event.target.value)}>
                  {unrecorded && <option value="">Not recorded</option>}
                  {METHODS.map((option) => <option key={option} value={option}>{methodName(option, currency)}</option>)}
                </select>
              </label>
            )}
            <label>
              {words.person}{payment === "full" && " (optional)"}
              <input name="party" maxLength={120} list="people" autoComplete="off" value={party}
                required={payment !== "full"} onChange={(event) => choosePerson(event.target.value)} />
              <datalist id="people">
                {people
                  .filter((person) => person.kind === (kind === "buy" ? "supplier" : "customer"))
                  .map((person) => <option key={person.name} value={person.name} />)}
              </datalist>
            </label>
          </>
        )}
        <label>
          Date
          <input name="date" type="date" max={today} required defaultValue={bill?.date ?? today} />
        </label>
        <label className="wide">
          Note (optional)
          <input name="note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
      </div>
      {priced && (
        <details className="extra" open={bill ? Boolean(bill.discount || bill.party_tax_number || bill.state_code) : undefined}>
          <summary>{gst ? `Bill discount, ${words.person.toLowerCase()} GSTIN and state` : "Discount on the whole bill"}</summary>
          <div className="fields">
            <label className="wide">
              Discount on the whole bill (optional)
              <input name="bill_discount" autoComplete="off" value={billDiscount}
                onChange={(event) => setBillDiscount(event.target.value)} />
              <small>Amount off, or 10%{taxAdded && showTax && `. Comes off before ${tax} is added.`}</small>
            </label>
            {gst && (
              <>
                <label className="wide">
                  {words.person} GSTIN (optional)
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
          </div>
        </details>
      )}
      {kind === "sell" && method === "online" && shop.upi_id && amountNow > 0 && (
        <UpiCode payee={shop} amount={amountNow} />
      )}
      <Feedback result={result} />
      {result.billId && kind !== "damage" && <Link href={`/bills/${result.billId}`}>Print or share the bill</Link>}
      <button className="primary" disabled={pending}>{bill ? "Save changes" : words.submit}</button>
    </form>
  );
}
