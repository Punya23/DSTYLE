import { defineConfig } from "@playwright/test";
import { assertLocalDatabase } from "./e2e/users.mjs";

/**
 * Full-stack tests: real Next.js build, real Postgres, stand-ins for Razorpay
 * and Resend. See e2e/README.md for the one-time database setup.
 *
 *   npm run test:e2e               build, start and test
 *   E2E_SKIP_BUILD=1 npm run ...   reuse the last build
 */
process.loadEnvFile("e2e/test.env");
assertLocalDatabase();

const PORT = 3210;
const start = `npx --no-install next start -p ${PORT}`;

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.spec.mjs",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 4,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Chromium ships without H.264, so the product films would log errors.
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "shop", testIgnore: "settings.spec.mjs" },
    // Switches cash on delivery off for the whole store, so it runs last and alone.
    { name: "settings", testMatch: "settings.spec.mjs", dependencies: ["shop"] },
  ],
  webServer: [
    { command: "node e2e/mock-services.mjs", url: "http://127.0.0.1:3299/__test/health" },
    {
      command: process.env.E2E_SKIP_BUILD ? start : `npm run build && ${start}`,
      url: `http://localhost:${PORT}/robots.txt`,
      timeout: 600_000,
      // Never adopt a server that is already running: it could be on the live database.
      reuseExistingServer: false,
      env: { NODE_OPTIONS: "--require ./e2e/preload.cjs" },
    },
  ],
});
