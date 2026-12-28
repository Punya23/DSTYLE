/**
 * Stand-ins for the two paid services the order flow talks to, so the suite can
 * exercise payments, refunds and email without keys or money.
 *
 *   Razorpay  /v1/orders, /v1/orders/:id/payments, /v1/payments/:id/refund(s), /v1/refunds/:id
 *   Resend    /emails
 *
 * Test-only controls live under /__test. `e2e/preload.cjs` points the app here.
 */
import http from "node:http";
import { randomBytes } from "node:crypto";

const PORT = Number(process.env.MOCK_PORT ?? 3299);
const id = (prefix) => `${prefix}_${randomBytes(7).toString("hex")}`;

const state = { emails: [], refunds: [], orders: new Map(), payments: new Map(), failRefunds: new Set(), loseReply: new Set(), orderFaults: new Map() };

const server = http.createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const url = new URL(req.url, "http://mock");
  const send = (status, data) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(data));
  };

  if (req.method === "POST" && url.pathname === "/emails") {
    state.emails.push({ to: [body.to].flat(), subject: body.subject, html: body.html });
    return send(200, { id: id("email") });
  }

  if (req.method === "POST" && url.pathname === "/v1/orders") {
    const order = { id: id("order"), entity: "order", amount: body.amount, currency: body.currency, status: "created" };
    state.orders.set(order.id, order);
    return send(200, order);
  }

  const payments = url.pathname.match(/^\/v1\/orders\/([^/]+)\/payments$/);
  if (payments) {
    const { ms = 0, reject } = state.orderFaults.get(payments[1]) ?? {};
    await new Promise((done) => setTimeout(done, ms));
    if (reject) return send(400, { error: { code: "BAD_REQUEST_ERROR", description: "The id provided does not exist" } });
    const items = [...state.payments.values()].filter((p) => p.order_id === payments[1]);
    return send(200, { entity: "collection", count: items.length, items });
  }

  const refund = url.pathname.match(/^\/v1\/payments\/([^/]+)\/refund$/);
  if (req.method === "POST" && refund) {
    if (state.failRefunds.has(refund[1])) {
      return send(400, { error: { code: "BAD_REQUEST_ERROR", description: "Your account does not have enough balance to carry out the refund operation." } });
    }
    if (body.receipt && state.refunds.some((r) => r.payment_id === refund[1] && r.receipt === body.receipt)) {
      return send(400, { error: { code: "BAD_REQUEST_ERROR", description: "Duplicate receipt found for this refund request." } });
    }
    const row = { id: id("rfnd"), entity: "refund", payment_id: refund[1], amount: body.amount, notes: body.notes, receipt: body.receipt, status: "processed" };
    state.refunds.push(row);
    // Money sent, but the caller never hears so.
    if (state.loseReply.has(refund[1])) return req.socket.destroy();
    return send(200, row);
  }

  const sent = url.pathname.match(/^\/v1\/payments\/([^/]+)\/refunds$/);
  if (sent) {
    const items = state.loseReply.has(sent[1]) ? [] : state.refunds.filter((r) => r.payment_id === sent[1]);
    return send(200, { entity: "collection", count: items.length, items });
  }

  const known = state.refunds.find((r) => url.pathname === `/v1/refunds/${r.id}`);
  if (known) return send(200, known);

  if (url.pathname === "/__test/state") {
    return send(200, { emails: state.emails, refunds: state.refunds });
  }
  if (url.pathname === "/__test/payment") {
    // Registers a captured payment, as if the shopper paid and closed the tab.
    state.payments.set(body.id, { status: "captured", ...body });
    return send(200, { ok: true });
  }
  if (url.pathname === "/__test/fail-refunds") {
    state.failRefunds[body.on ? "add" : "delete"](body.paymentId);
    return send(200, { ok: true });
  }
  if (url.pathname === "/__test/lose-reply") {
    // While on, refunds go through but neither the reply nor the list says so.
    state.loseReply[body.on ? "add" : "delete"](body.paymentId);
    return send(200, { ok: true });
  }
  if (url.pathname === "/__test/order-fault") {
    state.orderFaults.set(body.orderId, body);
    return send(200, { ok: true });
  }
  if (url.pathname === "/__test/health") return send(200, { ok: true });
  send(404, { error: { description: `mock has no ${req.method} ${url.pathname}` } });
});

server.listen(PORT, "127.0.0.1", () => console.log(`mock services on ${PORT}`));
