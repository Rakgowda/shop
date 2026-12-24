"use client";

import { useState } from "react";
import { logEntry } from "@/lib/actions";
import { lineTotal, money, moneyInput, parseMoney, parseQty, quantity } from "@/lib/format";
import type { Product } from "@/lib/queries";
import { Feedback } from "./feedback";
import { useSubmit } from "./use-submit";

type Kind = "buy" | "sell";
type Props = { products: Product[]; currency: string; today: string; fixed?: boolean };

export function LogForm({ products, currency, today, fixed }: Props) {
  const priceFor = (id: string, kind: Kind) => {
    const product = products.find((p) => String(p.id) === id);
    return product ? moneyInput(kind === "buy" ? product.buy_price : product.sell_price) : "";
  };
  const first = fixed ? String(products[0].id) : "";

  const [kind, setKind] = useState<Kind>("sell");
  const [id, setId] = useState(first);
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState(priceFor(first, "sell"));
  const [date, setDate] = useState(today);
  const [party, setParty] = useState("");
  const [note, setNote] = useState("");
  const { result, pending, onSubmit } = useSubmit(logEntry, () => {
    setQty("");
    setParty("");
    setNote("");
  });

  const product = products.find((p) => String(p.id) === id);
  const total = lineTotal(parseQty(qty) ?? 0, parseMoney(price) ?? 0);

  return (
    <form onSubmit={onSubmit} className={`till ${kind}`}>
      <fieldset className="switch">
        <legend className="sr-only">Buy or sell</legend>
        {(["sell", "buy"] as const).map((option) => (
          <label key={option}>
            <input
              type="radio"
              name="kind"
              value={option}
              checked={kind === option}
              onChange={() => {
                setKind(option);
                setPrice(priceFor(id, option));
              }}
            />
            <span>{option === "sell" ? "Sell" : "Buy"}</span>
          </label>
        ))}
      </fieldset>

      <output className="readout">
        <span>{kind === "sell" ? "Money in" : "Money out"}</span>
        <strong>{money(total, currency)}</strong>
      </output>

      <div className="fields">
        {fixed ? (
          <input type="hidden" name="product" value={id} />
        ) : (
          <label className="wide">
            Product
            <select
              name="product"
              value={id}
              required
              onChange={(event) => {
                setId(event.target.value);
                setPrice(priceFor(event.target.value, kind));
              }}
            >
              <option value="" disabled>Choose a product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.sku ? `${p.name} (${p.sku})` : p.name}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Quantity{product && ` (${product.unit})`}
          <input name="qty" inputMode="decimal" autoComplete="off" required value={qty}
            onChange={(event) => setQty(event.target.value)} />
          {product && <small>{quantity(product.stock)} in stock</small>}
        </label>
        <label>
          Price each
          <input name="price" inputMode="decimal" autoComplete="off" required value={price}
            onChange={(event) => setPrice(event.target.value)} />
        </label>
        <label>
          {kind === "sell" ? "Customer" : "Supplier"} (optional)
          <input name="party" maxLength={120} value={party}
            onChange={(event) => setParty(event.target.value)} />
        </label>
        <label>
          Date
          <input name="date" type="date" max={today} required value={date}
            onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className="wide">
          Note (optional)
          <input name="note" maxLength={500} value={note}
            onChange={(event) => setNote(event.target.value)} />
        </label>
      </div>
      <Feedback result={result} />
      <button className="primary" disabled={pending}>{kind === "sell" ? "Log sale" : "Log purchase"}</button>
    </form>
  );
}
