import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const backend = new URL("../../backend/", import.meta.url);
const { Client } = createRequire(new URL("package.json", backend))("pg");
const connection = new URL(process.env.PILA_TEST_DATABASE_URL);
assert(["postgres:", "postgresql:"].includes(connection.protocol));
assert(["localhost", "127.0.0.1", "[::1]"].includes(connection.hostname));
assert.equal(connection.search, "", "Use a local URL without query options");
const admin = new Client({ connectionString: connection.href });
const database = "pila_test_" + randomUUID().replaceAll("-", "");
connection.pathname = "/" + database;
const db = new Client({ connectionString: connection.href });
let server, browser;
await admin.connect();
try {
  await admin.query("CREATE DATABASE " + database);
  await db.connect();
  server = spawn(process.execPath, ["build/src/server.js"], {
    cwd: backend,
    env: {
      ...process.env,
      DATABASE_URL: connection.href,
      HOST: "127.0.0.1",
      PORT: "0",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const origin = await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("exit", () =>
      reject(new Error("Server exited during startup")),
    );
    server.stdout.on("data", (line) => {
      const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (url) resolve(url[0]);
    });
  });
  const endpoint = origin + "/api/directory";
  assert.deepEqual(await (await fetch(origin + "/health")).json(), {
    status: "OK",
    database: "Connected",
  });
  const unavailable = await fetch(endpoint);
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), {
    error: "Directory unavailable",
  });
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const click = (name) => page.getByRole("button", { name }).click();
  await page.goto(origin + "/directory");
  await page.getByText("Couldn’t load branches").waitFor();
  await db.query(
    await readFile(
      new URL("prisma/migrations/20261218234705_init/migration.sql", backend),
      "utf8",
    ),
  );
  await click("Try again");
  await page.getByText("No branches listed yet").waitFor();
  await db.query(
    await readFile(new URL("directory.sql", import.meta.url), "utf8"),
  );
  const { branches } = await (await fetch(endpoint)).json();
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
  assert.deepEqual(errors, []);
  console.log(
    "PostgreSQL, directory API, browser search, details, refresh and recovery passed",
  );
} finally {
  if (server && server.exitCode === null && server.pid) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  await browser?.close();
  await db.end();
  try {
    await admin.query("DROP DATABASE IF EXISTS " + database);
  } finally {
    await admin.end();
  }
}
