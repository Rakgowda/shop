import { ProductForm } from "@/components/product-form";
import { requireOwner } from "@/lib/auth";

export const metadata = { title: "Add product" };

export default async function NewProduct() {
  await requireOwner();
  return (
    <div className="narrow">
      <h1>Add product</h1>
      <ProductForm />
    </div>
  );
}
