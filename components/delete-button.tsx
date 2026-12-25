"use client";

import { useTransition } from "react";
import type { Result } from "@/lib/types";
import { clearToast, showToast } from "./toast";
import { runAction } from "./use-submit";

type Props = {
  id: number;
  action: (id: number) => Promise<Result>;
  confirmText: string;
  label: string;
  className?: string;
  children: React.ReactNode;
};

export function DeleteButton({ id, action, confirmText, label, className = "delete", children }: Props) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      disabled={pending}
      onClick={() => {
        if (!confirm(confirmText)) return;
        clearToast();
        start(async () => {
          showToast(await runAction(() => action(id)));
        });
      }}
    >
      {children}
    </button>
  );
}
