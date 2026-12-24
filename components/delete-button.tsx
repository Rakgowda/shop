"use client";

import { useTransition } from "react";
import type { Result } from "@/lib/actions";

type Props = {
  id: number;
  action: (id: number) => Promise<Result>;
  confirmText: string;
  label: string;
  children: React.ReactNode;
};

export function DeleteButton({ id, action, confirmText, label, children }: Props) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="delete"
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
