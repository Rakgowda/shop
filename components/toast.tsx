"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import type { Result } from "@/lib/types";
import { Icon } from "./icons";
import Link from "./link";

type Shown = Result & { id: number };
let current: Shown | null = null;
let count = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function set(next: Shown | null) {
  current = next;
  listeners.forEach((listener) => listener());
}

export const clearToast = () => { if (current) set(null); };

/**
 * Shows a result at the top of the screen, wherever the page is scrolled to.
 * Returns what the form should still show beside its button: errors, or
 * everything on pages without a toaster, such as sign in.
 */
export function showToast(result: Result): Result {
  if (!listeners.size || !(result.error || result.message)) return result;
  // An open phone keyboard can push the top of the page out of sight.
  if (matchMedia("(pointer: coarse)").matches) (document.activeElement as HTMLElement | null)?.blur();
  set({ ...result, id: ++count });
  return { ...result, message: undefined };
}

/** The message an action left behind before it sent the browser to another page. */
function takeFlash() {
  const found = document.cookie.split("; ").find((cookie) => cookie.startsWith("flash="));
  if (!found) return;
  document.cookie = "flash=; path=/; max-age=0";
  showToast({ message: decodeURIComponent(found.slice("flash=".length)) });
}

export function Toaster() {
  const toast = useSyncExternalStore(subscribe, () => current, () => null);
  const path = usePathname();
  // Also runs when an action refreshes the page it was used on, so it isn't tied to the path.
  useEffect(takeFlash);
  useEffect(() => () => { current = null; }, [path]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(clearToast, toast.error ? 10_000 : 6_000);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <div className="toaster" role="status">
      {toast && (
        <div key={toast.id} className={toast.error ? "toast error" : "toast"}>
          <Icon name={toast.error ? "alert" : "done"} />
          <p>{toast.error ?? toast.message}</p>
          {toast.billId && <Link href={`/bills/${toast.billId}`}>See bill</Link>}
          <button type="button" aria-label="Close message" onClick={clearToast}><Icon name="close" /></button>
        </div>
      )}
    </div>
  );
}
