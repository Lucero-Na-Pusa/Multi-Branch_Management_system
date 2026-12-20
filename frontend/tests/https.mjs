import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:https";
import { request } from "node:http";

// Exercise a TLS-terminating reverse proxy without installing a trusted certificate.
export async function verifyHttps(browser, start, linkFor) {
  const pem = execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-keyout",
      "-",
      "-out",
      "-",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let upstream;
  const proxy = createServer({ key: pem, cert: pem }, (req, res) => {
    const target = request(
      upstream + req.url,
      { method: req.method, headers: req.headers },
      (reply) => {
        res.writeHead(reply.statusCode, reply.headers);
        reply.pipe(res);
      },
    );
    target.on("error", () => res.writeHead(502).end());
    req.pipe(target);
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  const origin = "https://127.0.0.1:" + proxy.address().port;
  let page;
  try {
    upstream = await start(true, origin);
    page = await browser.newPage({ ignoreHTTPSErrors: true });
    page.setDefaultTimeout(12000);
    const email = "tls@example.org",
      password = "local-tls-password";
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.goto(origin + "/app");
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.locator("input[name=fullName]").fill("TLS demo");
    await page.locator("input[name=email]").fill(email);
    await page.locator("input[name=password]").fill(password);
    await page.locator("input[name=confirmation]").fill(password);
    await button("Create account").click();
    await page.getByText(/check your email to verify/i).waitFor();
    const response = await page.goto(origin + linkFor(email, "verify"));
    assert.equal(response.headers()["referrer-policy"], "no-referrer");
    assert.equal(response.headers()["cache-control"], "no-store");
    await button("Verify email").click();
    await page.getByText(/Email verified/).waitFor();
    assert.equal(page.url(), origin + "/app");
    await page.getByText("Back to sign in").click();
    await page.locator("input[name=email]").fill(email);
    await page.locator("input[name=password]").fill(password);
    await button("Sign in").click();
    await button("Appointments").waitFor();
    const cookie = (await page.context().cookies()).find(
      (c) => c.name === "pila",
    );
    assert(
      cookie?.secure &&
        cookie.httpOnly &&
        cookie.sameSite === "Strict" &&
        cookie.path === "/api/live",
    );
    await page.reload();
    await button("Account").click();
    await page.getByText(email).waitFor();
    await button("Sign out").click();
    await button("Sign in").waitFor();
    assert(!(await page.context().cookies()).some((c) => c.name === "pila"));
    console.log(
      "Local HTTPS production registration, link privacy, secure session, reload and sign-out passed",
    );
  } finally {
    await page?.close();
    proxy.close();
    proxy.closeAllConnections();
  }
}
