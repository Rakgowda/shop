import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";

export const metadata = { title: "Reset password" };

export default function Forgot() {
  return (
    <main className="gate">
      <h1>Reset your password</h1>
      <p>Enter the email you signed up with and we'll send you a link.</p>
      <ForgotForm />
      <p><Link href="/signin">Back to sign in</Link></p>
    </main>
  );
}
