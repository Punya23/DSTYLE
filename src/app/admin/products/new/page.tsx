import { prisma } from "@/lib/prisma";
import { ProductForm } from "@/components/admin/ProductForm";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

export default async function NewProductPage() {
  let collections: Array<{ id: string; name: string }> = [];
  try {
    collections = await prisma.collection.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  } catch {
    // DB not available
  }

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader
        back={{ href: "/admin/products", label: "Products" }}
        title="New product"
        description="Fill in the details below. Images are uploaded immediately on selection."
      />

      <ProductForm
        mode="create"
        collections={collections}
        initial={{
          name: "",
          slug: "",
          description: "",
          collectionId: "",
          basePrice: "",
          mrp: "",
          tags: "",
          isVisible: true,
          isFeatured: false,
          material: "",
          fabric: "",
          sleeve: "",
          neck: "",
          length: "",
          careInstr: "",
          deliveryTime: "",
          priceIncludesGst: true,
          gstRate: "",
          gstExempt: false,
          hsnCode: "",
          skus: [],
          images: [],
          videos: [],
        }}
      />
    </div>
  );
}
