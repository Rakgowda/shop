import { Gate } from "@/components/gate";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth-forms";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Sign in" };

export default async function SignIn() {
  if (await currentUser()) redirect("/");
  return (
    <Gate title="Sign in to your shop">
      <SignInForm />
      <p><Link href="/forgot">Forgot your password?</Link></p>
      <p>New here? <Link href="/signup">Create an account</Link></p>
    </Gate>
  );
}
