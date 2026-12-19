import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const customerProfileUrl = new URL("../customer.html#profile", import.meta.url)
  .href;
const staffProfileUrl = new URL(
  "../customer.html#staff-profile",
  import.meta.url,
).href;
const adminProfileUrl = new URL("../admin.html#profile", import.meta.url).href;
const authUrl = new URL("../auth.html", import.meta.url).href;

try {
  for (const [width, colorScheme] of [
    [1280, "light"],
    [390, "dark"],
    [320, "light"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      colorScheme,
      reducedMotion: "reduce",
    });
    context.setDefaultTimeout(7000);
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (
        /^https?:/.test(request.url()) ||
        request.method() !== "GET" ||
        request.url().includes("?")
      ) {
        requests.push(request.url());
      }
    });

    const button = (name, root = page) =>
      root.getByRole("button", { name, exact: true });
    const dialog = page.getByRole("dialog");

    async function checkOverflow(label) {
      await page.evaluate(() => document.fonts.ready);
      const issues = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            "html, main, .profile-hero, .profile-grid, .panel, .customer-rail, .staff-header, .admin-rail, .modal[open], .modal-body",
          ),
        )
          .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.tagName + "." + el.className),
      );
      assert.deepEqual(
        issues,
        [],
        `${label} overflow at ${width}: ${issues.join(", ")}`,
      );
    }

    // Customer profile flow
    await page.goto(customerProfileUrl);
    await page.getByRole("heading", { name: "Account settings" }).waitFor();
    await checkOverflow("customer-profile");

    await page.locator('input[name="fullName"]').fill("");
    await button("Save changes").click();
    await page.getByText("Enter your full name.").waitFor();
    assert(
      await page
        .locator('input[name="fullName"]')
        .evaluate((el) => document.activeElement === el),
    );

    await page.locator('input[name="fullName"]').fill("Alex Reyes");
    await page.getByLabel("Phone number").fill("-------");
    await button("Save changes").click();
    await page.getByText("Enter a valid phone number.").waitFor();
    await page.getByLabel("Phone number").fill("+63 917 555 0202");
    await button("Save changes").click();
    await page.getByText("Profile updated").waitFor();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.getByRole("heading", { name: "Hi, Alex!" }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Hi, Alex!" }).waitFor();
    assert.equal(
      await page.locator(".customer-account .initials").innerText(),
      "AR",
    );

    await page.getByRole("link", { name: "Profile and settings" }).click();
    assert.equal(
      await page.getByLabel("Phone number").inputValue(),
      "+63 917 555 0202",
    );
    await button("Update password").click();
    await page.getByText("Enter your current password.").waitFor();
    assert(
      await page
        .locator('input[name="currentPassword"]')
        .evaluate((el) => document.activeElement === el),
    );
    await page.locator('input[name="currentPassword"]').fill("OldPass24");
    await page.locator('input[name="newPassword"]').fill("short");
    await button("Update password").click();
    await page.getByText("Use at least 8 characters.").waitFor();
    await page.locator('input[name="newPassword"]').fill("NewPass2026!");
    await button("Show new password").click();
    assert.equal(
      await page.locator('input[name="newPassword"]').getAttribute("type"),
      "text",
    );
    await button("Hide new password").click();
    await page.locator('input[name="confirmPassword"]').fill("Mismatch");
    await button("Update password").click();
    await page.getByText("Enter the same new password again.").waitFor();
    await page.locator('input[name="confirmPassword"]').fill("NewPass2026!");
    await button("Update password").click();
    await page.getByText(/Password checks passed/).waitFor();
    assert.equal(
      await page.locator('input[name="currentPassword"]').inputValue(),
      "",
    );
    assert.equal(
      await page.locator('input[name="newPassword"]').inputValue(),
      "",
    );
    assert.doesNotMatch(
      await page.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
      /OldPass24|NewPass2026!/,
    );

    await page.getByRole("switch", { name: /Queue turn reminders/ }).uncheck();
    await page.getByRole("switch", { name: /Dark mode/ }).click();
    await page.reload();
    assert.equal(
      await page.getByRole("switch", { name: /Dark mode/ }).isChecked(),
      colorScheme === "light",
    );
    assert.equal(
      await page
        .getByRole("switch", { name: /Queue turn reminders/ })
        .isChecked(),
      false,
    );
    await button("Reset profile defaults").click();
    await button("Reset profile", dialog).click();
    await page.getByRole("heading", { name: "Ali Torres" }).waitFor();

    // Staff profile flow
    await page.goto(staffProfileUrl);
    await page.getByText("Smile Studio · Makati Branch").waitFor();
    await checkOverflow("staff-profile");
    await page.getByLabel("Full name").fill("Sam Cruz");
    await button("Save changes").click();
    await page.getByRole("heading", { name: "Sam Cruz" }).waitFor();
    await page.goto(customerProfileUrl);
    await page.getByRole("heading", { name: "Ali Torres" }).waitFor();
    await page.goto(staffProfileUrl);
    await page.getByRole("heading", { name: "Sam Cruz" }).waitFor();

    // Admin profile + sign out flow
    await page.goto(adminProfileUrl);
    await page.getByRole("heading", { name: "Rico Navarro" }).waitFor();
    await checkOverflow("admin-profile");
    await page
      .locator("main")
      .getByRole("button", { name: "Sign out" })
      .click();
    await button("Sign out", dialog).click();
    await page.waitForURL(authUrl);

    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    await context.close();
    console.log("Profile settings passed across roles at", width);
  }

  // Storage-blocked fallback
  const blocked = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  blocked.setDefaultTimeout(6500);
  await blocked.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage blocked");
      },
    }),
  );
  await blocked.goto(customerProfileUrl);
  await blocked.locator('input[name="fullName"]').fill("Session Customer");
  await blocked.getByRole("button", { name: "Save changes" }).click();
  await blocked.getByText(/for this session only/).waitFor();
  await blocked.getByRole("heading", { name: "Session Customer" }).waitFor();
  await blocked.reload();
  await blocked.getByRole("heading", { name: "Ali Torres" }).waitFor();
  await blocked.close();
  console.log("Profile storage fallback passed");
} finally {
  await browser.close();
}
