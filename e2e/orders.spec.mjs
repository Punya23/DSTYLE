/** Ordering, stock, payment, refunds, cancellation and coupons, through the API. */
import crypto from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  ADDRESS, Client, mailsTo, makeProduct, mock, newPaymentId, one, orderRow, place,
  refundsFor, signedIn, signedPayment, sql, stockOf, webhook,
} from "./client.mjs";

const razorpay = { paymentMethod: "razorpay" };
const status = (admin, id, to, extra) => admin.patch(`/api/admin/orders/${id}`, { status: to, ...extra });
const subjects = async (email) => (await mailsTo(email)).map((m) => m.subject);
const refundRow = (orderId) => one(`SELECT * FROM "Refund" WHERE "orderId" = $1`, [orderId]);
const runCron = () =>
  new Client().post("/api/cron/orders", {}, { authorization: `Bearer ${process.env.CRON_SECRET}` });

/** An online order, placed and paid. */
async function paidOrder(client, items, extra = {}) {
  const { json, status: code } = await place(client, items, { ...razorpay, ...extra });
  expect(code, JSON.stringify(json)).toBe(200);
  const payment = signedPayment(json.razorpayOrderId);
  const verified = await client.post("/api/payment/verify", payment);
  return { id: json.orderId, payment, verified, paymentId: payment.razorpay_payment_id };
}

let admin;
test.beforeAll(async () => { admin = await signedIn("ADMIN"); });

test.describe("booking", () => {
  test("takes stock from the size that was ordered and no other", async () => {
    const user = await signedIn();
    const { skus: [small, medium] } = await makeProduct({ stock: 5 });
    const res = await place(user, [[medium.id, 2]]);
    expect(res.status).toBe(200);
    expect(res.json.cod).toBe(true);
    expect(await stockOf(medium.id)).toBe(3);
    expect(await stockOf(small.id)).toBe(5);
    await expect.poll(() => subjects(user.email)).toHaveLength(1);
  });

  test("refuses more than is in stock, counting the same size sent twice", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct({ stock: 3 });
    expect((await place(user, [[sku.id, 4]])).status).toBe(409);
    const split = await place(user, [[sku.id, 2], [sku.id, 2]], razorpay);
    expect(split.status).toBe(409);
    expect(split.json.problems[0].available).toBe(3);
    expect(await stockOf(sku.id)).toBe(3);
  });

  test("refuses sold-out and hidden pieces, and sizes staff pulled", async () => {
    const user = await signedIn();
    const [soldOut, hidden, pulled] = await Promise.all([
      makeProduct({ stock: 0 }), makeProduct({ visible: false }), makeProduct(),
    ]);
    await sql(`UPDATE "SKU" SET "isActive" = false WHERE id = $1`, [pulled.skus[0].id]);
    for (const { skus } of [soldOut, hidden, pulled]) {
      expect((await place(user, [[skus[0].id]])).status).toBe(409);
    }
  });

  test("ten people after the last piece: one gets it", async () => {
    const { skus: [sku] } = await makeProduct({ stock: 1 });
    const users = await Promise.all(Array.from({ length: 10 }, () => signedIn()));
    const results = await Promise.all(users.map((u) => place(u, [[sku.id]])));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(9);
    expect(await stockOf(sku.id)).toBe(0);
  });

  test("a double click makes one order", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct({ stock: 5 });
    const key = { idempotencyKey: crypto.randomUUID() };
    const results = await Promise.all([1, 2, 3].map(() => place(user, [[sku.id]], key)));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(new Set(results.map((r) => r.json.orderId)).size).toBe(1);
    expect(await stockOf(sku.id)).toBe(4);
  });

  test("a double click on the last piece is one order, not an order and an error", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct({ stock: 1 });
    const idempotencyKey = crypto.randomUUID();
    const results = await Promise.all([1, 2, 3, 4].map(() => place(user, [[sku.id]], { idempotencyKey })));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(new Set(results.map((r) => r.json.orderId)).size).toBe(1);
  });

  test("a key never opens another customer's order", async () => {
    const [a, b] = [await signedIn(), await signedIn()];
    const { skus: [sku] } = await makeProduct();
    const key = { idempotencyKey: crypto.randomUUID() };
    const first = await place(a, [[sku.id]], key);
    const second = await place(b, [[sku.id]], key);
    expect(second.json.orderId).not.toBe(first.json.orderId);
  });

  test("stops when the total on screen is out of date", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const res = await place(user, [[sku.id]], { expectedTotal: 1 });
    expect(res.status).toBe(409);
    expect(res.json.totalChanged).toBe(true);
    const quote = await user.post("/api/cart/quote", {
      items: [{ skuId: sku.id, quantity: 1 }], paymentMethod: "cod",
    });
    const ok = await place(user, [[sku.id]], { expectedTotal: quote.json.quote.total });
    expect(ok.status).toBe(200);
  });

  test("three unpaid cash orders per customer, then online only", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct({ stock: 20 });
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => place(user, [[sku.id]], { confirmRepeat: true })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(3);
    expect(await stockOf(sku.id)).toBe(17);
    // Asked first: it is the same bag as an order minutes old.
    const again = await place(user, [[sku.id]], razorpay);
    expect([again.status, again.json.repeat]).toEqual([409, true]);
    expect((await place(user, [[sku.id, 2]], razorpay)).status).toBe(200); // a different bag is not a repeat
    expect((await place(user, [[sku.id]], { ...razorpay, confirmRepeat: true })).status).toBe(200);
  });

  test("needs a sign-in and a valid address", async () => {
    const { skus: [sku] } = await makeProduct();
    expect((await place(new Client(), [[sku.id]])).status).toBe(401);
    const user = await signedIn();
    const bad = await place(user, [[sku.id]], { address: { ...ADDRESS, pincode: "12" } });
    expect(bad.status).toBe(400);
    expect(bad.json.error).toContain("pincode");
  });

  test("editing or deleting an address leaves past orders alone", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { json: { address } } = await user.post("/api/addresses", ADDRESS);
    const { json } = await place(user, [[sku.id]], { address: undefined, addressId: address.id });
    expect((await user.put(`/api/addresses/${address.id}`, { ...ADDRESS, line1: "New Road" })).status).toBe(200);
    const shipped = await one(
      `SELECT a.line1 FROM "Order" o JOIN "Address" a ON a.id = o."addressId" WHERE o.id = $1`, [json.orderId]);
    expect(shipped.line1).toBe(ADDRESS.line1);
    const book = await user.get("/api/addresses");
    expect(book.json.addresses.map((a) => a.line1)).toEqual(["New Road"]);
  });
});

