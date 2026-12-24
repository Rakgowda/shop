"use client";

import { useRef, useState } from "react";
import { bagsQty, countBags, MAX_BAGS, parseBags } from "@/lib/bags";
import { parseQty, qtyInput, quantity } from "@/lib/format";

export type Bags = { bags: string[]; tare: string };

/** Total of the typed bags, or null while one of them needs correcting. */
export function bagsTotal({ bags, tare }: Bags): number | null {
  const weights = bags.map((bag) => parseQty(bag) ?? 0);
  const empty = tare.trim() ? parseQty(tare) : 0;
  return empty === null ? null : bagsQty(weights, empty);
}

type Props = Bags & { unit: string; onChange: (values: Partial<Bags>) => void; onClose: () => void };

export function BagCounter({ bags, tare, unit, onChange, onClose }: Props) {
  const [weight, setWeight] = useState("");
  const [count, setCount] = useState("1");
  const [error, setError] = useState("");
  const weightInput = useRef<HTMLInputElement>(null);
  const total = bagsTotal({ bags, tare });
  const empty = parseQty(tare) ?? 0;

  function add() {
    const added = parseBags(/[x×*]/i.test(weight) ? weight : `${weight} x ${count}`);
    weightInput.current?.focus();
    if (!added) return setError("Enter a weight such as 55 or 54.5, and how many bags weigh that.");
    if (bags.length + added.length > MAX_BAGS)
      return setError(`One item can have up to ${MAX_BAGS} bags. Add another item for the rest.`);
    onChange({ bags: [...bags, ...added.map(qtyInput)] });
    setWeight("");
    setCount("1");
    setError("");
  }
  const addOnEnter = (event: React.KeyboardEvent) => {
    if (event.key !== "Enter") return;
    // Enter would otherwise log the whole bill.
    event.preventDefault();
    add();
  };

  return (
    <fieldset className="bags wide">
      <legend className="sr-only">Bags</legend>
      <div className="bag-entry">
        <label>
          Bag weight{unit && ` (${unit})`}
          <input autoFocus={!bags.length} inputMode="decimal" enterKeyHint="enter" autoComplete="off" value={weight}
            ref={(input) => {
              weightInput.current = input;
              // Stops the bill being logged without a weight that was typed but not added.
              input?.setCustomValidity(weight.trim() ? "Tap Add to count this bag, or clear it." : "");
            }}
            onKeyDown={addOnEnter} onChange={(event) => setWeight(event.target.value)} />
        </label>
        <label>
          How many
          <input inputMode="numeric" autoComplete="off" value={count} onFocus={(event) => event.target.select()}
            onKeyDown={addOnEnter} onChange={(event) => setCount(event.target.value)} />
        </label>
        <button type="button" onClick={add}>Add</button>
      </div>
      {error && <p className="feedback error" role="alert">{error}</p>}
      <p className="bag-total" aria-live="polite">
        {!bags.length ? "Weigh a bag, type its weight and tap Add." : total === null ? (
          <span className="feedback error">Check the weights. Each bag must weigh more than an empty one.</span>
        ) : (
          <>
            <strong>{countBags(bags.length)}, {quantity(total)} {unit}</strong>
            {empty > 0 && (
              <small>
                {quantity(total + empty * bags.length)} {unit} less {quantity(empty * bags.length)} {unit} for empty bags
              </small>
            )}
          </>
        )}
      </p>
      {bags.length > 0 && (
        // Newest first, so the bag just added shows right under the boxes.
        <ol reversed>
          {bags.map((bag, index) => (
            <li key={index}>
              <span>{index + 1}</span>
              <input inputMode="decimal" autoComplete="off" aria-label={`Weight of bag ${index + 1}`} value={bag}
                onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
                onChange={(event) => onChange({ bags: bags.with(index, event.target.value) })} />
              <button type="button" className="delete" aria-label={`Remove bag ${index + 1}`}
                onClick={() => onChange({ bags: bags.toSpliced(index, 1) })}>×</button>
            </li>
          )).reverse()}
        </ol>
      )}
      <label>
        Weight of one empty bag{unit && ` (${unit})`}, optional
        <input inputMode="decimal" autoComplete="off" value={tare}
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
          onChange={(event) => onChange({ tare: event.target.value })} />
        <small>Taken off every bag, such as 0.5</small>
      </label>
      <button type="button" className="delete" onClick={() => {
        if (!bags.length || confirm("Remove the bag list and keep only the total?")) onClose();
      }}>Type the total instead</button>
    </fieldset>
  );
}
