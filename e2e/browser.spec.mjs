/** The same flows through real Chrome: what a shopper and a staff member click. */
import { expect, test } from "@playwright/test";
import {
  ADDRESS, mailsTo, makeProduct, one, orderRow, place, refundsFor, signedIn, signedPayment, sql, stockOf,
} from "./client.mjs";
import { PASSWORD } from "./users.mjs";

/** Razorpay's sheet, minus the sheet: `open()` pays at once. Signing stays in Node. */
const RAZORPAY_STUB = `window.Razorpay = class {
  constructor(options) { this.options = options; }
  on() {}
  async open() { this.options.handler(await window.e2ePay(this.options.order_id)); }
};`;

test.beforeEach(async ({ context }) => {
  // Nothing leaves this machine, and nothing outside it can make a test flaky.
  await context.route((url) => url.hostname !== "localhost", (route) =>
    route.request().url().startsWith("https://checkout.razorpay.com/")
      ? route.fulfill({ contentType: "text/javascript", body: RAZORPAY_STUB })
      : route.abort()
  );
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.7.${rand()}.${rand()}` });
});
const rand = () => Math.floor(Math.random() * 250);

/** Hand an API client's session to the browser. */
async function asUser(context, client) {
  await context.addCookies([...client.cookies].map(([name, value]) => ({ name, value, url: "http://localhost:3210" })));
}
const size = (page, name) => page.getByRole("button", { name: new RegExp(`^Size ${name}\\b`) });

async function fillAddress(page) {
  await page.getByLabel("Full Name").fill(ADDRESS.name);
  await page.getByLabel("Address Line 1").fill(ADDRESS.line1);
  await page.getByLabel("City").fill(ADDRESS.city);
  await page.getByLabel("State").fill(ADDRESS.state);
  await page.getByLabel("Pincode").fill(ADDRESS.pincode);
  await page.getByLabel("Phone").fill(ADDRESS.phone);
}

test("sign in with the form, buy with cash, then cancel", async ({ page }) => {
  const user = await signedIn();
  const product = await makeProduct({ stock: 5 });
  await page.goto(`/products/${product.slug}`);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email Address").fill(user.email);
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByLabel("Password", { exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe(`/products/${product.slug}`); // keeps their place

  await page.getByRole("button", { name: "Buy Now" }).first().click();
  await expect(page.getByText("Please select a size").first()).toBeVisible();
  await size(page, "M").click();
  await page.getByRole("button", { name: "Buy Now" }).first().click();
  await page.waitForURL("**/checkout");
  await fillAddress(page);
  await page.getByRole("button", { name: /Cash on Delivery/ }).click();
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByRole("heading", { name: "Thank you." })).toBeVisible();
  const { id } = await one(`SELECT id FROM "Order" WHERE "userId" = $1`, [user.userId]);
  await expect(page.getByText(`#${id.slice(-8).toUpperCase()}`)).toBeVisible();
  expect(await stockOf(product.skus[1].id)).toBe(4);

  await page.getByRole("link", { name: "View My Order" }).click();
  await expect(page.getByText("Cash on delivery").first()).toBeVisible();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(page.getByText("Cancelled at your request.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
  expect(await stockOf(product.skus[1].id)).toBe(5);
});

test("pay online; when the piece sells out meanwhile the shopper is told about the refund", async ({ page, context }) => {
  const user = await signedIn();
  await asUser(context, user);
  await page.exposeFunction("e2ePay", (orderId) => signedPayment(orderId));
  const product = await makeProduct({ stock: 2 });
  const buy = async () => {
    await page.goto(`/products/${product.slug}`);
    await size(page, "S").click();
    await page.getByRole("button", { name: "Buy Now" }).first().click();
    await page.waitForURL("**/checkout");
  };
  await buy();
  await fillAddress(page);
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByRole("heading", { name: "Thank you." })).toBeVisible();

  await buy(); // the address is remembered from last time
  await expect(page.getByText(ADDRESS.line1)).toBeVisible();
  await page.route("**/api/payment/verify", async (route) => {
    await sql(`UPDATE "SKU" SET stock = 0 WHERE id = $1`, [product.skus[0].id]);
    await route.continue();
  });
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByText(/You already ordered exactly this/)).toBeVisible();
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByRole("heading", { name: "We're sorry." })).toBeVisible();
  await expect(page.getByText(/is on its way back to your original payment method/)).toBeVisible();
});

