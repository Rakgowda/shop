import Link from "next/link";
import { Nav } from "@/components/nav";
import { signOut } from "@/lib/actions/account";
import { requireUser } from "@/lib/auth";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="frame">
      <header className="bar">
        <Link href="/" className="shop-name">{user.shop_name}</Link>
        <Nav owner={user.role === "owner"} />
        <form action={signOut}><button>Sign out</button></form>
      </header>
      <main className="page">{children}</main>
    </div>
  );
}
