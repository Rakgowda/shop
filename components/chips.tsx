"use client";

import { useEffect, useRef } from "react";

/** A row of links that swipes sideways on phones, starting with the chosen one in view. */
export function Chips({ children }: { children: React.ReactNode }) {
  const row = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const chosen = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (row.current && chosen)
      row.current.scrollLeft = chosen.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - chosen.offsetWidth) / 2;
  }, [children]);
  return <p ref={row} className="chips">{children}</p>;
}
