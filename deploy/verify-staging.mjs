import assert from "node:assert/strict";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
const checkRateLimit = args.includes("--check-rate-limit");
const checkDbGrants = args.includes("--check-db-grants");

if (!target) {
  throw new Error(
    "Usage: node deploy/verify-staging.mjs https://<domain> [--check-rate-limit] [--check-db-grants]",
  );
}

const originUrl = new URL(target);
assert.equal(originUrl.protocol, "https:", "Target origin must use HTTPS");
assert.equal(
  originUrl.href,
  originUrl.origin + "/",
  "Pass a bare origin (no path, query, fragment or credentials)",
);
const origin = originUrl.origin;

const healthRes = await fetch(origin + "/health", { cache: "no-store" });
assert.equal(healthRes.status, 200, "/health status");
assert.deepEqual(await healthRes.json(), {
  status: "OK",
  database: "Connected",
});
console.log("OK /health");

const dirRes = await fetch(origin + "/api/directory", { cache: "no-store" });
assert.equal(dirRes.status, 200, "/api/directory status");
assert.match(dirRes.headers.get("cache-control") ?? "", /no-store/);
const dirJson = await dirRes.json();
assert(Array.isArray(dirJson?.branches), "/api/directory branches array");
console.log("OK /api/directory");

for (const pagePath of ["/app", "/auth.html", "/directory"]) {
  const res = await fetch(origin + pagePath, { cache: "no-store" });
  assert.equal(res.status, 200, pagePath + " status");
  const hsts = res.headers.get("strict-transport-security") ?? "";
  assert.match(hsts, /max-age=31536000/, pagePath + " HSTS header");
  const csp = res.headers.get("content-security-policy") ?? "";
  assert.match(csp, /default-src 'none'/, pagePath + " CSP header");
  assert.equal(
    res.headers.get("x-content-type-options"),
    "nosniff",
    pagePath + " X-Content-Type-Options",
  );
  assert.equal(
    res.headers.get("referrer-policy"),
    "no-referrer",
    pagePath + " Referrer-Policy",
  );
  assert.equal(
    res.headers.get("x-frame-options"),
    "DENY",
    pagePath + " X-Frame-Options",
  );
  const altSvc = res.headers.get("alt-svc") ?? "";
  assert(
    !/\bh3\b/i.test(altSvc),
    pagePath + " must not advertise h3 without UDP 443",
  );
  if (pagePath === "/auth.html") {
    assert.match(
      res.headers.get("cache-control") ?? "",
      /no-store/,
      "/auth.html Cache-Control",
    );
  }
  console.log("OK", pagePath, "headers");
}

if (checkRateLimit) {
  const statuses = [];
  for (let i = 1; i <= 11; i++) {
    const res = await fetch(origin + "/api/live/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pila": "1",
        "X-Forwarded-For": `198.51.100.${i}`,
      },
      body: "{}",
    });
    statuses.push(res.status);
  }
  assert.deepEqual(
    statuses,
    [...Array(10).fill(400), 429],
    "Expected 10x400 then 429 with rotating X-Forwarded-For",
  );
  console.log("OK rate-limit spoofed X-Forwarded-For resistance");
}

if (checkDbGrants) {
  const url = process.env.RUNTIME_DATABASE_URL;
  assert(url, "Set RUNTIME_DATABASE_URL when passing --check-db-grants");
  const { Client } = createRequire(
    new URL("../backend/package.json", import.meta.url),
  )("pg");
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("SELECT 1");
    for (const sql of [
      "CREATE TABLE _pila_grant_probe(id int)",
      'SELECT count(*) FROM "_prisma_migrations"',
    ]) {
      let code;
      try {
        await client.query(sql);
      } catch (err) {
        code = err?.code;
      }
      assert.equal(
        code,
        "42501",
        `Expected permission denied (42501) for: ${sql}`,
      );
    }
    console.log("OK pila_runtime database grant restrictions");
  } finally {
    await client.end();
  }
}

console.log("Staging verification passed for", origin);