test("the colour and size picked are the ones that get ordered", async ({ page, context }) => {
  const user = await signedIn();
  await asUser(context, user);
  const product = await makeProduct({ colors: ["Red", "Blue"], stock: 4 });
  await page.goto(`/products/${product.slug}`);
  await page.getByRole("button", { name: "Blue", exact: true }).click();
  await size(page, "M").click();
  await page.getByRole("button", { name: "Buy Now" }).first().click();
  await page.waitForURL("**/checkout");
  await expect(page.getByText("M · Blue")).toBeVisible();
  await fillAddress(page);
  await page.getByRole("button", { name: /Cash on Delivery/ }).click();
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByRole("heading", { name: "Thank you." })).toBeVisible();
  const stock = {};
  for (const sku of product.skus) stock[`${sku.color} ${sku.size}`] = await stockOf(sku.id);
  expect(stock).toEqual({ "Red S": 4, "Red M": 4, "Blue S": 4, "Blue M": 3 });
});

test("quick view sells the colour that was picked, and shows it once", async ({ page, context }) => {
  const admin = await signedIn("ADMIN");
  await asUser(context, admin);
  const collection = await one(`SELECT id FROM "Collection" WHERE slug = 'pret'`);
  const slug = `quick-${crypto.randomUUID()}`;
  const created = await admin.post("/api/admin/products", {
    name: `Two Colours ${slug}`, slug, description: "x", basePrice: 5000, collectionId: collection.id,
    skus: ["Red", "Blue"].map((color) => ({ size: "M", color, price: 5000, stock: 4, skuCode: `${slug}-${color}` })),
    images: [{ url: "/products/ivory-zardozi-saree/01.jpg", sortOrder: 0, isPrimary: true }],
  });
  expect(created.status, created.text).toBe(201);
  const { product } = created.json;
  await page.goto("/collections/pret");
  await page.getByRole("button", { name: `Quick view: ${product.name}` }).click({ force: true }); // appears on hover
  const panel = page.getByRole("dialog", { name: product.name });
  await panel.getByRole("button", { name: "M · Blue" }).click();
  await panel.getByRole("button", { name: "Add to Bag" }).click();
  await expect(page.getByText("Size: M · Blue", { exact: true })).toBeVisible();
  const bag = await page.evaluate(() => JSON.parse(Object.values(localStorage).find((v) => v.includes("skuId"))).state.items);
  const blue = await one(`SELECT id FROM "SKU" WHERE "skuCode" = $1`, [`${slug}-Blue`]);
  expect(bag.map((i) => i.skuId)).toEqual([blue.id]);
});

