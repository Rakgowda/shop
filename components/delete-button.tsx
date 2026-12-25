"use client";

import { useTransition } from "react";
import type { Result } from "@/lib/types";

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
        start(async () => {
          const result = await action(id);
          if (result?.error) alert(result.error);
        });
      }}
    >
      {children}
    </button>
  );
}
