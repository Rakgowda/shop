"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

let waiting = 0;
const listeners = new Set<() => void>();
function add(change: number) {
  waiting += change;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Counts as loading for as long as `pending` is true and the caller is on the page. */
export function useLoading(pending: boolean) {
  useEffect(() => {
    if (!pending) return;
    add(1);
    return () => add(-1);
  }, [pending]);
}

/** Shows while the next page is on its way. Quick pages arrive before it appears. */
export function Loader() {
  const loading = useSyncExternalStore(subscribe, () => waiting > 0, () => false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), 250);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [loading]);
  return <div role="status" className="loader">{slow && <span>Loading</span>}</div>;
}
