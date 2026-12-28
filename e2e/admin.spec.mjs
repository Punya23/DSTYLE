/** What staff do in the panel, and that shoppers see it straight away. */
import { expect, test } from "@playwright/test";
import { Client, mailsTo, makeProduct, one, place, signedIn, sql, stockOf } from "./client.mjs";

let admin;
test.beforeAll(async () => { admin = await signedIn("ADMIN"); });
const guest = new Client();
const sees = (path, text) => expect.poll(async () => (await guest.get(path)).text.includes(text), { message: `${path} shows ${text}` });

/** The payload the product form sends for a product as it stands. */
async function formOf(id) {
  const { product } = (await admin.get(`/api/admin/products/${id}`)).json;
  return {
    ...product, basePrice: Number(product.basePrice), mrp: product.mrp && Number(product.mrp),
    gstRate: product.gstRate && Number(product.gstRate),
    skus: product.skus.map((s) => ({ ...s, price: Number(s.price), stockWas: s.stock })),
  };
}

test("customers and visitors are kept out of every admin page and API", async () => {
  const shopper = await signedIn();
  for (const who of [new Client(), shopper]) {
    for (const path of ["", "/orders", "/products", "/inventory", "/returns", "/reviews", "/collections", "/coupons", "/settings"]) {
      expect((await who.get(`/admin${path}`)).status, path).toBe(307);
    }
    const calls = [
      ["GET", "orders/export"], ["PATCH", "orders/x"], ["POST", "orders/x"], ["PATCH", "returns/x"],
      ["POST", "refunds/x"], ["PATCH", "reviews/x"], ["POST", "collections"], ["PATCH", "collections/x"],
      ["DELETE", "collections/x"], ["POST", "products"], ["PUT", "products/x"], ["DELETE", "products/x"],
      ["PATCH", "inventory/x"], ["PATCH", "settings"], ["POST", "coupons"], ["GET", "insights"],
    ];
    for (const [method, path] of calls) {
      const { status } = await who.call(method, `/api/admin/${path}`, method === "GET" ? undefined : {});
      expect([401, 403], `${method} ${path} gave ${status}`).toContain(status);
    }
  }
});

test("things that don't exist are 404, not 500", async () => {
  for (const [method, path, body] of [
    ["PATCH", "orders/none", { status: "PACKED" }], ["DELETE", "products/none"], ["PATCH", "returns/none", { status: "APPROVED" }],
    ["PATCH", "inventory/none", { isActive: true }], ["PATCH", "reviews/none", { isHidden: true }],
    ["PATCH", "collections/none", { name: "x" }], ["DELETE", "collections/none"], ["POST", "refunds/none", {}],
  ]) {
    expect((await admin.call(method, `/api/admin/${path}`, body)).status, `${method} ${path}`).toBe(404);
  }
});

test("a new product is live on the home, collection and product pages at once", async () => {
  for (const path of ["/", "/collections", "/collections/pret"]) await guest.get(path);
  const collection = await one(`SELECT id FROM "Collection" WHERE slug = 'pret'`);
  const slug = `live-${Date.now()}`;
  const res = await admin.post("/api/admin/products", {
    name: "Live Check", slug, description: "x", basePrice: 5000, mrp: 6000, collectionId: collection.id, tags: ["new"],
    skus: [{ size: "M", price: 5000, stock: 1, skuCode: slug }],
    images: [{ url: "/products/ivory-zardozi-saree/01.jpg", sortOrder: 0, isPrimary: true }],
  });
  expect(res.status, res.text).toBe(201);
  for (const path of ["/", "/collections", "/collections/pret"]) await sees(path, slug).toBe(true);
  await sees(`/products/${slug}`, "Live Check").toBe(true);

  const { product } = res.json;
  const form = await formOf(product.id);
  expect((await admin.put(`/api/admin/products/${product.id}`, { ...form, name: "Renamed Live" })).status).toBe(200);
  await sees(`/products/${slug}`, "Renamed Live").toBe(true);
  expect(Number((await one(`SELECT mrp FROM "Product" WHERE id = $1`, [product.id])).mrp)).toBe(6000);

  expect((await admin.put(`/api/admin/products/${product.id}`, { ...form, isVisible: false })).status).toBe(200);
  await sees("/collections", slug).toBe(false);
  await expect.poll(async () => (await guest.get(`/products/${slug}`)).status).toBe(404);
});