test.describe("online payment", () => {
  test("holds nothing until paid, then takes stock once however often it is confirmed", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct({ stock: 5 });
    const { json } = await place(user, [[sku.id, 2]], razorpay);
    expect(await stockOf(sku.id)).toBe(5);
    const payment = signedPayment(json.razorpayOrderId);
    const captured = {
      payment: { entity: { id: payment.razorpay_payment_id, order_id: json.razorpayOrderId, method: "upi" } },
    };
    const results = await Promise.all([
      user.post("/api/payment/verify", payment), webhook("payment.captured", captured),
      user.post("/api/payment/verify", payment), webhook("payment.captured", captured),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(await stockOf(sku.id)).toBe(3);
    expect((await orderRow(json.orderId)).status).toBe("PAID");
    await expect.poll(() => subjects(user.email)).toHaveLength(1);
  });

  test("rejects a forged signature, on the browser route and the webhook", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { json } = await place(user, [[sku.id]], razorpay);
    const forged = { ...signedPayment(json.razorpayOrderId), razorpay_signature: "0".repeat(64) };
    expect((await user.post("/api/payment/verify", forged)).status).toBe(400);
    const hook = await new Client().post("/api/payment/webhook", "{}", { "x-razorpay-signature": "0".repeat(64) });
    expect(hook.status).toBe(400);
    expect((await orderRow(json.orderId)).status).toBe("PENDING");
  });

  test("two people pay for the last piece: the second is refunded in full and told", async () => {
    const { skus: [sku] } = await makeProduct({ stock: 1 });
    const [a, b] = [await signedIn(), await signedIn()];
    const [first, second] = [await place(a, [[sku.id]], razorpay), await place(b, [[sku.id]], razorpay)];
    const [payA, payB] = [signedPayment(first.json.razorpayOrderId), signedPayment(second.json.razorpayOrderId)];
    expect((await a.post("/api/payment/verify", payA)).json.success).toBe(true);

    const lost = await b.post("/api/payment/verify", payB);
    expect(lost.status).toBe(409);
    expect(lost.json.refunded).toBe(true);
    const order = await orderRow(second.json.orderId);
    expect(order.status).toBe("CANCELLED");
    await expect.poll(() => refundsFor(payB.razorpay_payment_id)).toMatchObject([
      { amount: Math.round(Number(order.totalAmount) * 100) },
    ]);
    await expect.poll(() => subjects(b.email)).toHaveLength(1);
    expect(await stockOf(sku.id)).toBe(0);
    expect((await status(admin, second.json.orderId, "CANCELLED")).status).toBe(409);
    expect(await stockOf(sku.id)).toBe(0); // the sold piece is not invented back
  });

  test("one line sells out while paying: the rest ships, that line is refunded", async () => {
    const user = await signedIn();
    const [kept, gone] = [await makeProduct({ price: 6000 }), await makeProduct({ price: 7000, stock: 1 })];
    const { json } = await place(user, [[kept.skus[0].id], [gone.skus[0].id]], razorpay);
    await sql(`UPDATE "SKU" SET stock = 0 WHERE id = $1`, [gone.skus[0].id]);
    const payment = signedPayment(json.razorpayOrderId);
    const res = await user.post("/api/payment/verify", payment);
    expect(res.json).toMatchObject({ success: true });
    expect(res.json.notice).toContain(gone.name);
    await expect.poll(() => refundsFor(payment.razorpay_payment_id)).toMatchObject([{ amount: 700000 }]);

    // Cancelling the rest gives back only what is left, and restocks only what was taken.
    expect((await status(admin, json.orderId, "CANCELLED")).status).toBe(200);
    const total = Number((await orderRow(json.orderId)).totalAmount);
    await expect
      .poll(async () => (await refundsFor(payment.razorpay_payment_id)).reduce((s, r) => s + r.amount, 0))
      .toBe(Math.round(total * 100));
    expect(await stockOf(kept.skus[0].id)).toBe(5);
    expect(await stockOf(gone.skus[0].id)).toBe(0);
  });

  test("money that lands on a cancelled order goes straight back", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { json } = await place(user, [[sku.id]], razorpay);
    await status(admin, json.orderId, "CANCELLED");
    const payment = signedPayment(json.razorpayOrderId);
    expect((await user.post("/api/payment/verify", payment)).json.refunded).toBe(true);
    await expect.poll(() => refundsFor(payment.razorpay_payment_id)).toHaveLength(1);
    expect(await stockOf(sku.id)).toBe(5);
  });

  test("staff can't mark an order paid by hand, but can ask Razorpay", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { json } = await place(user, [[sku.id]], razorpay);
    expect((await status(admin, json.orderId, "PAID")).status).toBe(409);
    expect((await admin.post(`/api/admin/orders/${json.orderId}`)).json.paid).toBe(false);
    await mock("/__test/payment", { id: newPaymentId(), order_id: json.razorpayOrderId, method: "card" });
    expect((await admin.post(`/api/admin/orders/${json.orderId}`)).json.paid).toBe(true);
    expect((await orderRow(json.orderId)).status).toBe("PAID");
    expect(await stockOf(sku.id)).toBe(4);
  });
});

