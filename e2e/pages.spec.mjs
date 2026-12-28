/** Every page opens, without errors in the console or the server log's 500s. */
import { expect, test } from "@playwright/test";
import { one, makeProduct, place, signedIn } from "./client.mjs";

const PUBLIC = [
  "/", "/collections", "/collections/pret", "/about", "/contact", "/faq", "/size-guide", "/style-quiz", "/track",
  "/checkout", "/policies/privacy", "/policies/terms", "/policies/shipping", "/reset-password",
];
const ACCOUNT = ["", "/orders", "/returns", "/invoices", "/addresses", "/profile", "/wishlist", "/reviews", "/recently-viewed", "/track"];
const ADMIN = ["", "/orders", "/products", "/products/new", "/collections", "/inventory", "/returns", "/returns?show=closed", "/reviews", "/coupons", "/settings"];

async function crawl(page, paths) {
  const problems = [];
  let at = "";
  page.on("pageerror", (err) => problems.push(`${at}: ${err.message}`));
  page.on("console", (msg) => {
    // Blocked CDN images, and Vercel's own scripts, which only exist on Vercel.
    if (msg.type() === "error" && !/ERR_FAILED|Failed to load resource|_vercel/.test(msg.text())) problems.push(`${at}: ${msg.text()}`);
  });
  page.on("response", (res) => { if (res.status() >= 500) problems.push(`${at}: ${res.status()} ${res.url()}`); });
  for (at of paths) {
    const res = await page.goto(at, { waitUntil: "load" });
    expect(res.status(), at).toBe(200);
    // The page hides sideways overflow, so its own width proves nothing: look for
    // text and controls that run off the edge outside anything that scrolls.
    const cut = await page.evaluate(() => {
      const scrolls = (el) => {
        for (let box = el.parentElement; box && box.tagName !== "MAIN" && box !== document.body; box = box.parentElement) {
          if (box.getAttribute("aria-hidden") === "true") return true;
          if (/auto|scroll/.test(getComputedStyle(box).overflowX) && box.scrollWidth > box.clientWidth) return true;
        }
        return false;
      };
      return [...document.querySelectorAll("p,h1,h2,h3,button,input,select,label,td,section")].find((el) => {
        const { left, right, width, height } = el.getBoundingClientRect();
        return width && height && left >= 0 && left < innerWidth && right > innerWidth + 1 && !scrolls(el);
      })?.outerHTML.slice(0, 160);
    });
    if (cut) problems.push(`${at}: runs off the screen: ${cut}`);
    const heading = page.getByRole("heading").first();
    if (at.startsWith("/admin") || at.startsWith("/account")) await expect(heading, at).toBeInViewport();
  }
  expect(problems).toEqual([]);
}
const signIn = (context, client) =>
  context.addCookies([...client.cookies].map(([name, value]) => ({ name, value, url: "http://localhost:3210" })));

test.beforeEach(async ({ context }) => {
  await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
});
test.setTimeout(180_000);

for (const [device, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1440, height: 900 }]]) {
  test.describe(device, () => {
    test.use({ viewport });
    test("shop pages", async ({ page }) => {
      const { slug } = await one(`SELECT slug FROM "Product" WHERE "isVisible" AND slug NOT LIKE 'e2e-%' LIMIT 1`);
      await crawl(page, [...PUBLIC, `/products/${slug}`]);
    });
    test("account pages", async ({ page, context }) => {
      const user = await signedIn();
      const { json } = await place(user, [[(await makeProduct()).skus[0].id]]);
      await signIn(context, user);
      await crawl(page, [...ACCOUNT, `/orders/${json.orderId}`, `/invoices/${json.orderId}`].map((p) => `/account${p}`));
    });
    test("admin pages", async ({ page, context }) => {
      const { json } = await place(await signedIn(), [[(await makeProduct()).skus[0].id]]);
      const product = await makeProduct();
      await signIn(context, await signedIn("ADMIN"));
      await crawl(page, [...ADMIN, `/orders/${json.orderId}`, `/orders/${json.orderId}/invoice`, `/products/${product.id}`].map((p) => `/admin${p}`));
    });
  });
}