test("saving a product never undoes a sale made while the form was open", async () => {
  const user = await signedIn();
  const product = await makeProduct({ stock: 5 });
  const [sku] = product.skus;
  const form = await formOf(product.id);
  await place(user, [[sku.id, 3]]);
  expect((await admin.put(`/api/admin/products/${product.id}`, { ...form, description: "Typo fixed" })).status).toBe(200);
  expect(await stockOf(sku.id)).toBe(2);

  const stale = { ...form, skus: form.skus.map((s) => (s.id === sku.id ? { ...s, stock: 9 } : s)) };
  expect((await admin.put(`/api/admin/products/${product.id}`, stale)).status).toBe(409);
  expect(await stockOf(sku.id)).toBe(2);
});

test("a size added to a product is kept, and one taken out is retired or removed", async () => {
  const user = await signedIn();
  const product = await makeProduct({ stock: 5, sizes: ["S", "M"] });
  await place(user, [[product.skus[0].id]]);
  const form = await formOf(product.id);
  const added = { size: "XL", price: 6500, stock: 7, skuCode: `${product.slug}-xl`, isActive: true };
  expect((await admin.put(`/api/admin/products/${product.id}`, { ...form, skus: [...form.skus, added] })).status).toBe(200);
  const sizes = () => sql(`SELECT size, stock, "isActive" FROM "SKU" WHERE "productId" = $1 ORDER BY size`, [product.id]);
  expect(await sizes()).toEqual([
    { size: "M", stock: 5, isActive: true }, { size: "S", stock: 4, isActive: true }, { size: "XL", stock: 7, isActive: true },
  ]);

  const now = await formOf(product.id);
  await admin.put(`/api/admin/products/${product.id}`, { ...now, skus: now.skus.filter((s) => s.size === "XL") });
  expect(await sizes()).toEqual([{ size: "S", stock: 0, isActive: false }, { size: "XL", stock: 7, isActive: true }]);
});

test("two variants with the same size and colour are refused", async () => {
  const product = await makeProduct();
  const form = await formOf(product.id);
  form.skus[1] = { ...form.skus[1], size: ` ${form.skus[0].size.toLowerCase()}` };
  const res = await admin.put(`/api/admin/products/${product.id}`, form);
  expect(res.status).toBe(400);
  expect(res.json.error).toContain("same size and colour");
});

test("stock edits: stale number refused, sold out and back again live, alerts sent once", async () => {
  const { slug, skus: [sku] } = await makeProduct({ stock: 2, sizes: ["M"] });
  const edit = (stock, expectedStock) => admin.patch(`/api/admin/inventory/${sku.id}`, { stock, expectedStock });
  const canBuy = async () => /schema\.org\/InStock/.test((await guest.get(`/products/${slug}`)).text);
  await expect.poll(canBuy).toBe(true);
  expect((await edit(7, 5)).status).toBe(409);
  const email = `waiting-${Date.now()}@dstyle.test`;
  expect((await guest.post("/api/stock-alerts", { skuId: sku.id, email })).status).toBe(409); // still on sale

  expect((await edit(0, 2)).status).toBe(200);
  await expect.poll(canBuy).toBe(false);
  for (let i = 0; i < 2; i++) {
    expect((await guest.post("/api/stock-alerts", { skuId: sku.id, email: email.toUpperCase() })).status).toBe(201);
  }
  expect((await guest.post("/api/stock-alerts", { skuId: sku.id, email: "nope" })).status).toBe(400);
  expect((await guest.post("/api/stock-alerts", { skuId: "none", email })).status).toBe(404);

  expect((await edit(3, 0)).status).toBe(200);
  await expect.poll(canBuy).toBe(true);
  await expect.poll(async () => (await mailsTo(email)).length).toBe(1);
  await edit(0, 3);
  await edit(3, 0);
  await new Promise((r) => setTimeout(r, 500));
  expect(await mailsTo(email)).toHaveLength(1);
});

test("saving store settings takes no page down", async () => {
  expect((await admin.patch("/api/admin/settings", {})).status).toBe(200);
  for (const path of ["/", "/faq", "/policies/privacy", "/policies/terms", "/collections/pret"]) {
    expect((await guest.get(path)).status, path).toBe(200);
  }
  expect((await guest.get("/policies/none")).status).toBe(404);
});

test("collections: create, hide, refuse to delete one with pieces", async () => {
  const name = `Trial ${Date.now()}`;
  const made = await admin.post("/api/admin/collections", { name, description: "A test." });
  expect(made.status).toBe(201);
  const { id, slug } = made.json.collection;
  expect((await admin.post("/api/admin/collections", { name })).status).toBe(409);
  await sees("/", slug).toBe(true);
  await sees(`/collections/${slug}`, name).toBe(true);
  await admin.patch(`/api/admin/collections/${id}`, { isVisible: false });
  await sees("/", slug).toBe(false);
  const pret = await one(`SELECT id FROM "Collection" WHERE slug = 'pret'`);
  expect((await admin.delete(`/api/admin/collections/${pret.id}`)).status).toBe(409);
  expect((await admin.delete(`/api/admin/collections/${id}`)).status).toBe(200);
});

