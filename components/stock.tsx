import { quantity } from "@/lib/format";
import type { Product } from "@/lib/queries";

export function Stock({ product }: { product: Product }) {
  if (product.stock <= 0) return <span className="stock out">Out of stock</span>;
  const low = product.stock <= product.low_stock;
  return (
    <span className={low ? "stock low" : "stock"}>
      {quantity(product.stock)} {product.unit} {low ? "left, running low" : "in stock"}
    </span>
  );
}