test.describe("cancelling", () => {
  test("customer cancels a paid order: money, stock and coupon all go back", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct({ price: 20000 });
    const coupon = { couponCode: "WELCOME20" };
    const { id, paymentId } = await paidOrder(user, [[sku.id, 2]], coupon);
    expect(await stockOf(sku.id)).toBe(3);
    const res = await user.post(`/api/account/orders/${id}/cancel`);
    expect(res.status).toBe(200);
    expect(await stockOf(sku.id)).toBe(5);
    const order = await orderRow(id);
    expect(order.status).toBe("CANCELLED");
    await expect.poll(() => refundsFor(paymentId)).toMatchObject([
      { amount: Math.round(Number(order.totalAmount) * 100) },
    ]);
    await expect.poll(async () => (await refundRow(id)).status).toBe("PROCESSED");
    await expect.poll(() => subjects(user.email)).toHaveLength(2);
    const again = await user.post("/api/cart/quote", { items: [{ skuId: sku.id, quantity: 1 }], ...coupon });
    expect(again.json.couponError).toBeNull();
  });

  test("five cancel requests at once refund and restock once", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { id, paymentId } = await paidOrder(user, [[sku.id]]);
    const results = await Promise.all([
      ...[1, 2, 3].map(() => user.post(`/api/account/orders/${id}/cancel`)),
      ...[1, 2].map(() => status(admin, id, "CANCELLED")),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await stockOf(sku.id)).toBe(5);
    await expect.poll(async () => (await refundRow(id)).status).toBe("PROCESSED");
    expect(await refundsFor(paymentId)).toHaveLength(1);
  });

  test("not somebody else's, not after dispatch, not after 24 hours", async () => {
    const [user, stranger] = [await signedIn(), await signedIn()];
    const { skus: [sku] } = await makeProduct({ stock: 9 });
    const { json } = await place(user, [[sku.id]]);
    expect((await stranger.post(`/api/account/orders/${json.orderId}/cancel`)).status).toBe(404);
    await status(admin, json.orderId, "PACKED");
    await status(admin, json.orderId, "SHIPPED");
    expect((await user.post(`/api/account/orders/${json.orderId}/cancel`)).status).toBe(409);
    const old = await place(user, [[sku.id]], { confirmRepeat: true });
    await sql(`UPDATE "Order" SET "createdAt" = (now() at time zone 'utc') - interval '25 hours' WHERE id = $1`, [old.json.orderId]);
    expect((await user.post(`/api/account/orders/${old.json.orderId}/cancel`)).status).toBe(409);
    expect(await stockOf(sku.id)).toBe(7);
  });

  test("a cancelled order stays cancelled", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { json } = await place(user, [[sku.id]]);
    await status(admin, json.orderId, "CANCELLED");
    for (const to of ["PENDING", "PAID", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"]) {
      expect((await status(admin, json.orderId, to)).status, to).toBeGreaterThanOrEqual(400);
    }
    expect(await stockOf(sku.id)).toBe(5);
  });
});

