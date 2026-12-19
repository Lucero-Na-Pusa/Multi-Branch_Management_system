import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const app = new URL("../auth.html", import.meta.url).href;
const customer = new URL("../customer.html", import.meta.url).href;
const admin = new URL("../admin.html", import.meta.url).href;
try {
  for (const [width, colorScheme] of [
    [1280, "light"],
    [390, "dark"],
    [320, "light"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      colorScheme,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(6500);
    const errors = [];
    const requests = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (request) => {
      if (
        /^https?:/.test(request.url()) ||
        request.method() !== "GET" ||
        request.url().includes("?")
      )
        requests.push(request.url());
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const field = (name) => page.locator('input[name="' + name + '"]');
    const click = (name) => button(name).click();
    async function checkLayout(name) {
      await page.evaluate(() => document.fonts.ready);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (process.env.PREVIEW)
        await page.screenshot({
          path: process.env.PREVIEW + "/" + name + width + ".png",
          fullPage: true,
        });
    }
    async function invalid(name) {
      const input = field(name);
      assert.equal(await input.getAttribute("aria-invalid"), "true");
      assert(
        await input.evaluate(
          (el) =>
            document.activeElement === el &&
            !!document.getElementById(el.getAttribute("aria-describedby"))
              ?.textContent,
        ),
      );
    }
    await page.goto(new URL("../index.html#dashboard", import.meta.url).href);
    await page.getByRole("link", { name: "Log in" }).click();
    await page.waitForURL(app);
    await page.getByRole("heading", { name: "Welcome back" }).waitFor();
    await checkLayout("login");
    if (width === 1280) {
      for (const w of [768, 832, 833, 960, 1024, 1280]) {
        await page.setViewportSize({ width: w, height: 800 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
    }
    await click("Log in");
    await invalid("email");
    await field("email").fill("nope");
    await field("password").fill("test");
    await click("Log in");
    await invalid("email");
    await click("Customer");
    await click("Show password");
    assert.equal(await field("password").getAttribute("type"), "text");
    await click("Hide password");
    assert.equal(await field("password").getAttribute("type"), "password");
    await field("password").fill("wrong");
    await field("password").press("Enter");
    await invalid("password");
    await page.getByRole("link", { name: "Create an account" }).click();
    await field("fullName").waitFor();
    assert.equal(await field("password").inputValue(), "");
    await checkLayout("register");
    await click("Create account");
    await invalid("fullName");
    await field("fullName").fill("Test Visitor");
    await field("email").fill("STAFF@pila.example");
    await field("password").fill("short");
    await click("Create account");
    await invalid("email");
    await field("email").fill("visitor@example.test");
    await click("Create account");
    await invalid("password");
    await field("password").fill("Sample-Only");
    await field("confirmation").fill("Mismatch");
    await click("Create account");
    await invalid("confirmation");
    await click("Show confirm password");
    assert.equal(await field("confirmation").getAttribute("type"), "text");
    await click("Hide confirm password");
    assert.equal(await field("confirmation").getAttribute("type"), "password");
    await field("confirmation").fill("Sample-Only");
    await field("confirmation").press("Enter");
    await page.getByRole("heading", { name: "Registration preview" }).waitFor();
    assert.equal(await page.locator("input").count(), 0);
    assert.doesNotMatch(
      await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
      /Sample-Only|visitor@example|Test Visitor|PilaDemo24/,
    );
    await click("Back to login");
    await click("Admin");
    await click("Log in");
    await page.waitForURL(admin);
    await page.locator(".admin-rail").waitFor();
    await page.getByRole("heading", { name: "Overview" }).waitFor();
    assert.equal(await page.locator(".bar-row").count(), 6);
    await page.goto(app);
    await click(
      "Switch to " + (colorScheme === "light" ? "dark" : "light") + " mode",
    );
    await page.reload();
    await button("Switch to " + colorScheme + " mode").waitFor();
    for (const role of ["Staff", "Customer"]) {
      await click(role);
      await click("Log in");
      await page.waitForURL(customer + (role === "Staff" ? "#staff" : ""));
      await page
        .locator(role === "Staff" ? ".serving-id" : ".customer-rail")
        .waitFor();
      await page.goto(app);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    await page.close();
    console.log("Login, registration, privacy and demo roles passed at", width);
  }
} finally {
  await browser.close();
}
