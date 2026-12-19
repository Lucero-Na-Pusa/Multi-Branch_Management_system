import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const adminUrl = new URL("../admin.html", import.meta.url).href;
const customerUrl = new URL("../customer.html", import.meta.url).href;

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
    const navLink = (name) =>
      page
        .getByRole("navigation", { name: "Admin navigation" })
        .getByRole("link", { name, exact: true });
    const dialog = page.getByRole("dialog");

    async function checkOverflow(label) {
      await page.evaluate(() => document.fonts.ready);
      const issues = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            "html, main, .admin-rail, .admin-nav, .kpi-grid, .analytics-grid, .status-cell, .overview-bottom, .data-table, .modal[open], .modal-body, .flow-actions, .hours-grid, .coverage-grid",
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

    await page.goto(adminUrl);
    await page.getByRole("heading", { name: "Overview" }).waitFor();
    assert.equal(
      await page.locator('.admin-rail a[href="#profile"]:visible').count(),
      1,
    );
    assert.equal(
      await page.getByRole("button", { name: /^Switch to .* mode$/ }).count(),
      1,
    );
    await checkOverflow("overview");

    if (width === 1280) {
      for (const [route, title] of [
        ["#overview", "Overview"],
        ["#organizations", "Organizations"],
        ["#branches", "Branches"],
        ["#services", "Services & hours"],
        ["#users", "Users & staff"],
        ["#profile", "Account"],
      ]) {
        await page.goto(adminUrl + route);
        await page
          .getByRole("heading", { level: 1, name: title, exact: true })
          .waitFor();
        for (const w of [
          320, 360, 375, 390, 640, 768, 800, 928, 929, 1024, 1153, 1280, 1920,
        ]) {
          await page.setViewportSize({ width: w, height: 850 });
          await checkOverflow(`${route} (${w}px)`);
        }
      }
      await page.setViewportSize({ width, height: 850 });
      await page.goto(adminUrl);
      await page.getByRole("heading", { name: "Overview" }).waitFor();
    }

    // Step 13: Overview KPIs & filter
    const kpiValues = page.locator(".kpi-card strong");
    assert.deepEqual((await kpiValues.allInnerTexts()).slice(0, 3), [
      "6",
      "8",
      "18",
    ]);
    await page
      .getByRole("combobox", { name: "Filter organization" })
      .selectOption("smile");
    assert.deepEqual((await kpiValues.allInnerTexts()).slice(0, 2), ["1", "2"]);
    await page
      .getByRole("combobox", { name: "Filter organization" })
      .selectOption("");

    // Step 14: Organizations CRUD + Search + Filter + Pagination + Confirm
    await navLink("Organizations").click();
    await page.getByRole("heading", { name: "Organizations" }).waitFor();
    await checkOverflow("organizations");
    await page.getByRole("searchbox").fill("no-org-match");
    await page.getByText("No matching organizations").waitFor();
    await button("Clear filters", page.locator(".empty")).click();
    await button("Add organization").click();
    await checkOverflow("org-modal");
    await button("Create organization", dialog).click();
    await dialog.getByText("Enter an organization name.").waitFor();
    assert(
      await dialog
        .locator('input[name="name"]')
        .evaluate((el) => document.activeElement === el),
    );
    await dialog.locator('input[name="name"]').fill("Metro Care");
    await dialog.locator('select[name="category"]').selectOption("Healthcare");
    await dialog
      .locator('textarea[name="description"]')
      .fill("24/7 outpatient clinic");
    await button("Create organization", dialog).click();
    await page.getByText("Showing 7 of 7 organizations").waitFor();
    await button("Next page").click();
    await page.getByText("Metro Care").waitFor();
    await page.reload();
    await button("Next page").click();
    await button("Edit Metro Care").click();
    await dialog.locator('input[name="name"]').fill("Metro Care Plus");
    await button("Save changes", dialog).click();
    await page.getByText("Metro Care Plus").waitFor();
    await button("Delete Metro Care Plus").click();
    await dialog.getByText("Delete organization?").waitFor();
    await button("Delete organization", dialog).click();
    await page.getByText("Showing 6 of 6 organizations").waitFor();

    // Step 15: Branches CRUD
    await navLink("Branches").click();
    await page.getByRole("heading", { name: "Branches" }).waitFor();
    await checkOverflow("branches");
    await page.getByRole("combobox", { name: "City" }).selectOption("Makati");
    await page.getByText("Showing 2 of 8 branches").waitFor();
    await button("Clear filters").click();
    await button("Add branch").click();
    await button("Create branch", dialog).click();
    await dialog.getByText("Enter a branch name.").waitFor();
    await dialog.locator('select[name="organizationId"]').selectOption("smile");
    await dialog.locator('input[name="name"]').fill("BGC Annex");
    await dialog.locator('input[name="city"]').fill("Taguig");
    await dialog.locator('input[name="address"]').fill("5th Avenue, BGC");
    await dialog.locator('input[name="contactNumber"]').fill("+63 2 8555 0900");
    await dialog.locator('input[name="nextQueueNumber"]').fill("5.5");
    await button("Create branch", dialog).click();
    await dialog.getByText(/whole number/).waitFor();
    await dialog.locator('input[name="nextQueueNumber"]').fill("5");
    await button("Create branch", dialog).click();
    await page.getByText("Showing 9 of 9 branches").waitFor();
    await button("Next page").click();
    await button("Edit BGC Annex (Smile Studio)").click();
    await dialog.locator('input[name="city"]').fill("Makati");
    await button("Save changes", dialog).click();
    await button("Delete BGC Annex (Smile Studio)").click();
    await dialog.getByText("Delete branch?").waitFor();
    await button("Delete branch", dialog).click();
    await page.getByText("Showing 8 of 8 branches").waitFor();

    // Step 16: Services & Operating hours
    await button("Previous page").click();
    await button("Setup BGC Branch (Smile Studio)").click();
    await page.getByRole("heading", { name: "Services & hours" }).waitFor();
    const branch = page.getByRole("combobox", { name: "Branch", exact: true });
    assert.equal(await branch.inputValue(), "smile-bgc");
    await branch.selectOption("smile-makati");
    await checkOverflow("services");
    await button("Pause Dental cleaning").click();
    assert.equal(await branch.inputValue(), "smile-makati");
    await button("Activate Dental cleaning").waitFor();
    await button("Activate Dental cleaning").click();
    await button("Edit Dentist consultation pricing").click();
    await dialog.locator('input[name="price"]').fill("");
    await button("Save configuration", dialog).click();
    await dialog.getByText("Price must be 0 or higher.").waitFor();
    await dialog.locator('input[name="price"]').fill("1100");
    await dialog.locator('input[name="durationMinutes"]').fill("39.5");
    await button("Save configuration", dialog).click();
    await dialog
      .getByText("Enter a whole number of minutes between 5 and 480.")
      .waitFor();
    await dialog.locator('input[name="durationMinutes"]').fill("40");
    await dialog.getByRole("switch", { name: /Active for booking/ }).check();
    await button("Save configuration", dialog).click();
    await page.getByText("₱1,100").waitFor();

    await button("Add catalog service").click();
    await dialog.locator('input[name="name"]').fill("Whitening");
    await dialog.locator('textarea[name="description"]').fill("LED whitening");
    await button("Create service", dialog).click();
    await button("Delete catalog service Whitening").click();
    await button("Delete service", dialog).click();

    await page.getByRole("tab", { name: "Operating hours" }).click();
    await checkOverflow("hours");
    await button("Add hours").click();
    await dialog.locator('select[name="weekday"]').selectOption("MONDAY");
    await dialog.locator('input[name="opensAt"]').fill("17:00");
    await dialog.locator('input[name="closesAt"]').fill("09:00");
    await button("Add period", dialog).click();
    await dialog
      .getByText("Closing time must be later than opening time.")
      .waitFor();
    await dialog.locator('input[name="opensAt"]').fill("10:00");
    await dialog.locator('input[name="closesAt"]').fill("12:00");
    await button("Add period", dialog).click();
    await dialog
      .getByText(
        "Operating hours cannot overlap an existing period on this day.",
      )
      .waitFor();
    await dialog.locator('select[name="weekday"]').selectOption("SUNDAY");
    await dialog.locator('input[name="opensAt"]').fill("10:00");
    await dialog.locator('input[name="closesAt"]').fill("14:00");
    await button("Add period", dialog).click();
    await page.getByText("10:00 – 14:00").waitFor();
    await button("Remove Sunday 10:00").click();
    await button("Remove hours", dialog).click();
    await page.getByText("10:00 – 14:00").waitFor({ state: "hidden" });

    // Verify split lunch periods on City Desk · Pasig Branch
    await page
      .getByRole("combobox", { name: "Organization" })
      .selectOption("city");
    const monday = page.getByRole("listitem").filter({ hasText: "Monday" });
    await monday.getByText("08:00 – 12:00").waitFor();
    await monday.getByText("13:00 – 17:00").waitFor();

    // Step 17: Users & Staff assignments
    await navLink("Users & staff").click();
    await page.getByRole("heading", { name: "Users & staff" }).waitFor();
    await checkOverflow("users");
    await button("Add user").click();
    await dialog.locator('input[name="name"]').fill("Camille Santos");
    await dialog.locator('input[name="email"]').fill("admin@pila.example");
    await button("Create user", dialog).click();
    await dialog
      .getByText("That email address is already registered.")
      .waitFor();
    await dialog.locator('input[name="email"]').fill("camille@pila.example");
    await dialog.locator('select[name="organizationId"]').selectOption("well");
    await button("Create user", dialog).click();
    await page.getByText("Showing 13 of 13 accounts").waitFor();
    assert(await button("Remove Rico Navarro").isDisabled());

    await page.getByRole("tab", { name: "Branch assignments" }).click();
    await checkOverflow("assignments");
    await page
      .getByRole("button", { name: /BGC Branch.*Wellpoint Clinic/ })
      .click();
    await page
      .getByRole("combobox", { name: "Eligible organization staff" })
      .selectOption({ label: "Camille Santos (STAFF)" });
    await button("Assign to branch").click();
    await page.locator(".assigned-list").getByText("Camille Santos").waitFor();
    await button("Unassign Camille Santos").click();
    await button("Unassign", dialog).click();
    await page.getByText("No staff assigned yet").waitFor();

    await page.getByRole("tab", { name: "Users & roles" }).click();
    await page.getByRole("searchbox").fill("Camille Santos");
    await button("Edit Camille Santos").click();
    const primaryOrg = dialog.getByLabel("Primary organization");
    await primaryOrg.selectOption("city");
    await button("Save user", dialog).click();
    await page.reload();
    await page.getByRole("searchbox").fill("Camille Santos");
    await button("Edit Camille Santos").click();
    assert.equal(await primaryOrg.inputValue(), "city");
    await dialog.getByLabel("Account role").selectOption("CUSTOMER");
    await button("Save user", dialog).click();
    await page.getByText("Customer account", { exact: true }).waitFor();
    await button("Remove Camille Santos").click();
    await button("Remove user", dialog).click();
    await page.getByText("No matching users").waitFor();

    // Step 19: Loading & Error preview states + Reset demo
    const viewSelect = page.getByRole("combobox", { name: "Preview state" });
    await viewSelect.selectOption("loading");
    await page.locator(".loading-state[aria-busy='true']").waitFor();
    await viewSelect.selectOption("error");
    await page.getByRole("alert").waitFor();
    await button("Try again").click();
    await page.getByRole("tab", { name: "Users & roles" }).waitFor();

    await button("Reset demo").click();
    await button("Reset data", dialog).click();
    await page.getByText("Showing 12 of 12 accounts").waitFor();
    await navLink("Services & hours").click();
    await button("Activate Dentist consultation").waitFor();

    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    await context.close();
    console.log("Admin overview, CRUD, QA states and layout passed at", width);
  }

  // Future visits do not belong to the sample day's queue. A staff action
  // should update the status counts in the open admin tab without a reload.
  const context = await browser.newContext({ reducedMotion: "reduce" });
  context.setDefaultTimeout(7000);
  const admin = await context.newPage();
  await admin.goto(adminUrl);
  const status = admin.locator(".segmented-bar");
  assert.equal(
    await status.getAttribute("aria-label"),
    "Booked 30, Done 0, Cancelled 0",
  );
  const customer = await context.newPage();
  await customer.goto(customerUrl);
  await customer
    .getByRole("button", { name: "Book again at Common Cuts, Pasig Branch" })
    .click();
  await customer.getByLabel("Appointment date").fill("2027-01-03");
  await customer.getByRole("radio", { name: "10:00 AM" }).check();
  await customer.getByRole("button", { name: "Review booking" }).click();
  await customer.getByRole("button", { name: "Confirm booking" }).click();
  await customer.getByText("P-001", { exact: true }).waitFor();
  const staff = await context.newPage();
  await staff.goto(customerUrl + "#staff");
  await staff
    .getByRole("button", { name: "Complete visit", exact: true })
    .click();
  await staff.getByRole("button", { name: "Confirm completion" }).click();
  await admin.bringToFront();
  await admin.getByRole("img", { name: /Done 1,/ }).waitFor();
  assert.equal(
    await status.getAttribute("aria-label"),
    "Booked 29, Done 1, Cancelled 0",
  );
  await admin.getByRole("link", { name: "Branches", exact: true }).click();
  await admin
    .getByRole("button", { name: "Delete Makati Branch (Smile Studio)" })
    .click();
  await admin
    .getByRole("dialog")
    .getByRole("button", { name: "Delete branch" })
    .click();
  await admin.getByRole("link", { name: "Overview" }).click();
  assert.equal(
    await status.getAttribute("aria-label"),
    "Booked 26, Done 0, Cancelled 0",
  );
  await context.close();
  console.log("Admin queue date, branch scope and staff sync passed");

  // Storage-blocked fallback verification
  const fallback = await browser.newPage({
    viewport: { width: 1280, height: 850 },
  });
  fallback.setDefaultTimeout(6500);
  await fallback.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Storage blocked");
      },
    }),
  );
  await fallback.goto(adminUrl + "#organizations");
  await fallback.getByRole("button", { name: "Add organization" }).click();
  const dialog = fallback.getByRole("dialog");
  await dialog.locator('input[name="name"]').fill("Session Org");
  await fallback
    .getByRole("button", { name: "Create organization", exact: true })
    .click();
  await fallback.getByText(/for this session only/).waitFor();
  await fallback.reload();
  await fallback.getByText("Showing 6 of 6 organizations").waitFor();
  await fallback.close();
  console.log("Admin storage fallback passed");
} finally {
  await browser.close();
}
