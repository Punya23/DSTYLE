/** Sign-up, passwords, phone codes and order tracking. */
import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Client, mailsTo, makeProduct, one, place, signedIn, sql } from "./client.mjs";
import { PASSWORD } from "./users.mjs";

const phone = () => `+9198${Math.floor(1e7 + Math.random() * 8.9e7)}`;

test("register, confirm the email, sign in", async () => {
  const email = `new-${Date.now()}@dstyle.test`;
  const client = new Client();
  expect((await client.post("/api/auth/register", { name: "New", email, password: PASSWORD })).status).toBeLessThan(300);
  expect(await client.signIn(email)).toBeNull();
  await expect.poll(async () => (await mailsTo(email)).length).toBe(1);
  const [mail] = await mailsTo(email);
  const link = new URL(mail.html.match(/href="([^"]+token=[^"]+)"/)[1].replaceAll("&amp;", "&"));
  await client.get(link.pathname + link.search);
  expect((await client.signIn(email)).email).toBe(email);
});

test("a new password signs out every other device but not this one", async () => {
  const here = await signedIn();
  const elsewhere = new Client();
  await elsewhere.signIn(here.email);
  const next = `${PASSWORD}-next`;
  const changed = await here.put("/api/account/password", { currentPassword: PASSWORD, newPassword: next, confirmPassword: next });
  expect(changed.status, changed.text).toBe(200);
  expect((await here.get("/api/auth/session")).json?.user?.email).toBe(here.email);
  // Sessions re-check the account once a minute.
  test.setTimeout(120_000);
  await expect
    .poll(async () => (await elsewhere.get("/api/auth/session")).json?.user ?? null, { timeout: 75_000, intervals: [5_000] })
    .toBeNull();
});

test("three codes per phone, however many addresses ask", async () => {
  const number = phone();
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await new Client().post("/api/otp/send", { phone: number })).status);
  expect(codes).toEqual([200, 200, 200, 429, 429]);
});

test("guesses sent all at once still stop at five, and a code works once", async () => {
  const hash = (otp) => createHash("sha256").update(otp).digest("hex");
  const seed = (number, otp) => sql(
    `INSERT INTO "OtpToken" (id, phone, "otpHash", "expiresAt") VALUES ('c' || md5(random()::text), $1, $2, (now() at time zone 'utc') + interval '5 minutes')`,
    [number, hash(otp)]);
  const guessed = phone();
  await seed(guessed, "111111");
  await Promise.all(Array.from({ length: 12 }, (_, i) => new Client().post("/api/otp/verify", { phone: guessed, otp: String(200000 + i) })));
  expect((await one(`SELECT attempts FROM "OtpToken" WHERE phone = $1`, [guessed])).attempts).toBe(5);
  expect((await new Client().post("/api/otp/verify", { phone: guessed, otp: "111111" })).status).toBeGreaterThanOrEqual(400);

  // Again and again: the gap between two uses of one code is a millisecond wide.
  for (let i = 0; i < 20; i++) {
    const used = phone();
    await sql(`INSERT INTO "User" (id, phone, "updatedAt") VALUES ('c' || md5(random()::text), $1, now())`, [used]);
    await seed(used, "222222");
    const all = await Promise.all([1, 2, 3, 4].map(() => new Client().post("/api/otp/verify", { phone: used, otp: "222222" })));
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
  }
});

test("tracking needs the real reference and email, not wildcards", async () => {
  const user = await signedIn();
  const { skus: [sku] } = await makeProduct();
  const { json } = await place(user, [[sku.id]]);
  const track = (reference, email = user.email) => new Client().post("/api/orders/track", { reference, email });
  expect((await track(json.orderId.slice(-8))).status).toBe(200);
  expect((await track(json.orderId.slice(-8), "other@dstyle.test")).status).toBe(404);
  for (const guess of ["%%%%%%%%", "________", "a"]) expect((await track(guess)).status).toBe(400);
});
