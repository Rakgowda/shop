"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const STAFF_LINKS = [
  ["/", "Home"],
  ["/products", "Products"],
  ["/log", "Log"],
];
const OWNER_LINKS = [
  ...STAFF_LINKS,
  ["/items", "Items"],
  ["/credit", "Credit"],
  ["/expenses", "Expenses"],
  ["/closing", "Cash"],
  ["/reports", "Reports"],
  ["/settings", "Settings"],
];

export function Nav({ owner }: { owner: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      {(owner ? OWNER_LINKS : STAFF_LINKS).map(([href, label]) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}>{label}</Link>
        );
      })}
    </nav>
  );
}
