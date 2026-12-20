import { verifyHttps } from "./https.mjs";
import { audit, verifyAuditGate } from "./operations.mjs";
import { verifyRecovery } from "./recovery.mjs";
import { createServer } from "node:http";
import { verifyLive } from "./live.mjs";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";

import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { chromium, firefox, webkit } from "playwright";

const backend = new URL("../../backend/", import.meta.url);
const requireBackend = createRequire(new URL("package.json", backend));
const { Client } = requireBackend("pg");
const parser = requireBackend("@apidevtools/swagger-parser");
const Ajv = requireBackend("ajv");
const spec = await parser.validate(
  fileURLToPath(new URL("../docs/openapi.yaml", backend)),
);
const ajv = new Ajv();
async function checkedJson(response, path = "/api/directory") {
  const schema =
    spec.paths[path].get.responses[response.status].content["application/json"]
      .schema;
  const data = await response.json();
  assert(ajv.validate(schema, data), ajv.errorsText());
  return data;
}
const connection = new URL(process.env.PILA_TEST_DATABASE_URL);
assert(["postgres:", "postgresql:"].includes(connection.protocol));
assert(["localhost", "127.0.0.1", "[::1]"].includes(connection.hostname));
assert.equal(connection.search, "", "Use a local URL without query options");
const admin = new Client({ connectionString: connection.href });
const database = "pila_test_" + randomUUID().replaceAll("-", "");
connection.pathname = "/" + database;
const db = new Client({ connectionString: connection.href });
let server, browser;
const inbox = [];
let rejectMail = false;
let appOrigin = "http://pila.test";
const mail = createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/emails") {
    res.writeHead(404).end();
    return;
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  if (rejectMail) {
    res.writeHead(503, { "Content-Type": "application/json" }).end(
      JSON.stringify({
        name: "application_error",
        message: "Delivery unavailable",
      }),
    );
    return;
  }
  inbox.push(JSON.parse(body));
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ id: randomUUID() }));
});
function linkFor(address, key) {
  const message = inbox.findLast(
    (m) => [m.to].flat().includes(address) && m.html.includes("?" + key + "="),
  );
  assert(message, "No test mail for " + address);
  const link = new URL(message.html.match(/href="([^"]+)"/)[1]);
  assert.equal(link.origin, appOrigin);
  assert(link.searchParams.has(key));
  return link.pathname + link.search;
}
async function stop() {
  if (server && server.exitCode === null && server.pid) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}