test("staff move an order along and the customer hears about each step", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct();
  const { json } = await place(user, [[sku.id]]);
  expect((await status(admin, json.orderId, "DELIVERED")).status).toBe(409); // no skipping
  await status(admin, json.orderId, "PACKED");
  await status(admin, json.orderId, "SHIPPED", { carrier: "Blue Dart", trackingNumber: "BD123" });
  expect((await status(admin, json.orderId, "DELIVERED")).status).toBe(200);
  await expect.poll(() => subjects(user.email)).toHaveLength(3);
  const mails = await mailsTo(user.email);
  expect(mails.some((m) => m.html.includes("BD123"))).toBe(true);

  const track = await new Client().post("/api/orders/track", { reference: json.orderId.slice(-8), email: user.email });
  expect(track.json.order).toMatchObject({ status: "DELIVERED", trackingNumber: "BD123" });
});

test.describe("coupons", () => {
  test("once per customer holds across parallel checkouts, cash and online", async () => {
    const { skus: [sku] } = await makeProduct({ price: 20000, stock: 20 });
    const coupon = { couponCode: "WELCOME20" };
    const cash = await signedIn();
    await Promise.all([1, 2, 3].map(() => place(cash, [[sku.id]], coupon)));
    const { n } = await one(
      `SELECT count(*)::int n FROM "Order" WHERE "userId" = $1 AND "discountTotal" > 0`, [cash.userId]);
    expect(n).toBe(1);

    const online = await signedIn();
    const tabs = [];
    for (let i = 0; i < 3; i++) tabs.push(await place(online, [[sku.id]], { ...coupon, ...razorpay }));
    const paid = [];
    for (const tab of tabs.reverse()) {
      paid.push(await online.post("/api/payment/verify", signedPayment(tab.json.razorpayOrderId)));
    }
    expect(paid.filter((r) => r.json.success)).toHaveLength(1);
    expect(paid.filter((r) => r.json.refunded)).toHaveLength(2);
  });

  test("once per customer holds when an unpaid online checkout is followed by a cash order", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct({ price: 20000 });
    const tab = await place(user, [[sku.id]], { ...razorpay, couponCode: "WELCOME20" });
    expect((await place(user, [[sku.id]], { couponCode: "WELCOME20" })).status).toBe(200);
    const late = await user.post("/api/payment/verify", signedPayment(tab.json.razorpayOrderId));
    expect(late.json.refunded).toBe(true);
    const { n } = await one(`SELECT count(*)::int n FROM "CouponRedemption" WHERE "userId" = $1`, [user.userId]);
    expect(n).toBe(1);
  });
});

