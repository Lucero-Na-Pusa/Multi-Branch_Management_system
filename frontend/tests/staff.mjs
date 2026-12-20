import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const app = new URL("../customer.html", import.meta.url).href;
const guide = new URL("../index.html#dashboard", import.meta.url).href;
const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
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
    context.setDefaultTimeout(6000);
    const errors = [];
    context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
    const staff = await context.newPage();
    const click = async (name, root = staff) => button(root, name).click();
    const dialog = staff.getByRole("dialog");
    const branch = staff.getByRole("combobox", { name: "Branch" });
    const current = staff.locator(".serving-id strong");
    const ids = staff.locator(".staff-ticket-id");
    const original = ["W-001", "Q-002", "A-024", "Q-005"];
    const capture = async (name) => {
      if (process.env.PREVIEW)
        await staff.screenshot({
          path: process.env.PREVIEW + "/" + name + width + ".png",
          timeout: 30000,
          fullPage: name !== "details",
        });
    };
    async function layout() {
      assert.deepEqual(
        await staff.evaluate(() =>
          Array.from(
            document.querySelectorAll(
              "html, .staff-header, .staff-heading, .staff-toolbar, .queue-filters, .serving-actions, .data-table, .modal[open], .modal-body, .flow-actions",
            ),
          )
            .filter(
              (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1,
            )
            .map((el) => el.className),
        ),
        [],
      );
    }
    await staff.goto(guide);
    await link(staff, "Staff dashboard").click();
    await staff.waitForURL(app + "#staff");
    await current.waitFor();
    await staff.evaluate(() => document.fonts.ready);
    assert.deepEqual(await ids.allInnerTexts(), original);
    await layout();
    await capture("staff");
    if (width === 1280) {
      for (const w of [
        360, 375, 640, 768, 769, 820, 960, 961, 1024, 1920, 1280,
      ]) {
        await staff.setViewportSize({ width: w, height: 850 });
        await layout();
      }
    }
    await branch.selectOption({ label: "Wellpoint Clinic · BGC Branch" });
    await staff.getByText("Branch closed").waitFor();
    assert.equal(await ids.count(), 0);
    await branch.selectOption({ label: "Smile Studio · Makati Branch" });
    await staff.getByRole("searchbox").fill("ALI a-024 dental");
    assert.deepEqual(await ids.allInnerTexts(), ["A-024"]);
    assert.equal(await staff.locator(".queue-number").textContent(), "3");
    await click(/^Done/);
    await click("Clear filters");
    await click("View A-024");
    await dialog.getByText("Queue position 3").waitFor();
    await capture("details");
    await click("Cancel booking");
    await layout();
    await click("Keep booking");
    await staff.keyboard.press("Escape");
    const customer = await context.newPage();
    await customer.goto(app + "#bookings");
    await click("Track queue", customer);
    const tracker = customer.getByRole("dialog");
    await tracker.getByText("2 people ahead").waitFor();
    await staff.bringToFront();
    await click("Complete visit");
    await layout();
    await click("Confirm completion");
    await customer.bringToFront();
    await tracker.getByText("You’re next").waitFor();
    await staff.bringToFront();
    assert.equal(await current.innerText(), "Q-002");
    await branch.selectOption({ label: "QuickFix · Makati Branch" });
    assert.equal(await current.innerText(), "W-001");
    await branch.selectOption({ label: "Smile Studio · Makati Branch" });
    await click("View details");
    await click("Cancel booking");
    await click("Confirm cancellation");
    await customer.bringToFront();
    await tracker.getByText("It’s your turn!").waitFor();
    await staff.bringToFront();
    await staff.reload();
    assert.equal(await current.innerText(), "A-024");
    await capture("progress");
    await click(/^Active/);
    assert.deepEqual(await ids.allInnerTexts(), ["A-024", "Q-005"]);
    await click(/^Cancelled/);
    assert.deepEqual(await ids.allInnerTexts(), ["Q-002"]);
    await click("View Q-002");
    assert.equal(await button(dialog, "Complete visit").count(), 0);
    await click("Close dialog");
    await click(/^All/);
    await click("Complete visit");
    await click("Confirm completion");
    await customer.bringToFront();
    await tracker.getByText("Done", { exact: true }).waitFor();
    await click("Close dialog", customer);
    await customer.getByText("No upcoming appointments").waitFor();
    await link(customer, "History").click();
    const history = customer.locator(".past-row");
    await history.filter({ hasText: "A-024" }).getByText("Done").waitFor();
    assert.equal(await history.count(), 4);
    await staff.bringToFront();
    await click("Complete visit");
    await click("Confirm completion");
    await staff.getByText("Queue complete").waitFor();
    if (width === 1280) {
      await customer.bringToFront();
      await history.filter({ hasText: "A-024" }).click();
      await click("Book again", customer);
      assert(
        await tracker.getByRole("radio", { name: "10:30 AM" }).isDisabled(),
      );
      await tracker.getByRole("radio", { name: "9:30 AM" }).check();
      await click("Review booking", customer);
      await click("Confirm booking", customer);
      await click("View my bookings", customer);
      await staff.bringToFront();
      await staff.reload();
      assert.equal(await current.innerText(), "P-001");
      await click("View P-001");
      await click("Complete visit", dialog);
      await customer.bringToFront();
      await click("View details", customer);
      await click("Cancel booking", customer);
      await click("Confirm cancellation", customer);
      await staff.bringToFront();
      await dialog.getByText("Cancelled", { exact: true }).waitFor();
      assert.equal(await button(dialog, "Confirm completion").count(), 0);
      await click("Close dialog");
    }
    await click("Reset demo");
    await click("Reset bookings");
    await staff.reload();
    await staff.locator(".serving-id").waitFor();
    assert.deepEqual(await ids.allInnerTexts(), original);
    await click("View A-024");
    await click("Cancel booking");
    await click("Confirm cancellation");
    await link(staff, "Customer view").click();
    await staff.getByText("No upcoming appointments").waitFor();
    await link(staff, "History").click();
    await staff
      .locator(".past-row")
      .filter({ hasText: "A-024" })
      .getByText("Cancelled")
      .waitFor();
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      "Staff actions, booking sync, reset and branch isolation passed at",
      width,
    );
  }
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage blocked");
      },
    }),
  );
  await page.goto(app + "#staff");
  await button(page, "Complete visit").click();
  await button(page, "Confirm completion").click();
  await page.getByText(/for this session only/).waitFor();
  await link(page, "Customer view").click();
  await button(page, "Track queue").click();
  await page.getByText("You’re next").waitFor();
  await button(page, "Close dialog").click();
  await button(page, "Help").click();
  await link(page, "Staff dashboard").click();
  assert.equal(await page.locator(".serving-id strong").innerText(), "Q-002");
  await page.reload();
  assert.equal(await page.locator(".serving-id strong").innerText(), "W-001");
  console.log("Staff session fallback passed");
} finally {
  await browser.close();
}
