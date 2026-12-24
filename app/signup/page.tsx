import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth-forms";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Create an account" };

export default async function SignUp() {
  if (await currentUser()) redirect("/");
  return (
    <main className="gate">
      <h1>Set up your shop</h1>
      <p>Log what you buy and sell. Stock and profit are worked out for you.</p>
      <SignUpForm />
      <p>Already have an account? <Link href="/signin">Sign in</Link></p>
    </main>
  );
}
