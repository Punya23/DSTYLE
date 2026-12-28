import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/account";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { ReviewToggle } from "@/components/admin/ReviewToggle";
import { Badge } from "@/components/ui/badge";

/** ponytail: newest 200, no paging. Add it when a month brings more than that. */
const LIMIT = 200;

export default async function AdminReviewsPage() {
  const reviews = await prisma.review.findMany({
    orderBy: { createdAt: "desc" },
    take: LIMIT,
    include: {
      user: { select: { name: true, email: true } },
      product: { select: { name: true, slug: true } },
    },
  });

  return (
    <div className="p-4 sm:p-8">
      <AdminPageHeader
        kicker="After-sales"
        title="Reviews"
        description="New reviews go live at once. Hide one to take it off the product page and out of the star rating."
      />
      <div className="divide-y divide-[#f2f2f2] border border-[#e0e0e0] bg-white">
        {reviews.length === 0 && (
          <p className="px-4 py-12 text-center text-[12px] font-sans text-[#888888]">No reviews yet.</p>
        )}
        {reviews.map((review) => (
          <div key={review.id} className="flex items-start justify-between gap-6 p-4">
            <div className="min-w-0">
              <p className="text-[12px] font-sans text-black">
                <span aria-label={`${review.rating} out of 5`}>
                  {"★".repeat(review.rating)}
                  {"☆".repeat(5 - review.rating)}
                </span>{" "}
                <Link
                  href={`/products/${review.product.slug}`}
                  className="font-medium underline underline-offset-2 hover:text-brand-gold-deep"
                >
                  {review.product.name}
                </Link>{" "}
                {review.isHidden && <Badge variant="red">Hidden</Badge>}
              </p>
              {review.title && (
                <p className="mt-1 text-[13px] font-sans font-medium text-black">{review.title}</p>
              )}
              <p className="mt-1 text-[12px] font-sans leading-relaxed text-[#6b6560]">{review.body}</p>
              <p className="mt-1 text-[11px] font-sans text-[#888888]">
                {review.user.name ?? review.user.email ?? "Customer"} · {formatDate(review.createdAt)}
              </p>
            </div>
            <ReviewToggle id={review.id} isHidden={review.isHidden} />
          </div>
        ))}
      </div>
    </div>
  );
}
