import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";

const url = new URL(process.env.DATABASE_URL);
if (
  process.env.NODE_ENV === "production" ||
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
  url.search ||
  url.hash ||
  !/^\/pila_(demo|test_[a-f0-9]{32})$/.test(url.pathname)
) {
  throw new Error(
    "Seed requires a local pila_demo or isolated test database without URL options",
  );
}
const db = new pg.Client({ connectionString: url.href });
await db.connect();
try {
  await db.query("BEGIN");
  for (const role of ["admin", "staff", "customer"]) {
    const salt = randomBytes(16).toString("hex");
    const hash = scryptSync("PilaDemo24", salt, 64).toString("hex");
    await db.query(
      `INSERT INTO "User" (id,name,email,"passwordHash","updatedAt")
       VALUES ($1,$2,$3,$4,now()) ON CONFLICT (id) DO NOTHING`,
      [
        "demo-" + role,
        "Demo " + role,
        role + "@pila.example",
        "scrypt$" + salt + "$" + hash,
      ],
    );
  }
  await db.query(
    await readFile(new URL("./demo.sql", import.meta.url), "utf8"),
  );
  await db.query("COMMIT");
  console.log("Demo accounts and directory ready");
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}
