import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { InvoiceView } from "@/components/account/InvoiceView";

export const metadata = { title: "Invoice · Dstyle" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/");

  return (
    <InvoiceView
      where={{ id, userId: session.user.id }}
      back={{ href: "/account/invoices", label: "All invoices" }}
    />
  );
}
