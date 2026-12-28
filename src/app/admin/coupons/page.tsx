import { prisma } from "@/lib/prisma";
import { CouponManager, type AdminCoupon } from "@/components/admin/CouponManager";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

/** Decimals and Dates can't cross the server→client boundary as-is. */
async function getCoupons(): Promise<AdminCoupon[]> {
  try {
    const rows = await prisma.coupon.findMany({
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    });
    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      description: c.description,
      type: c.type,
      value: Number(c.value),
      maxDiscount: c.maxDiscount == null ? null : Number(c.maxDiscount),
      minOrder: c.minOrder == null ? null : Number(c.minOrder),
      buyQty: c.buyQty,
      getQty: c.getQty,
      startsAt: c.startsAt?.toISOString() ?? null,
      expiresAt: c.expiresAt?.toISOString() ?? null,
      usageLimit: c.usageLimit,
      perUserLimit: c.perUserLimit,
      usageCount: c.usageCount,
      isActive: c.isActive,
      firstOrderOnly: c.firstOrderOnly,
      collectionIds: c.collectionIds,
      productIds: c.productIds,
    }));
  } catch {
    return [];
  }
}

export default async function AdminCouponsPage() {
  const [coupons, collections] = await Promise.all([
    getCoupons(),
    prisma.collection.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const live = coupons.filter(
    (c) => c.isActive && (!c.expiresAt || new Date(c.expiresAt) > new Date())
  ).length;
  const redeemed = coupons.reduce((sum, c) => sum + c.usageCount, 0);

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader
        kicker="Promotions"
        title="Coupons"
        description={`${live} live · ${redeemed} total redemption${redeemed === 1 ? "" : "s"}`}
      />

      <CouponManager initial={coupons} collections={collections} />
    </div>
  );
}
