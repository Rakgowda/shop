import { quantity } from "@/lib/format";
import type { Product } from "@/lib/types";

export function Stock({ product }: { product: Pick<Product, "stock" | "low_stock" | "unit"> }) {
  if (product.stock <= 0) return <span className="stock out">Out of stock</span>;
  const low = product.stock <= product.low_stock;
  return (
    <span className={low ? "stock low" : "stock"}>
      {quantity(product.stock)} {product.unit} {low ? "left, running low" : "in stock"}
    </span>
  );
}
