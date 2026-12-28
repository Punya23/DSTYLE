import { NextRequest, NextResponse } from "next/server";
import { STORE_TIME_ZONE, orderRef, orderStatusLabel } from "@/lib/account";
import { orderFilter } from "@/lib/admin-orders";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** ponytail: newest 10,000 orders in memory. Add a date range if a year outgrows it. */
const MAX_ROWS = 10_000;

const HEADER = [
  "Order", "Placed", "Status", "Payment", "Customer", "Email", "Phone", "City", "State", "Pincode",
  "Items", "Subtotal", "Discount", "Coupon", "Shipping", "COD fee", "GST", "Total", "Refunded",
  "Courier", "Tracking",
];

/**
 * One CSV cell. Text that starts like a formula gets a leading quote: customers
 * type their own names, and Excel would otherwise run `=HYPERLINK(...)`.
 */
function cell(value: unknown): string {
  let text = String(value ?? "");
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The order list as a spreadsheet, honouring the filters on screen. */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.role || !["ADMIN", "STAFF"].includes(session.user.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { where } = orderFilter({
    q: req.nextUrl.searchParams.get("q"),
    status: req.nextUrl.searchParams.get("status"),
  });

  try {
    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: MAX_ROWS,
      include: {
        user: { select: { name: true, email: true, phone: true } },
        address: true,
        refunds: { select: { amount: true } },
        items: {
          select: {
            quantity: true,
            sku: { select: { size: true, color: true, product: { select: { name: true } } } },
          },
        },
      },
    });

    const placed = new Intl.DateTimeFormat("sv-SE", {
      timeZone: STORE_TIME_ZONE,
      dateStyle: "short",
      timeStyle: "short",
    });
    const rows = orders.map((o) => [
      orderRef(o.id),
      placed.format(o.createdAt),
      orderStatusLabel(o.status, o.paymentMethod),
      o.paymentMethod,
      o.address.name || o.user.name,
      o.user.email,
      o.address.phone || o.user.phone,
      o.address.city,
      o.address.state,
      o.address.pincode,
      o.items
        .map((i) => `${i.sku.product.name} (${[i.sku.size, i.sku.color].filter(Boolean).join(", ")}) x${i.quantity}`)
        .join("; "),
      Number(o.subtotal),
      Number(o.discountTotal),
      o.couponCode,
      Number(o.shippingTotal),
      Number(o.codFee),
      Number(o.taxTotal),
      Number(o.totalAmount),
      o.refunds.reduce((sum, r) => sum + Number(r.amount), 0),
      o.carrier,
      o.trackingNumber,
    ]);

    const csv = [HEADER, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
    // The byte-order mark is what makes Excel read the file as UTF-8.
    return new NextResponse(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="orders-${placed.format(new Date()).slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Export orders error:", err);
    return NextResponse.json({ error: "Could not export orders." }, { status: 500 });
  }
}
