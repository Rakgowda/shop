import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <h1>Page not found</h1>
      <p>It may have been deleted. <Link href="/products">See all products</Link></p>
    </main>
  );
}
