"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import type { Result } from "@/lib/types";
import { clearToast, showToast } from "./toast";

/** Runs an action and shows how it went, including when the site can't be reached. */
export async function runAction(action: () => Promise<Result>): Promise<Result> {
  try {
    return (await action()) ?? {};
  } catch (error) {
    // Moving to another page also arrives here, and has to carry on.
    unstable_rethrow(error);
    return { error: "The site didn't answer. Check your connection, then check if this was saved before trying again." };
  }
}

/** Submits without React's automatic form reset, so typed values survive an error. */
export function useSubmit(action: (form: FormData) => Promise<Result>, onDone?: (form: HTMLFormElement) => void) {
  const [result, setResult] = useState<Result>({});
  const [pending, start] = useTransition();
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    clearToast();
    start(async () => {
      const next = await runAction(() => action(form));
      setResult(showToast(next));
      if (!next.error) onDone?.(element);
    });
  }
  return { result, pending, onSubmit };
}