test("a hidden review leaves the page and its rating, and re-saving can't bring it back", async () => {
  const user = await signedIn();
  const product = await makeProduct();
  const { json } = await place(user, [[product.skus[0].id]]);
  for (const status of ["PACKED", "SHIPPED", "DELIVERED"]) await admin.patch(`/api/admin/orders/${json.orderId}`, { status });
  const review = { productId: product.id, rating: 1, title: "Mine", body: `Words ${product.slug} nobody should read` };
  const saved = await user.post("/api/account/reviews", review);
  expect([200, 201], saved.text).toContain(saved.status);
  const page = `/products/${product.slug}`;
  await sees(page, review.body).toBe(true);
  const { id } = await one(`SELECT id FROM "Review" WHERE "productId" = $1`, [product.id]);
  expect((await admin.patch(`/api/admin/reviews/${id}`, { isHidden: true })).status).toBe(200);
  await sees(page, review.body).toBe(false);
  await user.post("/api/account/reviews", review);
  expect((await user.delete(`/api/account/reviews/${id}`)).status).toBe(404);
  expect((await one(`SELECT "isHidden" FROM "Review" WHERE id = $1`, [id])).isHidden).toBe(true);
  await sees(page, review.body).toBe(false);
});

test("a coupon tied to a collection keeps its limits when edited", async () => {
  const code = `PRET${Date.now()}`;
  const pret = await one(`SELECT id FROM "Collection" WHERE slug = 'pret'`);
  const bridal = await one(`SELECT id FROM "Collection" WHERE slug = 'bridal'`);
  const base = { code, type: "PERCENT", value: 10, isActive: true, firstOrderOnly: false };
  const made = await admin.post("/api/admin/coupons", { ...base, collectionIds: [bridal.id] });
  expect(made.status, made.text).toBe(201);
  const { id } = await one(`SELECT id FROM "Coupon" WHERE code = $1`, [code]);
  expect((await admin.put(`/api/admin/coupons/${id}`, { ...base, value: 15 })).status).toBe(200);
  const row = await one(`SELECT "collectionIds" FROM "Coupon" WHERE id = $1`, [id]);
  expect(row.collectionIds).toEqual([bridal.id]);
  const { skus: [sku] } = await makeProduct(); // lives in pret
  const user = await signedIn();
  const quote = () => user.post("/api/cart/quote", { items: [{ skuId: sku.id, quantity: 1 }], couponCode: code });
  expect((await quote()).json.couponError).toBeTruthy();
  await admin.put(`/api/admin/coupons/${id}`, { ...base, collectionIds: [pret.id] });
  expect((await quote()).json.couponError).toBeNull();
});

test("order search and export find the same orders, and a name can't become a formula", async () => {
  const user = await signedIn();
  await sql(`UPDATE "User" SET name = '=HYPERLINK("x")' WHERE id = $1`, [user.userId]);
  const { skus: [sku] } = await makeProduct();
  const { json } = await place(user, [[sku.id]], {
    address: { name: '=HYPERLINK("x")', line1: "1", city: "Pune", state: "MH", pincode: "411001", phone: "9876543210" },
  });
  const q = encodeURIComponent(user.email);
  const list = await admin.get(`/admin/orders?q=${q}`);
  expect(list.text).toContain(json.orderId);
  expect((await admin.get(`/admin/orders?q=${q}&status=DELIVERED`)).text).not.toContain(`/admin/orders/${json.orderId}`);
  const csv = await admin.get(`/api/admin/orders/export?q=${q}`);
  expect(csv.headers.get("content-type")).toContain("text/csv");
  const rows = csv.text.trim().split("\n");
  expect(rows).toHaveLength(2);
  expect(rows[1]).toContain(user.email);
  expect(rows[1]).not.toMatch(/(^|,)"?=HYPERLINK/);
});

test("invoices open for their owner and for staff, not for other customers", async () => {
  const [user, stranger] = [await signedIn(), await signedIn()];
  const { skus: [sku] } = await makeProduct();
  const { json } = await place(user, [[sku.id]]);
  expect((await user.get(`/account/invoices/${json.orderId}`)).text).toContain(sku.skuCode);
  expect((await admin.get(`/admin/orders/${json.orderId}/invoice`)).text).toContain(sku.skuCode);
  expect((await stranger.get(`/account/invoices/${json.orderId}`)).text).not.toContain(sku.skuCode);
});
