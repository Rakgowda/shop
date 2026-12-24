import Link from "next/link";
import { addDays, bucketOf, monthStart } from "@/lib/format";

/** Shortcuts for the dates people look at most. `href` keeps the page's other filters. */
export function Periods({ today, from, to, href }: { today: string; from?: string; to?: string; href: (from: string, to: string) => string }) {
  const yesterday = addDays(today, -1);
  const periods = [
    ["Today", today, today],
    ["Yesterday", yesterday, yesterday],
    ["This week", bucketOf(today, "week"), today],
    ["This month", monthStart(today), today],
    ["Last month", monthStart(today, -1), addDays(monthStart(today), -1)],
  ];
  return (
    <p className="chips">
      {periods.map(([name, start, end]) => (
        <Link key={name} href={href(start, end)} aria-current={start === from && end === to ? "true" : undefined}>{name}</Link>
      ))}
    </p>
  );
}
