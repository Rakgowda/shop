import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "@/components/auth-forms";
import { isResetTokenValid } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

type Props = { searchParams: Promise<{ token?: string | string[] }> };

export default async function Reset({ searchParams }: Props) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !(await isResetTokenValid(token)))
    return (
      <main className="gate">
        <h1>This link has expired</h1>
        <p>Reset links work once and last 1 hour.</p>
        <Link href="/forgot" className="button primary">Get a new link</Link>
      </main>
    );
  return (
    <main className="gate">
      <h1>Choose a new password</h1>
      <p>This signs you out on every other device.</p>
      <ResetForm token={token} />
    </main>
  );
}
