import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const customer = new URL("../customer.html#bookings", import.meta.url).href;
const key = "pila-demo-appointments-v1";
try {
  for (const [width, colorScheme] of [
    [1280, "light"],
    [390, "dark"],
    [320, "light"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height: width === 320 ? 640 : 850 },
      reducedMotion: "reduce",
      colorScheme,
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    context.setDefaultTimeout(5000);
    const dialog = page.getByRole("dialog");
    const button = (name, root = page) =>
      root.getByRole("button", { name, exact: true });
    const click = async (name) => button(name).click();
    const nav = async (name) =>
      page.getByRole("link", { name, exact: true }).click();
    const checkSize = async () =>
      assert.deepEqual(
        await page.evaluate(() =>
          Array.from(
            document.querySelectorAll(
              "html, .modal[open], .modal-body, .queue-display, .history-toolbar, .past-row, .booking-main, .flow-actions",
            ),
          )
            .filter(
              (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1,
            )
            .map((el) => el.className),
        ),
        [],
      );
    const ticket = page.locator(".stub strong");
    const rows = page.locator(".past-list .past-row");
    await page.goto(customer);
    await click("Track queue");
    await dialog.getByText("2 people ahead").waitFor();
    await checkSize();
    await click("Advance demo");
    await dialog.getByText("You’re next").waitFor();
    await click("Close dialog");
    await nav("Home");
    await click("View details");
    await button("Track queue", dialog).click();
    await dialog.getByText("You’re next").waitFor();
    await click("Advance demo");
    await dialog.getByText("It’s your turn!").waitFor();
    await dialog.locator(".pili-done").waitFor();
    await click("Restart demo");
    await dialog.getByText("2 people ahead").waitFor();
    await click("Details");
    await click("Cancel booking");
    await checkSize();
    await click("Keep booking");
    await click("Cancel booking");
    await page.keyboard.press("Escape");
    assert.equal(await ticket.innerText(), "A-024");
    await click("View details");
    await click("Cancel booking");
    await click("Confirm cancellation");
    await page.getByText("No upcoming appointments").waitFor();
    await page.reload();
    await page.getByText("No upcoming appointments").waitFor();
    await page.getByRole("button", { name: /Dec 21.*Cancelled/ }).click();
    assert.equal(await button("Cancel booking").count(), 0);
    await click("Close dialog");
    await nav("History");
    const search = page.getByLabel("Search history");
    await search.waitFor();
    await checkSize();
    assert.equal(await rows.count(), 4);
    if (width === 320) {
      const singleLine = await rows
        .locator(".past-date small")
        .evaluateAll((nodes) =>
          nodes.every(
            (node) =>
              node.offsetHeight <=
              Math.ceil(parseFloat(getComputedStyle(node).lineHeight)),
          ),
        );
      assert(singleLine, "History ticket numbers must stay on one line");
    }
    await button("Done 2").click();
    assert.equal(await rows.count(), 2);
    await search.fill("A-024");
    await page.getByText("No matching appointments").waitFor();
    await click("Clear filters");
    await click("Cancelled 2");
    await search.fill("a-024 dental MAKATI");
    assert.equal(await rows.count(), 1);
    await rows.first().click();
    await click("Book again");
    const slot = dialog.getByRole("radio", { name: "10:30 AM", exact: true });
    await slot.check();
    await click("Review booking");
    await click("Confirm booking");
    await dialog.getByText("P-001").waitFor();
    await click("View my bookings");
    await ticket.waitFor();
    await page.reload();
    assert.equal(await ticket.innerText(), "P-001");
    await nav("Home");
    await page.getByRole("button", { name: /Dec 21.*2 appointments/ }).click();
    await checkSize();
    await dialog.getByText("P-001").click();
    await click("Back to this day");
    await dialog.getByText("P-001").click();
    await click("Cancel booking");
    await click("Confirm cancellation");
    await page.reload();
    await nav("History");
    await search.fill("Makati");
    assert.equal(await rows.count(), 2);
    await nav("My bookings");
    await click("Reset");
    await click("Reset bookings");
    assert.equal(await ticket.innerText(), "A-024");
    assert.equal(
      await page.evaluate((k) => localStorage.getItem(k), key),
      null,
    );
    if (width === 1280) {
      // Restore the original Step 7 array with a future ticket, a different
      // organization at Makati and an earlier ticket at the same branch.
      await page.evaluate(
        (k) =>
          localStorage.setItem(
            k,
            JSON.stringify([
              {
                organizationId: "cuts",
                branchId: "pasig",
                service: "Styling",
                day: "2027-01-03",
                time: "10:00 AM",
              },
              {
                organizationId: "fix",
                branchId: "makati",
                service: "Device repair",
                day: "2026-12-21",
                time: "9:00 AM",
              },
              {
                organizationId: "smile",
                branchId: "makati",
                service: "Checkup",
                day: "2026-12-21",
                time: "10:00 AM",
              },
            ]),
          ),
        key,
      );
      await page.reload();
      assert.equal(await ticket.innerText(), "P-002");
      await rows.filter({ hasText: "P-001" }).click();
      await button("Track queue", dialog).click();
      await dialog.getByText(/Queue opens on Sun, Jan 3/).waitFor();
      assert.equal(await button("Advance demo").count(), 0);
      await click("Close dialog");
      await rows.filter({ hasText: "A-024" }).click();
      await button("Track queue", dialog).click();
      await dialog.getByText("3 people ahead").waitFor();
      await click("Close dialog");
      const other = await context.newPage();
      await other.goto(customer);
      await other.locator(".past-row").filter({ hasText: "P-003" }).click();
      await button("Cancel booking", other).click();
      await rows.filter({ hasText: "P-003" }).click();
      await click("Cancel booking");
      await click("Confirm cancellation");
      await other
        .getByRole("dialog")
        .getByText("Cancelled", { exact: true })
        .waitFor();
      assert.equal(await button("Confirm cancellation", other).count(), 0);
      await other.close();
      await rows.filter({ hasText: "A-024" }).click();
      await button("Track queue", dialog).click();
      await dialog.getByText("2 people ahead").waitFor();
      await click("Close dialog");
      await nav("History");
      await rows.filter({ hasText: "P-003" }).click();
      await click("Book again");
      assert.equal(await dialog.getByLabel("Service").inputValue(), "Checkup");
      await dialog
        .getByRole("radio", { name: "10:00 AM", exact: true })
        .check();
      await click("Review booking");
      await click("Confirm booking");
      await click("View my bookings");
      await rows.filter({ hasText: "P-004" }).waitFor();
      await page.reload();
      assert.deepEqual(await page.locator(".row-ticket").allInnerTexts(), [
        "P-004",
        "A-024",
        "P-001",
      ]);
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      "Queue, cancellation, reload, history, rebooking and reset passed at",
      width,
    );
  }
} finally {
  await browser.close();
}
