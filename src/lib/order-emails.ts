import { appUrl } from "@/lib/app-url";
import { COD, orderRef } from "@/lib/account";
import { POLICY_TERMS } from "@/lib/company";
import { SUPPORT_INBOX, escapeHtml } from "@/lib/email";
import { getResendClient, FROM_EMAIL } from "@/lib/resend";
import { formatPrice } from "@/lib/utils";

/**
 * Every order email after the confirmation. All of them are one short note with
 * one link, so they share one template.
 *
 * None of these throw: they run after the order has already changed, and a mail
 * outage must not turn a finished cancellation into an error on screen.
 */

interface Note {
  to: string | null | undefined;
  subject: string;
  heading: string;
  /** Plain text. Escaped here, so names and staff notes can't inject markup. */
  lines: (string | null | undefined | false)[];
  link: { href: string; label: string };
}

async function send({ to, subject, heading, lines, link }: Note): Promise<void> {
  if (!to) return;
  const resend = getResendClient();
  if (!resend) {
    console.warn(`[email] RESEND_API_KEY not set, skipping "${subject}"`);
    return;
  }

  const html = `
  <div style="max-width:560px;margin:0 auto;padding:40px 24px;font-family:Helvetica,Arial,sans-serif;color:#17130f;">
    <div style="text-align:center;margin-bottom:28px;font-family:Georgia,serif;font-size:26px;letter-spacing:6px;text-transform:uppercase;">Dstyle</div>
    <h1 style="font-family:Georgia,serif;font-weight:400;font-size:24px;margin:0 0 18px;">${escapeHtml(heading)}</h1>
    ${lines
      .filter((line): line is string => Boolean(line))
      .map((line) => `<p style="font-size:14px;line-height:1.7;color:#4c443b;">${escapeHtml(line)}</p>`)
      .join("")}
    <p style="margin:28px 0;"><a href="${escapeHtml(appUrl(link.href))}" style="display:inline-block;padding:14px 26px;background:#17130f;color:#ffffff;font-size:12px;letter-spacing:2px;text-transform:uppercase;text-decoration:none;">${escapeHtml(link.label)}</a></p>
  </div>`;

  try {
    // Resend reports a rejected send in the response body, not by throwing.
    const { error } = await resend.emails.send({ from: FROM_EMAIL, to, subject, html });
    if (error) console.error(`[email] Resend rejected "${subject}":`, error);
  } catch (err) {
    console.error(`[email] Failed to send "${subject}":`, err);
  }
}

export interface OrderNoteTarget {
  id: string;
  paymentMethod: string | null;
  user: { email: string | null };
}

const viewOrder = (id: string) => ({ href: `/account/orders/${id}`, label: "View your order" });

/** One sentence about the money, or nothing when none was taken. */
export function refundSentence(amount: number, method: "RAZORPAY" | "MANUAL"): string {
  return method === "RAZORPAY"
    ? `${formatPrice(amount)} is on its way back to your original payment method. Banks usually take ${POLICY_TERMS.refundWindow}.`
    : `We owe you ${formatPrice(amount)}. As you paid in cash, we will contact you for the account to send it to.`;
}

export function sendDispatchedEmail(
  order: OrderNoteTarget & { carrier: string | null; trackingNumber: string | null; totalAmount: unknown }
) {
  return send({
    to: order.user.email,
    subject: `Your Dstyle order ${orderRef(order.id)} is on its way`,
    heading: "Your order has been dispatched.",
    lines: [
      order.trackingNumber &&
        `${order.carrier ? `${order.carrier}, tracking` : "Tracking"} number ${order.trackingNumber}.`,
      order.paymentMethod === COD &&
        `Please keep ${formatPrice(Number(order.totalAmount))} in cash ready for the courier.`,
    ],
    link: viewOrder(order.id),
  });
}

export function sendDeliveredEmail(order: OrderNoteTarget, returnBy: string) {
  return send({
    to: order.user.email,
    subject: `Your Dstyle order ${orderRef(order.id)} has been delivered`,
    heading: "Delivered. We hope you love it.",
    lines: [
      `If something isn't right, you can ask for a return until ${returnBy}.`,
      "Loved it? A short review helps the next person choose.",
    ],
    link: viewOrder(order.id),
  });
}

export function sendCancelledEmail(order: OrderNoteTarget, reason: string, refund: string | null) {
  return send({
    to: order.user.email,
    subject: `Your Dstyle order ${orderRef(order.id)} has been cancelled`,
    heading: "Your order has been cancelled.",
    lines: [reason, refund],
    link: viewOrder(order.id),
  });
}

export function sendPartlyCancelledEmail(order: OrderNoteTarget, message: string) {
  return send({
    to: order.user.email,
    subject: `Part of your Dstyle order ${orderRef(order.id)} sold out`,
    heading: "We couldn't send everything you ordered.",
    lines: [message, "The rest of your order is confirmed and being prepared."],
    link: viewOrder(order.id),
  });
}

export function sendReturnEmail(order: OrderNoteTarget, heading: string, lines: Note["lines"]) {
  return send({
    to: order.user.email,
    subject: `Your return for Dstyle order ${orderRef(order.id)}`,
    heading,
    lines,
    link: { href: "/account/returns", label: "View your return" },
  });
}

export function sendBackInStockEmail(alert: { email: string; size: string; name: string; slug: string }) {
  return send({
    to: alert.email,
    subject: `Back in stock: ${alert.name}`,
    heading: `${alert.name} is back in size ${alert.size}.`,
    lines: ["You asked us to tell you. We only have a few, and we can't hold one for you."],
    link: { href: `/products/${alert.slug}`, label: "See the piece" },
  });
}

/** To the store's own inbox: something needs a person. */
export function sendStaffNote(orderId: string, subject: string, lines: Note["lines"]) {
  return send({
    to: SUPPORT_INBOX,
    subject: `${subject} · ${orderRef(orderId)}`,
    heading: subject,
    lines,
    link: { href: `/admin/orders/${orderId}`, label: "Open the order" },
  });
}