test.describe("refunds", () => {
  test("a refund the gateway turns away is kept, shown to staff and retried once", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { id, paymentId } = await paidOrder(user, [[sku.id]]);
    await mock("/__test/fail-refunds", { paymentId, on: true });
    await status(admin, id, "CANCELLED");
    await expect.poll(async () => (await refundRow(id)).status).toBe("FAILED");
    const refund = await refundRow(id);
    expect(refund.error).toContain("enough balance");

    const staff = await signedIn("STAFF");
    expect((await staff.post(`/api/admin/refunds/${refund.id}`, {})).status).toBe(403);
    await mock("/__test/fail-refunds", { paymentId, on: false });
    await Promise.all([1, 2, 3].map(() => admin.post(`/api/admin/refunds/${refund.id}`, {})));
    await expect.poll(async () => (await refundRow(id)).status).toBe("PROCESSED");
    expect(await refundsFor(paymentId)).toHaveLength(1);
  });

  test("a refund whose reply got lost is never sent twice", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const { id, paymentId } = await paidOrder(user, [[sku.id]]);
    await mock("/__test/lose-reply", { paymentId, on: true });
    await status(admin, id, "CANCELLED");
    await expect.poll(async () => (await refundRow(id)).status).toBe("FAILED");
    const refund = await refundRow(id);
    expect(refund.error).toBe("The payment gateway did not respond.");
    expect((await admin.post(`/api/admin/refunds/${refund.id}`, {})).status).toBe(409);
    expect(await refundsFor(paymentId)).toHaveLength(1);
    await mock("/__test/lose-reply", { paymentId, on: false });
    expect((await admin.post(`/api/admin/refunds/${refund.id}`, {})).status).toBe(200);
    expect(await refundsFor(paymentId)).toHaveLength(1);
    expect((await refundRow(id)).status).toBe("PROCESSED");
  });

  test("an undelivered parcel that was already part-refunded keeps the delivery charge", async () => {
    const user = await signedIn();
    const { skus: [small, medium] } = await makeProduct({ price: 1000 });
    const { json } = await place(user, [[small.id], [medium.id]], razorpay);
    await sql(`UPDATE "SKU" SET stock = 0 WHERE id = $1`, [small.id]);
    await user.post("/api/payment/verify", signedPayment(json.razorpayOrderId));
    expect(Number((await orderRow(json.orderId)).shippingTotal)).toBeGreaterThan(0);
    await status(admin, json.orderId, "PACKED");
    await status(admin, json.orderId, "SHIPPED");
    expect((await status(admin, json.orderId, "CANCELLED")).status).toBe(200);
    const rows = await sql(`SELECT amount FROM "Refund" WHERE "orderId" = $1`, [json.orderId]);
    expect(rows.map((r) => Number(r.amount))).toEqual([1000, 1000]);
  });
});

test.describe("hourly upkeep", () => {
  const age = (id, hours) =>
    sql(`UPDATE "Order" SET "createdAt" = (now() at time zone 'utc') - make_interval(hours => $2) WHERE id = $1`, [id, hours]);

  test("is closed to the public", async () => {
    expect((await new Client().post("/api/cron/orders", {})).status).toBe(401);
    expect((await new Client().post("/api/cron/orders", {}, { authorization: "Bearer undefined" })).status).toBe(401);
  });

  test("finds the payment nobody reported and closes what was never paid", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const paid = await place(user, [[sku.id]], razorpay);
    const abandoned = await place(user, [[sku.id]], razorpay);
    const fresh = await place(user, [[sku.id]], razorpay);
    await mock("/__test/payment", { id: newPaymentId(), order_id: paid.json.razorpayOrderId, method: "upi" });
    await age(paid.json.orderId, 1);
    await age(abandoned.json.orderId, 25);
    expect((await runCron()).status).toBe(200);
    expect((await orderRow(paid.json.orderId)).status).toBe("PAID");
    expect((await orderRow(abandoned.json.orderId)).status).toBe("CANCELLED");
    expect((await orderRow(fresh.json.orderId)).status).toBe("PENDING");
    expect(await stockOf(sku.id)).toBe(4);
  });

  test("an order paid while the job is running stays paid, and one Razorpay can't find waits its turn", async () => {
    const user = await signedIn();
    const { skus: [sku] } = await makeProduct();
    const slow = await place(user, [[sku.id]], razorpay);
    const late = await place(user, [[sku.id]], razorpay);
    await age(slow.json.orderId, 25);
    await age(late.json.orderId, 25);
    // Never checked goes first, so the job is still on `slow` when `late` is paid.
    await sql(`UPDATE "Order" SET "paymentCheckedAt" = '2020-01-01' WHERE id = $1`, [late.json.orderId]);
    await mock("/__test/order-fault", { orderId: slow.json.razorpayOrderId, ms: 3000, reject: true });
    const job = runCron();
    await expect.poll(async () => (await orderRow(slow.json.orderId)).paymentCheckedAt).not.toBeNull();
    expect((await user.post("/api/payment/verify", signedPayment(late.json.razorpayOrderId))).json.success).toBe(true);
    expect((await job).status).toBe(200);
    expect((await orderRow(late.json.orderId)).status).toBe("PAID");
    expect((await orderRow(slow.json.orderId)).status).toBe("PENDING"); // "can't find it" is not "not paid"
  });
});
