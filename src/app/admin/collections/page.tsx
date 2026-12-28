import { prisma } from "@/lib/prisma";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { CollectionManager } from "@/components/admin/CollectionManager";

export default async function AdminCollectionsPage() {
  const rows = await prisma.collection.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader kicker="Catalogue" title="Collections" />
      <CollectionManager
        collections={rows.map(({ _count, id, name, slug, description, bannerImage, sortOrder, isVisible }) => ({
          id,
          name,
          slug,
          description,
          bannerImage,
          sortOrder,
          isVisible,
          products: _count.products,
        }))}
      />
    </div>
  );
}
