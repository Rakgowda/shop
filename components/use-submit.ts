"use client";

import { useState, useTransition, type FormEvent } from "react";
import type { Result } from "@/lib/actions";

/** Submits without React's automatic form reset, so typed values survive an error. */
export function useSubmit(action: (form: FormData) => Promise<Result>, onDone?: () => void) {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    start(async () => {
      const next = (await action(form)) ?? {};
      setResult(next);
      if (!next.error) onDone?.();
    });
  }
  return { result, pending, onSubmit };
}
