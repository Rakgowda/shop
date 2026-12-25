const PATHS = {
  home: "M4 20V9l8-5 8 5v11h-6v-6h-4v6z",
  products: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  log: "M6 4h12v16l-3-2-3 2-3-2-3 2zM9 9h6M9 13h6",
  items: "M12 4v16M5 7h14M5 7l-3 7h6zM19 7l-3 7h6zM8 20h8",
  credit: "M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.5-6 8-6s8 2 8 6",
  expenses: "M3 7h15v13H3zM3 7l11-4v4M18 12h3v4h-3z",
  cash: "M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 9v6M18 9v6",
  reports: "M4 20h16M7 20v-7M12 20V5M17 20V10",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 100-4 2 2 0 000 4zM9 19a2 2 0 100-4 2 2 0 000 4z",
  more: "M4 7h16M4 12h16M4 17h16",
  done: "M4 12.5l5 5L20 6.5",
  alert: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.5v5.5M12 16.2v.3",
  close: "M6 6l12 12M18 6L6 18",
  scan: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8v8M12 8v8M16 8v8",
};
export type IconName = keyof typeof PATHS;

/** Always sits with a written or spoken label, so it's hidden from screen readers. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
  );
}
