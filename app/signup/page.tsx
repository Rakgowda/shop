import { Gate } from "@/components/gate";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth-forms";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Create an account" };

export default async function SignUp() {
  if (await currentUser()) redirect("/");
  return (
    <Gate title="Set up your shop">
      <p>Log what you buy and sell. Stock and profit are worked out for you.</p>
      <SignUpForm />
      <p>Already have an account? <Link href="/signin">Sign in</Link></p>
    </Gate>
  );
}
