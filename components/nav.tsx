"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import type { User } from "@/lib/types";
import { Icon, type IconName } from "./icons";

type Item = [href: string, label: string, icon: IconName];
const STAFF_LINKS: Item[] = [
  ["/", "Home", "home"],
  ["/products", "Products", "products"],
  ["/log", "Log", "log"],
];
const OWNER_LINKS: Item[] = [
  ...STAFF_LINKS,
  ["/credit", "Credit", "credit"],
  ["/items", "Items", "items"],
  ["/expenses", "Expenses", "expenses"],
  ["/closing", "Cash", "cash"],
  ["/reports", "Reports", "reports"],
  ["/settings", "Settings", "settings"],
];
const OWNER_ONLY = ["/items", "/reports", "/settings"];
const MANAGER_LINKS = OWNER_LINKS.filter(([href]) => !OWNER_ONLY.includes(href));
const LINKS = { owner: OWNER_LINKS, manager: MANAGER_LINKS, staff: STAFF_LINKS };
/** How many links fit in the bar under a phone screen, next to "More". */
const TABS = 4;

export function Nav({ role }: { role: User["role"] }) {
  const path = usePathname();
  const more = useRef<HTMLDialogElement>(null);
  const links = LINKS[role];
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const link = ([href, label, icon]: Item) => (
    <Link key={href} href={href} aria-current={isActive(href) ? "page" : undefined}
      onClick={() => more.current?.close()}>
      <Icon name={icon} />{label}
    </Link>
  );
  const rest = links.slice(TABS);
  return (
    <>
      <nav className="side" aria-label="Main">{links.map(link)}</nav>
      <nav className="tabs" aria-label="Main">
        {links.slice(0, TABS).map(link)}
        {rest.length > 0 && (
          <>
            <button type="button" aria-haspopup="dialog" className={rest.some(([href]) => isActive(href)) ? "current" : ""}
              onClick={() => more.current?.showModal()}>
              <Icon name="more" />More
            </button>
            <dialog ref={more} className="sheet" aria-label="More pages"
              // The dialog itself is only hit when the tap lands outside its contents.
              onClick={(event) => event.target === event.currentTarget && more.current?.close()}>
              <div>
                {rest.map(link)}
                <button type="button" onClick={() => more.current?.close()}>Close</button>
              </div>
            </dialog>
          </>
        )}
      </nav>
    </>
  );
}