test("a reload after a lost reply does not buy the same bag twice", async ({ page, context }) => {
  const user = await signedIn();
  await asUser(context, user);
  const product = await makeProduct({ stock: 5 });
  await page.goto(`/products/${product.slug}`);
  await size(page, "S").click();
  await page.getByRole("button", { name: "Buy Now" }).first().click();
  await page.waitForURL("**/checkout");
  await fillAddress(page);
  await page.getByRole("button", { name: /Cash on Delivery/ }).click();
  // The order goes through, but the answer never reaches the phone.
  await page.route("**/api/payment/create-order", async (route) => {
    await route.fetch();
    await route.abort();
  }, { times: 1 });
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByText("Something went wrong. Please try again.")).toBeVisible();
  expect(await stockOf(product.skus[0].id)).toBe(4);

  // On a slow phone the first press can beat the bill; the second comes after it.
  let showBill;
  const pressed = new Promise((resolve) => { showBill = resolve; });
  await page.route("**/api/cart/quote", async (route) => {
    await pressed;
    await route.continue();
  });
  await page.reload();
  await expect(page.getByText(ADDRESS.line1)).toBeVisible(); // remembered from the first try
  await page.getByRole("button", { name: /Cash on Delivery/ }).click();
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByText(/You already ordered exactly this/)).toBeVisible();
  expect(await stockOf(product.skus[0].id)).toBe(4);

  const billed = page.waitForResponse("**/api/cart/quote");
  showBill();
  await billed;
  // Meant it: the second press is a real second order.
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByRole("heading", { name: "Thank you." })).toBeVisible();
  expect(await stockOf(product.skus[0].id)).toBe(3);
});

test("an invoice prints on one page", async ({ page, context }) => {
  const user = await signedIn();
  await asUser(context, user);
  const { json } = await place(user, [[(await makeProduct()).skus[0].id]]);
  await page.goto(`/account/invoices/${json.orderId}`);
  await expect(page.getByRole("heading", { name: "Invoice", exact: true })).toBeVisible();
  const pdf = (await page.pdf({ format: "A4" })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});

test("a bag gone stale is stopped at checkout with the reason", async ({ page, context }) => {
  const user = await signedIn();
  await asUser(context, user);
  const product = await makeProduct({ stock: 1 });
  await page.goto(`/products/${product.slug}`);
  await size(page, "S").click();
  await page.getByRole("button", { name: "Buy Now" }).first().click();
  await page.waitForURL("**/checkout");
  await fillAddress(page);
  await page.getByRole("button", { name: /Cash on Delivery/ }).click();
  await sql(`UPDATE "SKU" SET stock = 0 WHERE id = $1`, [product.skus[0].id]);
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "sold out" })).toBeVisible();
  await expect(page.getByText("Sold out. Please remove it.")).toBeVisible();
});

test("sold-out size: ask to be told, staff restock, the email arrives", async ({ page, browser }) => {
  const product = await makeProduct({ stock: 3 });
  await sql(`UPDATE "SKU" SET stock = 0 WHERE id = $1`, [product.skus[0].id]);
  const email = `notify-${Date.now()}@dstyle.test`;
  await page.goto(`/products/${product.slug}`);
  await page.getByRole("button", { name: "Size S, sold out" }).click();
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Notify me" }).click();
  await expect(page.getByText("We'll email you once when size S is back.")).toBeVisible();

  const staff = await browser.newContext({ baseURL: "http://localhost:3210" });
  await asUser(staff, await signedIn("STAFF"));
  const panel = await staff.newPage();
  await panel.goto("/admin/inventory");
  await panel.getByPlaceholder(/search/i).fill(product.skus[0].skuCode);
  await panel.getByLabel("S stock", { exact: true }).fill("2");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => stockOf(product.skus[0].id)).toBe(2);
  await expect.poll(async () => (await mailsTo(email)).length).toBe(1);
  await staff.close();

  await page.reload();
  await expect(page.getByRole("button", { name: "Size S, sold out" })).toHaveCount(0);
});

test("staff edit a product in the form: live at once, MRP and stock untouched", async ({ page, context }) => {
  await asUser(context, await signedIn("ADMIN"));
  const product = await makeProduct({ stock: 5 });
  await sql(`UPDATE "Product" SET mrp = 9000 WHERE id = $1`, [product.id]);
  await page.goto(`/admin/products/${product.id}`);
  await page.getByLabel(/^Product Name/i).fill("Renamed In Panel");
  await place(await signedIn(), [[product.skus[0].id, 2]]); // sells while the form is open
  await page.getByRole("button", { name: /save|update/i }).first().click();
  await expect.poll(async () => (await one(`SELECT name FROM "Product" WHERE id = $1`, [product.id])).name).toBe("Renamed In Panel");
  expect(Number((await one(`SELECT mrp FROM "Product" WHERE id = $1`, [product.id])).mrp)).toBe(9000);
  expect(await stockOf(product.skus[0].id)).toBe(3);
  await page.goto(`/products/${product.slug}`);
  await expect(page.getByRole("heading", { name: "Renamed In Panel" }).first()).toBeVisible();
});

