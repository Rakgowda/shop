import Link from "@/components/link";
import { Loader } from "@/components/loader";
import { Nav } from "@/components/nav";
import { Toaster } from "@/components/toast";
import { signOut } from "@/lib/actions/account";
import { requireUser } from "@/lib/auth";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="frame">
      <header className="bar">
        <Link href="/" className="shop-name">{user.shop_name}</Link>
        <Nav role={user.role} />
        <form action={signOut}><button>Sign out</button></form>
      </header>
      <Loader />
      <Toaster />
      <main className="page">{children}</main>
    </div>
  );
}
