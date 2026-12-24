"use client";

import { useId, useRef, useState } from "react";
import { money, quantity } from "@/lib/format";
import type { FormProduct } from "@/lib/types";
import { ScanButton } from "./scan";

type Props = {
  label: string;
  products: FormProduct[];
  currency: string;
  buying: boolean;
  /** Offered as buttons, for the things sold all day. */
  recent?: FormProduct[];
  onPick: (product: FormProduct) => void;
  /** A scanned or fully typed code. Without it, codes pick the product like a tap does. */
  onCode?: (product: FormProduct) => void;
  autoFocus?: boolean;
};

/** One box to find a product by name, product code or barcode, typed or scanned. */
export function ProductPicker({ label, products, currency, buying, recent = [], onPick, onCode = onPick, autoFocus }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [error, setError] = useState("");

  const wanted = text.trim().toLowerCase();
  const matches = products
    .filter((p) => [p.name, p.sku, p.barcode].some((value) => value.toLowerCase().includes(wanted)))
    // Names that start with what was typed come first.
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(wanted)) - Number(a.name.toLowerCase().startsWith(wanted)));

  function reset() {
    setText("");
    setError("");
    setActive(-1);
  }
  function pick(product: FormProduct) {
    reset();
    setOpen(false);
    onPick(product);
  }
  function findCode(value: string) {
    const code = value.trim().toLowerCase();
    return products.find((p) => [p.barcode, p.sku].some((c) => c && c.toLowerCase() === code));
  }
  function scanned(value: string) {
    const product = findCode(value);
    if (!product) return setError(`No product has the code ${value.trim()}.`);
    reset();
    onCode(product);
  }

  return (
    <div className="picker" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      {error && <p className="feedback error" role="alert">{error}</p>}
      <div className="find">
        <div className="code-row">
          <label>
            {label}
            <input ref={input} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
              aria-activedescendant={open && matches[active] ? `${id}-${matches[active].id}` : undefined}
              autoComplete="off" autoFocus={autoFocus} enterKeyHint="done" placeholder="Name or code" value={text}
              onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
              onChange={(event) => { setText(event.target.value); setActive(-1); setError(""); setOpen(true); }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setOpen(false);
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  setOpen(true);
                  const step = event.key === "ArrowDown" ? 1 : -1;
                  const next = Math.max(0, Math.min(matches.length - 1, active + step));
                  setActive(next);
                  document.getElementById(`${id}-${matches[next]?.id}`)?.scrollIntoView({ block: "nearest" });
                }
                if (event.key !== "Enter") return;
                // Handheld scanners type the code and press Enter, which mustn't log the bill.
                event.preventDefault();
                const chosen = matches[active];
                if (chosen) return pick(chosen);
                if (!wanted) return;
                const byCode = findCode(text);
                if (byCode) return scanned(text);
                if (matches.length === 1) return pick(matches[0]);
                setError(matches.length ? "More than one product matches. Choose one below." : `No product matches “${text.trim()}”.`);
              }} />
          </label>
          <ScanButton onScan={scanned} />
        </div>
        <ul id={`${id}-list`} role="listbox" aria-label="Products" hidden={!open}>
          {open && matches.map((p, index) => (
            <li key={p.id} id={`${id}-${p.id}`} role="option" aria-selected={index === active}
              // Keeps the cursor in the box, so the list isn't closed before the tap counts.
              onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(p)}>
              <span><b>{p.name}</b>{p.sku && <small>{p.sku}</small>}</span>
              <span>
                {money((buying ? p.buy_price : p.sell_price) ?? 0, currency)}
                <small>{quantity(p.stock)} {p.unit} left</small>
              </span>
            </li>
          ))}
          {open && !matches.length && <li className="none">No product matches “{text.trim()}”.</li>}
        </ul>
      </div>
      {recent.length > 0 && (
        <div className="chips" role="group" aria-label="Recent products">
          {recent.map((p) => <button key={p.id} type="button" onClick={() => pick(p)}>{p.name}</button>)}
        </div>
      )}
    </div>
  );
}
