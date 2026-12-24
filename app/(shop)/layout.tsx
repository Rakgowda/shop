import Link from "next/link";
import { Nav } from "@/components/nav";
import { signOut } from "@/lib/actions";
import { requireUser } from "@/lib/auth";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <header className="bar">
        <Link href="/" className="shop-name">{user.shop_name}</Link>
        <Nav />
        <form action={signOut}><button>Sign out</button></form>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
