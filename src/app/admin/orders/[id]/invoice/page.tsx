import { InvoiceView } from "@/components/account/InvoiceView";

export const metadata = { title: "Invoice · Dstyle" };

/** Staff copy, to print and pack with the parcel. The admin layout checks the role. */
export default async function AdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="max-w-4xl p-4 sm:p-8">
      <InvoiceView where={{ id }} back={{ href: `/admin/orders/${id}`, label: "Back to order" }} />
    </div>
  );
}
