"use client";

import { useState } from "react";
import { money } from "@/lib/format";

type Bar = { label: string; value: number };

/** Bars grow from a zero line, and drop below it when returns exceed sales. */
export function SalesChart({ bars, currency }: { bars: Bar[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null);
  const top = Math.max(0, ...bars.map((bar) => bar.value));
  const bottom = Math.min(0, ...bars.map((bar) => bar.value));
  const range = top - bottom || 1;
  const shown = active === null ? null : bars[active];
  return (
    <figure className="chart">
      <figcaption>
        {shown ? <><strong>{money(shown.value, currency)}</strong> {shown.label}</> : `Highest: ${money(top, currency)}`}
      </figcaption>
      <div className="plot" role="img" aria-label="Sales over time. The same numbers are in the table below."
        onPointerLeave={() => setActive(null)}>
        {bars.map((bar, index) => (
          <div key={bar.label} className={index === active ? "slot active" : "slot"}
            onPointerEnter={() => setActive(index)} onPointerDown={() => setActive(index)}>
            <div className={bar.value < 0 ? "bar-mark negative" : "bar-mark"}
              style={{
                height: `${(Math.abs(bar.value) / range) * 100}%`,
                bottom: `${((Math.min(bar.value, 0) - bottom) / range) * 100}%`,
              }} />
          </div>
        ))}
        <div className="zero" style={{ bottom: `${(-bottom / range) * 100}%` }} />
      </div>
      <div className="axis"><span>{bars[0].label}</span>{bars.length > 1 && <span>{bars.at(-1)!.label}</span>}</div>
    </figure>
  );
}
