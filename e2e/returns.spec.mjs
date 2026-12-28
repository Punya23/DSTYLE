/** Returns: raising one, pickup, inspection and refund. */
import { expect, test } from "@playwright/test";
import {
  mailsTo, makeProduct, one, orderRow, place, refundsFor, signedIn, signedPayment, sql, stockOf,
} from "./client.mjs";

let admin;
test.beforeAll(async () => { admin = await signedIn("ADMIN"); });

async function delivered(user, items, extra = {}) {
  const { json } = await place(user, items, extra);
  let paymentId;
  if (json.razorpayOrderId) {
    const payment = signedPayment(json.razorpayOrderId);
    paymentId = payment.razorpay_payment_id;
    await user.post("/api/payment/verify", payment);
  }
  for (const status of ["PACKED", "SHIPPED", "DELIVERED"]) {
    expect((await admin.patch(`/api/admin/orders/${json.orderId}`, { status })).status).toBe(200);
  }
  const lines = await sql(`SELECT id, "skuId", quantity FROM "OrderItem" WHERE "orderId" = $1`, [json.orderId]);
  return { id: json.orderId, lines, paymentId };
}
const ask = (user, order, extra = {}) =>
  user.post("/api/account/returns", {
    orderId: order.id, reason: "Other",
    items: order.lines.map((l) => ({ orderItemId: l.id, quantity: l.quantity })), ...extra,
  });
const move = (id, body) => admin.patch(`/api/admin/returns/${id}`, body);

test("approve, pick up, receive, refund: the full path", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct({ price: 20000 });
  const order = await delivered(user, [[sku.id, 2]], { paymentMethod: "razorpay", couponCode: "WELCOME20" });
  const total = Number((await orderRow(order.id)).totalAmount);
  expect(total).toBeLessThan(40000);

  const raised = await ask(user, order);
  expect(raised.status).toBe(201);
  const id = raised.json.request?.id ?? (await one(`SELECT id FROM "ReturnRequest" WHERE "orderId" = $1`, [order.id])).id;

  expect((await move(id, { status: "REFUNDED" })).status).toBe(409); // nothing has come back yet
  expect((await move(id, { status: "APPROVED", pickupAt: "2027-01-05", carrier: "Delhivery", trackingNumber: "RT9" })).status).toBe(200);
  const page = await user.get("/account/returns");
  expect(page.text).toContain("Delhivery");
  expect(page.text).toContain("RT9");
  await move(id, { status: "PICKED_UP" });
  expect((await user.patch(`/api/account/returns/${id}`)).status).toBe(409); // too late to withdraw
  await move(id, { status: "RECEIVED" });
  expect((await move(id, { status: "REFUNDED", refundAmount: 999999 })).status).toBe(400);
  expect(await stockOf(sku.id)).toBe(3);

  const results = await Promise.all([1, 2, 3].map(() => move(id, { status: "REFUNDED" })));
  expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  expect(await stockOf(sku.id)).toBe(5);
  expect((await orderRow(order.id)).status).toBe("REFUNDED");
  await expect.poll(() => refundsFor(order.paymentId)).toMatchObject([{ amount: Math.round(total * 100) }]);
  await expect.poll(async () => (await mailsTo(user.email)).length).toBe(7);
});

test("one request per order, even when sent three times at once", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct();
  const order = await delivered(user, [[sku.id]]);
  const line = { orderItemId: order.lines[0].id, quantity: 1 };
  expect((await ask(user, order, { items: [line, line] })).status).toBe(400);
  expect((await ask(user, order, { items: [{ ...line, quantity: 2 }] })).status).toBe(400);
  const results = await Promise.all([1, 2, 3].map(() => ask(user, order)));
  expect(results.filter((r) => r.status === 201)).toHaveLength(1);
});

test("a withdrawn request can be raised again", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct();
  const order = await delivered(user, [[sku.id]]);
  await ask(user, order);
  const { id } = await one(`SELECT id FROM "ReturnRequest" WHERE "orderId" = $1`, [order.id]);
  expect((await user.patch(`/api/account/returns/${id}`)).status).toBe(200);
  expect((await ask(user, order)).status).toBe(201);
});

test("damaged piece: delivery is refunded too and it stays off sale", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct({ price: 900 });
  const order = await delivered(user, [[sku.id]]);
  await ask(user, order, { reason: "Damaged or defective" });
  const { id } = await one(`SELECT id FROM "ReturnRequest" WHERE "orderId" = $1`, [order.id]);
  for (const status of ["APPROVED", "PICKED_UP", "RECEIVED"]) await move(id, { status });
  expect((await move(id, { status: "REFUNDED", restock: false })).status).toBe(200);
  const refund = await one(`SELECT * FROM "Refund" WHERE "orderId" = $1`, [order.id]);
  const placed = await orderRow(order.id);
  expect(refund.method).toBe("MANUAL"); // cash can't go back through Razorpay
  expect(Number(refund.amount)).toBe(900 + Number(placed.shippingTotal));
  expect(await stockOf(sku.id)).toBe(4);

  expect((await admin.post(`/api/admin/refunds/${refund.id}`, { reference: "UTR12345" })).status).toBe(200);
  expect((await one(`SELECT status FROM "Refund" WHERE id = $1`, [refund.id])).status).toBe("PROCESSED");
});

test("saying no needs a reason, and the customer sees it", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct();
  const order = await delivered(user, [[sku.id]]);
  await ask(user, order);
  const { id } = await one(`SELECT id FROM "ReturnRequest" WHERE "orderId" = $1`, [order.id]);
  expect((await move(id, { status: "REJECTED" })).status).toBe(400);
  expect((await move(id, { status: "REJECTED", staffNote: "Tags were removed." })).status).toBe(200);
  expect((await user.get("/account/returns")).text).toContain("Tags were removed.");
  expect(await stockOf(sku.id)).toBe(4);
});

test("closed eight days after delivery, and never for an order still on its way", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct();
  const { json } = await place(user, [[sku.id]]);
  const line = await one(`SELECT id, quantity FROM "OrderItem" WHERE "orderId" = $1`, [json.orderId]);
  expect((await ask(user, { id: json.orderId, lines: [line] })).status).toBe(409);
  const order = await delivered(user, [[sku.id]], { confirmRepeat: true });
  await sql(`UPDATE "Order" SET "deliveredAt" = now() - interval '60 days' WHERE id = $1`, [order.id]);
  expect((await ask(user, order)).status).toBe(409);
});

test("a cash fee from before it was stored is not refunded as tax", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct({ price: 6000 });
  const order = await delivered(user, [[sku.id]]);
  await sql(`UPDATE "Order" SET "totalAmount" = "totalAmount" + 50 WHERE id = $1`, [order.id]);
  await ask(user, order);
  const { id } = await one(`SELECT id FROM "ReturnRequest" WHERE "orderId" = $1`, [order.id]);
  for (const status of ["APPROVED", "PICKED_UP", "RECEIVED", "REFUNDED"]) await move(id, { status });
  expect(Number((await one(`SELECT "refundAmount" FROM "ReturnRequest" WHERE id = $1`, [id])).refundAmount)).toBe(6000);
});
