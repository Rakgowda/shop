"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { useLoading } from "./loader";

function Status() {
  const { pending } = useLinkStatus();
  useLoading(pending);
  return pending && <span className="waiting" hidden />;
}

/** A link that shows it was tapped while the next page loads. */
export default function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink {...props}>{children}<Status /></NextLink>;
}
