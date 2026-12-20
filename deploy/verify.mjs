import { checkVisits } from "./visits.mjs";
import { get } from "node:https";
import { randomBytes } from "node:crypto";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { compose, messages } from "./local.mjs";

const { chromium } = createRequire(
  new URL("../frontend/package.json", import.meta.url),
)("playwright");
const port = compose(["port", "proxy", "443"])
  .trim()
  .match(/^127\.0\.0\.1:(\d+)$/);
assert(port, "Expected a loopback-only proxy");
const origin = "https://localhost:" + port[1];
const ca = compose([
  "exec",
  "-T",
  "proxy",
  "cat",
  "/data/caddy/pki/authorities/local/root.crt",
]);
await new Promise((resolve, reject) => {
  get(origin + "/health", { ca, family: 4 }, (response) => {
    response.resume();
    if (response.statusCode === 200 && response.socket.authorized) resolve();
    else reject(Error("Local HTTPS check failed"));
  }).on("error", reject);
});
console.log(
  "HTTPS certificate chain and hostname verified against the local proxy CA",
);
const credentials = new URL("./.env.operator", import.meta.url);
const email = "operator@example.test";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage({ ignoreHTTPSErrors: true });
  page.setDefaultTimeout(15000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const api = origin + "/api/live";
  const post = (path, data) =>
    page.request.post(api + path, { headers: { "X-Pila": "1" }, data });
  assert.equal((await page.request.get(origin + "/health")).status(), 200);
  assert.equal((await page.request.get(api + "/me")).status(), 401);
  assert.equal(
    (
      await post("/login", {
        email: "admin@pila.example",
        password: "PilaDemo24",
      })
    ).status(),
    403,
  );
  const bootstrap = () =>
    compose(
      [
        "exec",
        "-T",
        "app",
        "node",
        "build/src/bootstrap.js",
        email,
        "Rehearsal Studio",
      ],
      { stdio: "pipe" },
    );
  if (!existsSync(credentials)) {
    const users = compose([
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "postgres",
      "-d",
      "pila",
      "-Atc",
      'SELECT count(*) FROM "User"',
    ]);
    assert.equal(
      users.trim(),
      "0",
      "Initial verification needs an empty rehearsal database",
    );
    writeFileSync(
      credentials,
      "EMAIL=" + email + "\nPASSWORD=" + randomBytes(24).toString("hex") + "\n",
      { flag: "wx", mode: 0o600 },
    );
  }
  const password = readFileSync(credentials, "utf8").match(
    /^PASSWORD=(\w+)$/m,
  )[1];
  const state = compose([
    "exec",
    "-T",
    "db",
    "psql",
    "-U",
    "postgres",
    "-d",
    "pila",
    "-Atc",
    `SELECT "emailVerified" FROM "User" WHERE email='operator@example.test'`,
  ]).trim();
  if (state !== "t") {
    assert.equal(
      (
        await post("/register", { email, name: "Local operator", password })
      ).status(),
      202,
    );
    assert.throws(bootstrap, /Register and verify/);
    const link = messages()
      .findLast(
        (m) => [m.to].flat().includes(email) && m.html.includes("?verify="),
      )
      .html.match(/href="([^"]+)"/)[1];
    assert.equal(new URL(link).origin, origin);
    const response = await page.goto(link);
    assert.equal(response.headers()["referrer-policy"], "no-referrer");
    await button("Verify email").click();
    await page.getByText(/Email verified/).waitFor();
    console.log(
      "Local verification and rejection of unverified bootstrap passed",
    );
  }
  const memberships = compose([
    "exec",
    "-T",
    "db",
    "psql",
    "-U",
    "postgres",
    "-d",
    "pila",
    "-Atc",
    'SELECT count(*) FROM "OrganizationMembership"',
  ]);
  if (memberships.trim() === "0")
    assert.match(bootstrap(), /First administrator created/);
  assert.throws(bootstrap, /administrator already exists/);
  await page.goto(origin + "/app");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await button("Sign in").click();
  await button("Administration").waitFor();
  const cookie = (await page.context().cookies()).find(
    (c) => c.name === "pila",
  );
  assert(
    cookie?.secure &&
      cookie.httpOnly &&
      cookie.sameSite === "Strict" &&
      cookie.path === "/api/live",
  );
  await button("Administration").click();
  await page.locator("dt").getByText("Branches").waitFor();
  const branches = async () =>
    (await (await page.request.get(origin + "/api/directory")).json()).branches;
  if (!(await branches()).some((b) => b.name === "Local Annex")) {
    const form = page
      .locator("section")
      .filter({ hasText: "New branch" })
      .locator("form")
      .last();
    await form.getByLabel("Name").fill("Local Annex");
    await form.getByLabel("Address").fill("Garden Street");
    await form.getByRole("button", { name: "Add branch" }).click();
    await page
      .getByText("Local Annex", { exact: true })
      .first()
      .waitFor({ state: "attached" });
  }
  await page.reload();
  await button("Administration").waitFor();
  assert((await branches()).some((b) => b.name === "Local Annex"));
  await checkVisits(
    browser,
    origin,
    page,
    (await branches()).find((b) => b.name === "Local Annex"),
    password,
  );
  await button("Sign out").click();
  await button("Sign in").waitFor();
  assert.equal((await page.request.get(api + "/me")).status(), 401);
  console.log(
    "HTTPS, bootstrap guards, secure login, branch persistence and sign-out passed",
  );
} finally {
  await browser.close();
}
