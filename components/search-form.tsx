"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useLoading } from "./loader";

/** Opens `action` with the form's values in the address, showing that it's loading. */
export function SearchForm({ action, className, children }: { action: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  useLoading(pending);
  return (
    <Form action={action} className={className} onSubmit={(event) => {
      event.preventDefault();
      const values = [...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]);
      start(() => router.push(`${action}?${new URLSearchParams(values)}`));
    }}>
      {children}
    </Form>
  );
}
