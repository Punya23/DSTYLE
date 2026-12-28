/** Creates (or resets) one verified test user and prints its id. Local DB only. */
import pg from "pg";
import { randomBytes, scryptSync } from "node:crypto";

export const PASSWORD = "couture-2026";

export function assertLocalDatabase(url = process.env.DATABASE_URL) {
  const host = url ? new URL(url).hostname : "";
  if (!["127.0.0.1", "localhost"].includes(host)) {
    throw new Error(`Refusing to run: DATABASE_URL points at "${host || "nothing"}", not a local database.`);
  }
  return url;
}

export function hash(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 32768 * 8 * 2 });
  return `scrypt$32768$8$1$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function upsertUser(db, email, role = "CUSTOMER", name = "Test Shopper") {
  const { rows } = await db.query(
    `INSERT INTO "User" (id, email, "emailVerified", name, role, "passwordHash", "updatedAt")
     VALUES ('c' || substr(md5(random()::text || $1), 1, 24), $1, now(), $2, $3::"Role", $4, now())
     ON CONFLICT (email) DO UPDATE SET role = $3::"Role", "passwordHash" = $4, "emailVerified" = now()
     RETURNING id`,
    [email, name, role, hash(PASSWORD)]
  );
  return rows[0].id;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = new pg.Client({ connectionString: assertLocalDatabase() });
  await db.connect();
  console.log(await upsertUser(db, process.argv[2], process.argv[3]));
  await db.end();
}
