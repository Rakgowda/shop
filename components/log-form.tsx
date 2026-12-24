"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { logBill, updateBill } from "@/lib/actions/bills";
import { lineAmounts, money, moneyInput, parseMoney, parseQty, qtyInput, quantity, taxName } from "@/lib/format";
import type { Bill, FormProduct, Kind } from "@/lib/types";
import { Feedback } from "./feedback";
import { ScanButton } from "./scan";
import { useSubmit } from "./use-submit";

type Row = { key: number; product: string; qty: string; price: string; expiry: string };
type Payment = "full" | "later" | "part";
type Props = {
  products: FormProduct[];
  people: { kind: string; name: string }[];
  currency: string;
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

export function LogForm({ products, people, currency, today, kinds, preset, bill }: Props) {
  const nextKey = useRef(1);
  const priceFor = (id: string, kind: Kind) => {
    const product = products.find((p) => String(p.id) === id);
    if (!product) return "";
    return moneyInput((kind === "buy" ? product.buy_price : product.sell_price) ?? 0);
  };
  const newRow = (kind: Kind, product = "", qty = ""): Row => ({
    key: nextKey.current++, product, qty, price: priceFor(product, kind), expiry: "",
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
          expiry: line.expiry ?? "",
        }))
      : [firstRow(kinds[0])],
  );
  const [payment, setPayment] = useState<Payment>(
    !bill || bill.paid === bill.total ? "full" : bill.paid === 0 ? "later" : "part",
  );
  const [taxAdded, setTaxAdded] = useState(Boolean(bill?.tax_added));
  const [party, setParty] = useState(bill?.party ?? "");
  const [note, setNote] = useState(bill?.note ?? "");
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const { result, pending, onSubmit } = useSubmit(bill ? updateBill : logBill, () => {
    if (bill) return;
    setRows([firstRow(kind)]);
    setPayment("full");
    setParty("");
    setNote("");
  });

  const words = TEXT[kind];
  const priced = kind !== "damage";
  const tax = taxName(currency);
  const showTax = priced && (taxAdded || products.some((p) => p.tax_rate > 0));
  // An edited bill keeps the tax rate it was made with, as the server does.
  const rateFor = (id: string) =>
    (bill?.lines.findLast((line) => String(line.product_id) === id) ??
      products.find((p) => String(p.id) === id))?.tax_rate ?? 0;
  const totals = rows
    .map((row) =>
      lineAmounts(parseQty(row.qty) ?? 0, parseMoney(row.price) ?? 0, rateFor(row.product), taxAdded),
    )
    .reduce((sum, line) => ({ total: sum.total + line.total, tax: sum.tax + line.tax }), { total: 0, tax: 0 });
  const change = (key: number, values: Partial<Row>) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...values } : row)));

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
      if (current.some((row) => row.product === id))
        return current.map((row) =>
          row.product === id ? { ...row, qty: qtyInput((parseQty(row.qty) ?? 0) + 1000) } : row,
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

      {rows.map((row, index) => {
        const product = products.find((p) => String(p.id) === row.product);
        return (
          <fieldset key={row.key} className="item">
            <legend className="sr-only">Item {index + 1}</legend>
            <label className="wide">
              Product
              <select name="product" value={row.product} required
                onChange={(event) =>
                  change(row.key, { product: event.target.value, price: priceFor(event.target.value, kind) })
                }>
                <option value="" disabled>Choose a product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku ? `${p.name} (${p.sku})` : p.name}</option>
                ))}
              </select>
            </label>
            <label>
              Quantity{product && ` (${product.unit})`}
              <input name="qty" inputMode="decimal" autoComplete="off" required value={row.qty}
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
                <input name="paid" inputMode="decimal" autoComplete="off" required
                  defaultValue={bill && bill.paid > 0 && bill.paid < bill.total ? moneyInput(bill.paid) : ""} />
              </label>
            )}
            <label>
              {words.person}{payment === "full" && " (optional)"}
              <input name="party" maxLength={120} list="people" autoComplete="off" value={party}
                required={payment !== "full"} onChange={(event) => setParty(event.target.value)} />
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
      <Feedback result={result} />
      {result.billId && kind !== "damage" && <Link href={`/bills/${result.billId}`}>Print or share the bill</Link>}
      <button className="primary" disabled={pending}>{bill ? "Save changes" : words.submit}</button>
    </form>
  );
}