test("dispatch, deliver, return, collect and refund, all by clicking", async ({ page, context, browser }) => {
  const user = await signedIn();
  await asUser(context, user);
  const shop = await browser.newContext({ baseURL: "http://localhost:3210" });
  await asUser(shop, await signedIn("ADMIN"));
  const panel = await shop.newPage();
  panel.on("dialog", (d) => d.accept());

  const product = await makeProduct();
  const { json } = await place(user, [[product.skus[0].id]], { paymentMethod: "razorpay" });
  const payment = signedPayment(json.razorpayOrderId);
  await user.post("/api/payment/verify", payment);

  await panel.goto(`/admin/orders?q=${encodeURIComponent(user.email)}`);
  await panel.goto(`/admin/orders/${json.orderId}`);
  for (const status of ["PACKED", "SHIPPED", "DELIVERED"]) {
    await panel.getByRole("combobox").first().selectOption(status);
    await expect.poll(async () => (await orderRow(json.orderId)).status).toBe(status);
    await panel.reload();
  }

  await page.goto(`/account/returns/new?orderId=${json.orderId}`);
  await page.getByLabel(product.name).check();
  await page.getByLabel("Other", { exact: true }).check();
  await page.getByRole("button", { name: "Submit return request" }).click();
  await page.waitForURL("**/account/returns");

  const { id } = await one(`SELECT id FROM "ReturnRequest" WHERE "orderId" = $1`, [json.orderId]);
  const card = panel.locator(`[id="${id}"]`);
  await panel.goto("/admin/returns");
  await card.getByLabel("Pickup date").fill("2027-01-15");
  await card.getByLabel("Courier").fill("Delhivery");
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(card.getByRole("button", { name: "Mark picked up" })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Pickup on 15 January 2027 with Delhivery/)).toBeVisible();
  await card.getByRole("button", { name: "Mark picked up" }).click();
  await card.getByRole("button", { name: "Mark received" }).click();
  await card.getByRole("button", { name: /^Refund ₹6,000/ }).click();
  await expect(card).toHaveCount(0); // moved to Closed
  await expect.poll(() => refundsFor(payment.razorpay_payment_id)).toHaveLength(1);

  await page.goto(`/account/orders/${json.orderId}`);
  await expect(page.getByText(/Refund of ₹6,000/).first()).toBeVisible();
  await shop.close();
});

test("on a phone: pick a size in the sheet, buy, and ask about a sold-out one", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const user = await signedIn();
  await asUser(context, user);
  const product = await makeProduct({ stock: 3 });
  await sql(`UPDATE "SKU" SET stock = 0 WHERE id = $1`, [product.skus[0].id]);
  await page.goto(`/products/${product.slug}`);
  await page.getByRole("button", { name: "Add to Bag" }).last().click(); // the bar at the bottom
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Size S, sold out" }).click();
  await expect(sheet.getByLabel("Your email")).toHaveValue(user.email); // already known
  await sheet.getByRole("button", { name: "Notify me" }).click();
  await expect(sheet.getByRole("status")).toContainText("size S is back");
  await size(sheet, "M").click();
  await sheet.getByRole("button", { name: "Buy Now" }).click();
  await page.waitForURL("**/checkout");
  await fillAddress(page);
  await page.getByRole("button", { name: /Cash on Delivery/ }).click();
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(page.getByRole("heading", { name: "Thank you." })).toBeVisible();
  expect(await stockOf(product.skus[1].id)).toBe(2);
});