async function start(production = false, origin) {
  await stop();
  if (production && process.env.PILA_RELEASE_BACKEND)
    console.log("Starting packaged backend in production mode");
  appOrigin = origin ?? (production ? "https://pila.test" : "http://pila.test");
  server = spawn(process.execPath, ["build/src/server.js"], {
    cwd:
      production && process.env.PILA_RELEASE_BACKEND
        ? process.env.PILA_RELEASE_BACKEND
        : backend,
    env: {
      ...process.env,
      DATABASE_URL: connection.href,
      RESEND_API_KEY: "test-only",
      RESEND_FROM: "test@pila.example",
      RESEND_BASE_URL: "http://127.0.0.1:" + mail.address().port,
      NODE_ENV: production ? "production" : "test",
      APP_BASE_URL: appOrigin,
      HOST: "127.0.0.1",
      PORT: "0",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  return await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("exit", () =>
      reject(new Error("Server exited during startup")),
    );
    server.stdout.on("data", (line) => {
      const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (url) resolve(url[0]);
    });
  });
}
await admin.connect();
try {
  await admin.query("CREATE DATABASE " + database);
  await db.connect();
  mail.listen(0, "127.0.0.1");
  await once(mail, "listening");
  const origin = await start();
  const endpoint = origin + "/api/directory";
  assert.deepEqual(
    await checkedJson(await fetch(origin + "/health"), "/health"),
    {
      status: "OK",
      database: "Connected",
    },
  );
  for (const [path, method, status, message] of [
    ["?extra=1", "GET", 400, "Unexpected parameters or body"],
    ["", "POST", 405, "Method not allowed"],
    ["/missing", "GET", 404, "Not found"],
  ]) {
    const response = await fetch(endpoint + path, { method });
    assert.equal(response.status, status);
    if (status === 405)
      assert.equal(response.headers.get("allow"), "GET, HEAD");
    const body = await response.json();
    assert(ajv.validate(spec.components.schemas.Error, body));
    assert.deepEqual(body, { error: message });
  }
  const unavailable = await fetch(endpoint);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await checkedJson(unavailable), {
    error: "Directory unavailable",
  });
  const engine = { chromium, firefox, webkit }[
    process.env.PILA_BROWSER ?? "chromium"
  ];
  assert(engine, "Choose chromium, firefox or webkit");
  browser = await engine.launch({
    executablePath: engine === chromium ? process.env.CHROME_PATH : undefined,
  });
  console.log("Testing", engine.name(), browser.version());
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const click = (name) => page.getByRole("button", { name }).click();
  await page.goto(origin + "/directory");
  await page.getByText("Couldn’t load branches").waitFor();
  const run = (...args) =>
    execFileSync(process.execPath, args, {
      cwd: backend,
      env: { ...process.env, DATABASE_URL: connection.href },
      stdio: "inherit",
    });
  const migrate = () =>
    run(
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--config",
      "prisma7.config.ts",
    );
  migrate();
  await click("Try again");
  await page.getByText("No branches listed yet").waitFor();
  const setupEmail = "operator@example.test";
  const setupCall = (action, body) =>
    fetch(origin + "/api/live/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Pila": "1" },
      body: JSON.stringify(body),
    });
  assert.equal(
    (
      await setupCall("register", {
        email: setupEmail,
        name: "First owner",
        password: "local-setup-password",
      })
    ).status,
    202,
  );
  const setup = () => run("build/src/bootstrap.js", setupEmail, "First studio");
  assert.throws(setup);
  assert.equal(
    (
      await setupCall("verify-email", {
        token: new URL(linkFor(setupEmail, "verify"), origin).searchParams.get(
          "verify",
        ),
      })
    ).status,
    200,
  );
  setup();
  assert.throws(setup);
  const owner = await db.query(
    `SELECT m.role, o.id FROM "OrganizationMembership" m JOIN "Organization" o ON m."organizationId"=o.id JOIN "User" u ON u.id=m."userId" WHERE u.email=$1`,
    [setupEmail],
  );
  assert.deepEqual(
    owner.rows.map((m) => m.role),
    ["ADMIN"],
  );
  await db.query('DELETE FROM "Organization" WHERE id=$1', [owner.rows[0].id]);
  await db.query('DELETE FROM "User" WHERE email=$1', [setupEmail]);
  console.log(
    "Unseeded first admin, verification guard and second bootstrap refusal passed",
  );
  run("prisma/seed.mjs");
  run("prisma/seed.mjs");
  const accounts = await db.query(`SELECT email, role, "branchId" FROM "User" u
    LEFT JOIN "OrganizationMembership" m ON m."userId" = u.id
    LEFT JOIN "BranchStaffAssignment" a ON a."userId" = u.id ORDER BY email`);
  assert.deepEqual(accounts.rows, [
    { email: "admin@pila.example", role: "ADMIN", branchId: null },
    { email: "customer@pila.example", role: null, branchId: null },
    { email: "staff@pila.example", role: "STAFF", branchId: "east" },
  ]);
  await db.query(`INSERT INTO "BranchService" (id,"branchId","serviceId",price,"durationMinutes","updatedAt")
    VALUES ('wrong-org','east','diagnostic',10,10,now())`);
  const head = await fetch(endpoint, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  assert.equal(head.headers.get("cache-control"), "no-store");
  const { branches } = await checkedJson(await fetch(endpoint));
  assert.deepEqual(
    branches.map((b) => b.id),
    ["central", "east", "west"],
  );
  assert.deepEqual(branches[1], {
    id: "east",
    name: "East Wing",
    address: "12 Park Avenue, Makati",
    organization: { id: "studio", name: "Northstar Studio" },
    operatingHours: [
      { weekday: "MONDAY", opensAt: "09:00", closesAt: "12:00" },
      { weekday: "MONDAY", opensAt: "13:00", closesAt: "17:00" },
    ],
    services: [
      {
        branchServiceId: "east-portrait",
        name: "Portrait session",
        durationMinutes: 45,
      },
    ],
  });
  await click("Refresh");
  const search = page.getByRole("searchbox");
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    await page.getByText("East Wing").waitFor();
    if (process.env.PREVIEW)
      await page.screenshot({
        path: process.env.PREVIEW + "/directory" + width + ".png",
        fullPage: true,
      });
    await search.fill("retouch");
    await click("Show all branches");
    await search.fill("NORTHSTAR portrait Makati");
    assert.equal(await page.locator(".directory-card").count(), 1);
    await click(/East Wing/);
    const details = page.getByRole("dialog");
    await details.getByText("45 min").waitFor();
    await details.getByText("13:00 – 17:00").waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.keyboard.press("Escape");
    await search.fill("");
    await click(/West Wing/);
    await details.getByText("Hours unavailable").waitFor();
    await details.getByText("No services listed").waitFor();
    await click("Close dialog");
  }
  await search.fill("Makati portrait");
  await page.reload();
  await page.getByText("East Wing").waitFor();
  assert.equal(await search.inputValue(), "Makati portrait");
  assert.equal(await page.locator(".directory-card").count(), 1);
  await db.query(
    `UPDATE "BranchOperatingHour" SET "opensAt"='25:00' WHERE id='am'`,
  );
  assert.equal((await fetch(endpoint)).status, 503);
  await db.query(
    `UPDATE "BranchOperatingHour" SET "opensAt"='09:00' WHERE id='am'`,
  );
  await page.route(
    endpoint,
    (route) => route.fulfill({ json: { branches: [{}] } }),
    { times: 1 },
  );
  await page.reload();
  await page.getByText("Couldn’t load branches").waitFor();
  await db.query(`UPDATE "Branch" SET name = 'East Annex' WHERE id = 'east'`);
  await click("Try again");
  await page.getByText("East Annex").waitFor();
  await page.reload();
  await page.getByText("East Annex").waitFor();
  await audit(page, "directory");
  await verifyAuditGate(browser);
  assert.deepEqual(errors, []);
  await verifyLive(browser, origin, db, linkFor, start, inbox);
  migrate();
  if (process.env.PILA_TEST_HTTPS === "1")
    await verifyHttps(browser, start, linkFor);
  await verifyRecovery(
    db,
    linkFor,
    () => start(true),
    (value) => {
      rejectMail = value;
    },
    () =>
      execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          'const [{ pruneExpiredAuth }, { default: prisma }] = await Promise.all([import("./build/src/operations.js"), import("./build/src/config/database.js")]); try { await pruneExpiredAuth(); } finally { await prisma.$disconnect(); }',
        ],
        {
          cwd: process.env.PILA_RELEASE_BACKEND || backend,
          env: { ...process.env, DATABASE_URL: connection.href },
          stdio: "inherit",
        },
      ),
  );
  console.log(
    "PostgreSQL, directory API, browser search, details, refresh and recovery passed",
  );
} finally {
  mail.close();
  await stop();
  await browser?.close();
  await db.end();
  try {
    await admin.query("DROP DATABASE IF EXISTS " + database);
  } finally {
    await admin.end();
  }
}
