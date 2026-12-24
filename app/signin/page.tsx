import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth-forms";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function SignIn() {
  if (await currentUser()) redirect("/");
  return (
    <main className="gate">
      <h1>Sign in to your shop</h1>
      <SignInForm />
      <p><Link href="/forgot">Forgot your password?</Link></p>
      <p>New here? <Link href="/signup">Create an account</Link></p>
    </main>
  );
}
