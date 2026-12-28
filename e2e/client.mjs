/** Small HTTP + DB client shared by the API tests. */
import crypto from "node:crypto";
import pg from "pg";
import { PASSWORD, assertLocalDatabase, upsertUser } from "./users.mjs";

export const BASE = process.env.BASE ?? "http://localhost:3210";
export const MOCK = `http://127.0.0.1:${process.env.MOCK_PORT ?? 3299}`;

export const db = new pg.Pool({ connectionString: assertLocalDatabase(), max: 4 });
export const sql = async (text, params) => (await db.query(text, params)).rows;
export const one = async (text, params) => (await sql(text, params))[0];

const randomIp = () => `10.${[0, 0, 0].map(() => crypto.randomInt(250)).join(".")}`;

/** A caller with its own cookies and its own IP, so rate limits don't bleed between tests. */
export class Client {
  cookies = new Map();
  ip = randomIp();

  async call(method, path, body, headers = {}) {
    const res = await fetch(BASE + path, {
      method,
      redirect: "manual",
      headers: {
        "x-forwarded-for": this.ip,
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(body && !(body instanceof URLSearchParams) ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: body instanceof URLSearchParams || typeof body === "string" ? body : body && JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair.indexOf("=");
      this.cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* HTML or CSV */ }
    return { status: res.status, json, text, headers: res.headers };
  }
  get = (path) => this.call("GET", path);
  post = (path, body, headers) => this.call("POST", path, body, headers);
  put = (path, body) => this.call("PUT", path, body);
  patch = (path, body) => this.call("PATCH", path, body);
  delete = (path, body) => this.call("DELETE", path, body);

  async signIn(email, password = PASSWORD) {
    const { json } = await this.get("/api/auth/csrf");
    await this.post("/api/auth/callback/password", new URLSearchParams({ csrfToken: json.csrfToken, email, password }));
    const session = await this.get("/api/auth/session");
    return session.json?.user ?? null;
  }
}

export async function signedIn(role = "CUSTOMER") {
  const email = `${role.toLowerCase()}-${crypto.randomBytes(6).toString("hex")}@dstyle.test`;
  const id = await upsertUser(db, email, role);
  const client = new Client();
  const user = await client.signIn(email);
  if (!user) throw new Error(`could not sign in ${email}`);
  return Object.assign(client, { email, userId: id });
}

/** A visible product of our own, so tests never fight over the real catalogue's stock. */
export async function makeProduct({ stock = 5, price = 6000, sizes = ["S", "M"], colors = [null], name = "E2E Kurta", visible = true } = {}) {
  const tag = crypto.randomBytes(5).toString("hex");
  const collection = await one(`SELECT id FROM "Collection" WHERE slug = 'pret'`);
  const { id, slug } = await one(
    `INSERT INTO "Product" (id, name, slug, description, "basePrice", "collectionId", "isVisible", "createdAt", "updatedAt")
     -- Old, so test pieces don't push real ones off the "new in" shelves.
     VALUES ($1, $2, $3, 'A test piece.', $4, $5, $6, '2020-01-01', now()) RETURNING id, slug`,
    [`c${tag}product0000000`, `${name} ${tag}`, `e2e-${tag}`, price, collection.id, visible]
  );
  await sql(
    `INSERT INTO "ProductImage" (id, "productId", url, "isPrimary") VALUES ($1, $2, '/products/ivory-zardozi-saree/01.jpg', true)`,
    [`c${tag}image00000000`, id]
  );
  const skus = [];
  for (const color of colors) for (const size of sizes) {
    const n = skus.length;
    skus.push(await one(
      `INSERT INTO "SKU" (id, "productId", size, color, "skuCode", stock, price, "sortOrder")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, size, color, "skuCode"`,
      [`c${tag}sku${String(n).padStart(9, "0")}`, id, size, color, `E2E-${tag}-${n}`, stock, price, n]
    ));
  }
  return { id, slug, name: `${name} ${tag}`, price, skus };
}

export const stockOf = async (skuId) => (await one(`SELECT stock FROM "SKU" WHERE id = $1`, [skuId])).stock;
export const orderRow = (id) => one(`SELECT * FROM "Order" WHERE id = $1`, [id]);

export const ADDRESS = {
  name: "Asha Test", line1: "12 Sample Lane", line2: "", city: "Mumbai",
  state: "Maharashtra", pincode: "400001", phone: "+91 98765 43210",
};

export const place = (client, items, extra = {}) =>
  client.post("/api/payment/create-order", {
    items: items.map(([skuId, quantity = 1]) => ({ skuId, quantity })),
    address: ADDRESS, paymentMethod: "cod", ...extra,
  });

const hmac = (secret, text) => crypto.createHmac("sha256", secret).update(text).digest("hex");
export const newPaymentId = () => `pay_${crypto.randomBytes(7).toString("hex")}`;

/** What Razorpay's checkout hands back to the browser after a successful payment. */
export function signedPayment(razorpayOrderId, paymentId = newPaymentId()) {
  return {
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: hmac(process.env.RAZORPAY_KEY_SECRET, `${razorpayOrderId}|${paymentId}`),
  };
}

export function webhook(event, payload) {
  const raw = JSON.stringify({ event, payload });
  return new Client().post("/api/payment/webhook", raw, {
    "content-type": "application/json",
    "x-razorpay-signature": hmac(process.env.RAZORPAY_WEBHOOK_SECRET, raw),
  });
}

export const mock = async (path, body) =>
  (await fetch(MOCK + path, { method: body ? "POST" : "GET", body: body && JSON.stringify(body) })).json();

export const mailsTo = async (email) => (await mock("/__test/state")).emails.filter((m) => m.to.includes(email));
export const refundsFor = async (paymentId) => (await mock("/__test/state")).refunds.filter((r) => r.payment_id === paymentId);
