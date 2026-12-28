/** Store-wide switches. Runs after everything else: it changes the shop for everybody. */
import { expect, test } from "@playwright/test";
import { makeProduct, place, signedIn } from "./client.mjs";

test("cash on delivery can be limited and switched off", async () => {
  const [admin, user] = [await signedIn("ADMIN"), await signedIn()];
  const { skus: [sku], slug } = await makeProduct({ price: 6000 });
  const { settings } = (await admin.get("/api/admin/settings")).json;
  const original = Object.fromEntries(Object.entries(settings).filter(([k]) => !["id", "updatedAt", "createdAt"].includes(k)));
  const save = async (change) => {
    const res = await admin.patch("/api/admin/settings", { ...original, ...change });
    expect(res.status, res.text).toBe(200);
  };
  const quote = async () => (await user.post("/api/cart/quote", { items: [{ skuId: sku.id, quantity: 1 }] })).json;

  try {
    await save({ codMaxOrder: 5000 });
    expect((await quote()).codBlocked).toBeTruthy();
    expect((await place(user, [[sku.id]])).status).toBe(409);
    await save({ codEnabled: false, codMaxOrder: 0 });
    expect((await place(user, [[sku.id]])).status).toBe(409);
    expect((await place(user, [[sku.id]], { paymentMethod: "razorpay" })).status).toBe(200);
    await expect.poll(async () => (await user.get(`/products/${slug}`)).text.toLowerCase().includes("cash on delivery")).toBe(false);
  } finally {
    await save({});
  }
  expect((await place(user, [[sku.id]])).status).toBe(200);
});
