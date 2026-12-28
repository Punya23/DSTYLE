import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  RETURN_WINDOW_DAYS,
  formatDate,
  isReturnEligible,
  orderRef,
  returnWindowClosesAt,
} from "@/lib/account";
import { variantLabel } from "@/lib/utils";
import { paidForUnits } from "@/lib/pricing";
import { AccountSection } from "@/components/account/AccountSection";
import {
  ReturnRequestForm,
  type ReturnableItem,
} from "@/components/account/ReturnRequestForm";

export const metadata = { title: "Request a return · Dstyle" };

export default async function NewReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const { orderId } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  if (!orderId) redirect("/account/orders");

  const order = await prisma.order.findFirst({
    where: { id: orderId, userId: session.user.id },
    include: {
      returns: { select: { status: true } },
      items: {
        include: {
          sku: {
            include: {
              product: {
                select: {
                  name: true,
                  images: { take: 1, orderBy: { sortOrder: "asc" }, select: { url: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!order) notFound();

  if (!isReturnEligible(order, order.returns)) {
    return (
      <AccountSection title="Request a Return">
        <div className="border border-brand-ivory-deep bg-white p-6">
          <p className="text-[12px] font-sans text-[#666666]">
            {order.returns.some((r) => r.status !== "CANCELLED")
              ? "This order already has a return request."
              : `Returns are open for ${RETURN_WINDOW_DAYS} days after delivery, and this order is outside that window.`}
          </p>
          <Link
            href={`/account/orders/${order.id}`}
            className="link-reveal mt-4 inline-block text-[10px] font-sans tracking-luxe uppercase text-brand-ink transition-colors hover:text-brand-gold-deep"
          >
            Back to order
          </Link>
        </div>
      </AccountSection>
    );
  }

  const items: ReturnableItem[] = order.items.flatMap((item) => {
    // Units that sold out were refunded already and never arrived.
    const received = item.quantity - item.cancelledQty;
    if (received <= 0) return [];
    return {
      id: item.id,
      productName: item.sku.product.name,
      size: variantLabel(item.sku),
      quantity: received,
      // After any coupon: the refund is what was paid, not the list price.
      lineTotal: paidForUnits(order, item, received),
      image: item.sku.product.images[0]?.url ?? null,
    };
  });

  return (
    <AccountSection
      title={`Return · Order ${orderRef(order.id)}`}
      description={`Return window closes ${formatDate(returnWindowClosesAt(order))}.`}
    >
      <ReturnRequestForm orderId={order.id} items={items} />
    </AccountSection>
  );
}
