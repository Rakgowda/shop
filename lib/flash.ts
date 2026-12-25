import { cookies } from "next/headers";

/** Leaves a success message for the page the browser goes to next. The toaster shows it once. */
export async function flash(message: string) {
  (await cookies()).set("flash", message, { path: "/", maxAge: 30, sameSite: "lax" });
}
