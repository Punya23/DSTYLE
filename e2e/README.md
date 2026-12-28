# End-to-end tests

Real Next.js build, real Postgres, real browser. Razorpay and Resend are
replaced by `mock-services.mjs` (port 3299), so no money moves and no email
leaves the machine. Every setting comes from `test.env`; all values are fake.

The suite writes to the database. It refuses to start unless `DATABASE_URL`
points at this machine, because the `.env` in a normal checkout is the live store.

## One-time setup

Postgres 16 or newer and Google Chrome are required (Playwright's own Chromium
cannot play the product films).

```bash
initdb -D ~/.dstyle-test-db -U dstyle
pg_ctl -D ~/.dstyle-test-db -o "-p 5598" -l ~/.dstyle-test-db/log start
createdb -h 127.0.0.1 -p 5598 -U dstyle dstyle

# Load test.env FIRST: without it, Prisma reads .env and changes the live database.
set -a; . e2e/test.env; set +a
npx prisma db push
npx prisma db seed
```

## Running

```bash
npm run test:e2e                          # build, start on port 3210, test
E2E_SKIP_BUILD=1 npm run test:e2e         # reuse the last build
npx playwright test e2e/orders.spec.mjs   # one file
```

Stop anything on port 3210 first: the suite never adopts a running server.

`curl-matrix.sh` calls every API route as a visitor, a customer and an admin and
prints status and time. It needs the app and the mock already running:

```bash
set -a; . e2e/test.env; set +a
node e2e/mock-services.mjs &
NODE_OPTIONS="--require ./e2e/preload.cjs" npx next start -p 3210 &
./e2e/curl-matrix.sh
```

## What is covered

| File | Flow |
| --- | --- |
| `orders` | Checkout, stock, payment, races, cancelling, refunds, clean-up job |
| `returns` | Return request, pickup, receipt, refund, restock |
| `admin` | Edits going live on the shop, permissions, reports |
| `accounts` | Sign-in, OTP, password reset, addresses, reviews |
| `browser` | The same journeys by clicking, on desktop and phone |
| `pages` | Every page opens without errors and fits the screen |
| `settings` | Cash on delivery switch (changes the whole shop, so it runs last) |
