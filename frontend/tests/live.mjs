import { checkOperations, checkNotices, audit } from "./operations.mjs";
import { verifyOrganizations } from "./organizations.mjs";
import assert from "node:assert/strict";
export async function verifyLive(browser, origin, db, linkFor, restart, inbox) {
  const errors = [];
  const url = origin + "/api/live";
  const post = (page, path, data) =>
    page.request.post(url + path, { headers: { "X-Pila": "1" }, data });
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  async function login(role) {
    const page = await browser.newPage({
      viewport: { width: role === "customer" ? 390 : 1280, height: 840 },
    });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/app");
    assert.equal((await page.request.get(url + "/bookings")).status(), 401);
    await page.getByLabel("Email").fill(role + "@pila.example");
    await page.locator("input[name=password]").fill("PilaDemo24");
    await button(page, "Sign in").click();
    await button(page, "Appointments").waitFor();
    return page;
  }
  const capture = async (page, name) => {
    if (process.env.PREVIEW)
      await page.screenshot({
        path: process.env.PREVIEW + "/" + name + ".png",
        fullPage: true,
      });
  };
  const customer = await login("customer");

  async function narrow(page) {
    const size = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 800 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Dashboard overflows at 320px",
    );
    await page.setViewportSize(size);
  }
  await customer.route("**/api/directory", (route) => route.abort(), {
    times: 1,
  });
  await customer.reload();
  const retry = button(customer, "Retry directory");
  await retry.waitFor();
  await retry.press("Enter");
  await customer
    .locator('option[value="east-portrait"]')
    .waitFor({ state: "attached" });
  await narrow(customer);
  const staff = await login("staff");
  const admin = await login("admin");
  assert.equal(
    (await customer.request.get(url + "/admin/studio")).status(),
    404,
  );
  assert.equal((await staff.request.get(url + "/queue/west")).status(), 404);
  assert.equal((await admin.request.get(url + "/admin/repair")).status(), 404);
  assert.equal(
    (
      await post(admin, "/admin/studio", {
        kind: "branch",
        id: "central",
        name: "Other",
        address: "Other",
      })
    ).status(),
    404,
  );
  assert.equal(
    (await customer.request.post(url + "/logout", { data: {} })).status(),
    403,
  );

  await admin.route(
    "**/api/live/admin/*",
    (route) => route.fulfill({ status: 503, json: { error: "Unavailable" } }),
    { times: 1 },
  );
  await button(admin, "Administration").click();
  await button(admin, "Retry organization").click();
  await admin.locator("dt").getByText("Branches").waitFor();
  await narrow(admin);
  const section = admin.locator("section").filter({ hasText: "New branch" });
  const form = section.locator("form").last();
  await form.getByLabel("Name").fill("Annex test");
  await form.getByLabel("Address").fill("Garden Street");
  await admin.route(
    "**/api/live/admin/*",
    (route) => {
      assert.equal(route.request().method(), "POST");
      return route.fulfill({
        status: 503,
        json: { error: "Temporary outage. Try again." },
      });
    },
    { times: 1 },
  );
  await button(form, "Add branch").click();
  const alert = admin
    .getByRole("alert")
    .filter({ hasText: "Temporary outage" });
  await alert.waitFor();
  assert.equal(await form.getByLabel("Name").inputValue(), "Annex test");
  assert.equal(await form.getByLabel("Address").inputValue(), "Garden Street");
  await capture(admin, "preserved-draft");
  await button(form, "Add branch").click();
  const record = admin.locator("section").filter({ hasText: "Annex test" });
  await record.waitFor();
  await alert.waitFor({ state: "detached" });
  assert.equal(await form.getByLabel("Name").inputValue(), "");
  assert.equal(await form.getByLabel("Address").inputValue(), "");
  console.log(
    "Admin draft survived HTTP 503 and cleared after successful retry",
  );
  await admin.reload();
  await button(admin, "Administration").click();
  await record.getByLabel("Address").fill("Updated address");
  await button(record, "Save").first().click();
  await record.locator('input[value="Updated address"]').waitFor();
  await capture(admin, "admin");
  admin.once("dialog", (dialog) => dialog.accept());
  await button(record, "Remove").first().click();
  await record.waitFor({ state: "detached" });
  await admin.getByRole("heading", { name: "East Annex" }).waitFor();
  await button(admin, "Services & hours").click();
  await admin.getByLabel("Find a branch").fill("East Annex");
  await admin.getByRole("heading", { name: "Opening hours" }).waitFor();
  await narrow(admin);
  await button(admin, "Users & staff").click();
  await admin.getByLabel("Staff email").first().waitFor();
  await button(admin, "Organization").click();
  await admin.getByLabel("Name", { exact: true }).waitFor();
  assert(
    !(
      await (await admin.request.get(url + "/admin/studio")).json()
    ).branches.some((b) => b.name === "Annex test"),
  );
  console.log(
    "Sign-in, organization boundaries, branch CRUD and persistence passed",
  );
  await verifyOrganizations({
    admin,
    staff,
    customer,
    post,
    url,
    button,
    capture,
    narrow,
  });
  const other = await browser.newPage();
  const credentials = {
    email: "new@pila.example",
    password: "long-password",
    name: "New customer",
  };
  assert.equal(
    (
      await post(other, "/register", { ...credentials, role: "ADMIN" })
    ).status(),
    400,
  );

  assert.equal((await post(other, "/register", credentials)).status(), 202);
  const { email, password } = credentials;
  assert.equal(
    (await post(other, "/login", { email, password })).status(),
    403,
  );
  const token = new URL(linkFor(email, "verify"), origin).searchParams.get(
    "verify",
  );
  assert.equal((await post(other, "/verify-email", { token })).status(), 200);
  assert.equal(
    (await post(other, "/login", { email, password })).status(),
    200,
  );
  console.log(
    "HTTP 202 registration, unverified login denial and email activation passed",
  );

  const manage = (data) => post(admin, "/admin/studio", data);
  const period = {
    kind: "hours",
    branchId: "west",
    weekday: "MONDAY",
    opensAt: "09:00",
    closesAt: "12:00",
  };
  assert.equal((await manage(period)).status(), 200);
  assert.equal((await manage({ ...period, opensAt: "11:00" })).status(), 409);
  assert.equal(
    (
      await manage({
        kind: "offer",
        branchId: "west",
        name: "Headshot",
        price: 500,
        durationMinutes: 30,
      })
    ).status(),
    200,
  );
  assert.equal(
    (
      await manage({
        kind: "staff",
        branchId: "west",
        email: "staff@pila.example",
      })
    ).status(),
    200,
  );
  assert.equal((await staff.request.get(url + "/queue/west")).status(), 200);
  const west = (
    await (await admin.request.get(url + "/admin/studio")).json()
  ).branches.find((b) => b.id === "west");
  assert.equal(
    (
      await manage({
        kind: "remove",
        target: "staff",
        branchId: "west",
        id: west.staffAssignments[0].id,
      })
    ).status(),
    200,
  );
  assert.equal((await staff.request.get(url + "/queue/west")).status(), 404);
  console.log(
    "Hours overlap, service setup and immediate staff revocation passed",
  );
  const monday = new Date(Date.now() + 8 * 3600000);
  monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7 || 7));
  const date = monday.toISOString().slice(0, 10);
  const path = "/slots?branchServiceId=east-portrait&date=" + date;
  const slots = async () => (await customer.request.get(url + path)).json();
  const times = await slots();
  assert.equal(times.length, 9);
  const book = { scheduledAt: times[0], branchServiceId: "east-portrait" };
  const race = await Promise.all(
    [customer, other].map((p) => post(p, "/bookings", book)),
  );
  assert.deepEqual(race.map((r) => r.status()).sort(), [201, 409]);
  const morning = { ...period, branchId: "east", id: "am" };
  const editor = await browser.newPage({
    storageState: await admin.context().storageState(),
  });
  await editor.goto(origin + "/app");
  await button(editor, "Administration").click();
  await button(editor, "Services & hours").click();
  const hours = editor
    .locator('form:has(input[name="closesAt"][value="12:00"])')
    .filter({
      has: editor.getByRole("button", { name: "Save", exact: true }),
    });
  await editor.getByLabel("Find a branch").fill("East");
  await hours.getByLabel("Closes").fill("09:44");
  await button(hours, "Save").click();
  await editor
    .getByText(/Resolve active bookings before changing these hours/)
    .waitFor();
  await editor.reload();
  await button(editor, "Administration").click();
  await button(editor, "Services & hours").click();
  await editor.getByLabel("Find a branch").fill("East");
  assert.equal(await hours.getByLabel("Closes").inputValue(), "12:00");
  await editor.close();
  const removeMorning = {
    kind: "remove",
    target: "hours",
    branchId: "east",
    id: "am",
  };
  for (const change of [
    { ...morning, closesAt: "09:44" },
    { ...morning, opensAt: "09:01" },
    { ...morning, weekday: "TUESDAY" },
    removeMorning,
  ]) {
    const result = await manage(change);
    assert.equal(result.status(), 409);
    assert.match((await result.json()).error, /active bookings/);
  }
  assert.equal((await manage({ ...morning, closesAt: "09:45" })).status(), 200);
  assert.equal((await slots()).length, 5);
  assert.equal((await manage(morning)).status(), 200);
  const winner = race[0].status() === 201 ? customer : other;
  const id = (await race.find((r) => r.status() === 201).json()).id;
  assert.equal(
    (
      await post(
        winner === customer ? other : customer,
        "/bookings/" + id + "/cancel",
        {},
      )
    ).status(),
    404,
  );
  assert.equal(
    (await post(winner, "/bookings/" + id + "/check-in", {})).status(),
    409,
  );
  assert.equal((await slots()).length, 8);
  const crossBranch = await post(winner, "/bookings", {
    branchServiceId: west.branchServices[0].id,
    scheduledAt: times[0],
  });
  assert.equal(crossBranch.status(), 409);
  assert.equal(
    (await post(winner, "/bookings/" + id + "/cancel", {})).status(),
    200,
  );
  assert.equal((await slots()).length, 9);
  assert.equal((await manage({ ...morning, opensAt: "09:45" })).status(), 200);
  assert.equal((await manage(morning)).status(), 200);
  console.log(
    "Hours protect active visits and allow changes after cancellation",
  );
  console.log(
    "Competing sessions, customer isolation, date guard and cancellation passed",
  );
  await checkOperations({
    admin,
    customer,
    staff,
    button,
    post,
    slots,
    book,
    date,
    narrow,
    capture,
  });
  await button(customer, "Explore").click();
  await customer
    .getByLabel("Search branches and services")
    .fill("no-such-studio");
  await customer.getByText("No matching services.").waitFor();
  await customer.getByLabel("Search branches and services").fill("portrait");
  await customer.locator(".place").first().click();
  await customer.locator("select").selectOption("east-portrait");
  await customer.locator("[type=date]").fill(date);
  await button(customer, /9:00/i).first().click();
  await button(customer, "Confirm booking").waitFor();
  assert.equal((await slots()).length, 9);
  await button(customer, "Edit").click();
  await button(customer, /9:00/i).first().click();
  await button(customer, "Confirm booking").click();
  await customer.getByText("Confirmed", { exact: true }).waitFor();
  await customer.reload();
  await customer.getByText("Confirmed", { exact: true }).waitFor();
  await customer.locator('.days button[data-status="Booked"]').first().click();
  await button(customer, /Show all visits/).click();
  // Move the fixture to the day of the visit without depending on the test runner's clock.
  const update = await db.query(
    `UPDATE "Booking" SET "scheduledAt"=now() AT TIME ZONE 'UTC' WHERE "customerId"='demo-customer' AND status='CONFIRMED'`,
  );
  assert.equal(update.rowCount, 1);
  await button(customer, "Check in").click();
  await customer.getByText("Ticket #2 · Waiting").waitFor();
  await customer.getByText("Next in line").waitFor();
  await capture(customer, "ticket");
  await audit(customer, "appointments");
  await button(staff, "Staff queue").click();

  await button(staff, "Serve").waitFor();
  await narrow(staff);
  assert.equal(
    await customer
      .locator("dt", { hasText: "In queue" })
      .locator("xpath=following-sibling::dd")
      .innerText(),
    "1",
  );
  const search = staff.getByLabel("Find a ticket").first();
  await search.fill("unknown");
  await staff.getByText("No matching tickets.").first().waitFor();
  await search.fill("");
  staff.once("dialog", (d) => d.accept());
  await button(staff, "Skip").click();
  await button(staff, "Recall").waitFor();
  await customer.getByText("Ticket #2 · Skipped").waitFor();
  await capture(staff, "recall");
  await audit(staff, "staff queue");
  await button(staff, "Recall").click();
  await customer.getByText("Ticket #2 · Waiting").waitFor();
  await button(staff, "Serve").click();
  await customer.getByText("Ticket #2 · Serving").waitFor();
  await capture(staff, "staff");
  const completed = customer
    .locator("dt", { hasText: "Completed" })
    .locator("xpath=following-sibling::dd");
  const before = Number(await completed.innerText());
  await button(staff, "Complete").click();
  await customer.getByText("Ticket #2 · Completed").waitFor();

  assert.equal(Number(await completed.innerText()), before + 1);
  // Simulate Page Visibility events in headless Chromium.
  let reads = 0;
  customer.on("request", (r) => {
    if (r.url() === url + "/bookings") reads++;
  });
  await customer.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await customer.waitForTimeout(3300);
  assert.equal(reads, 0);
  const resumed = customer.waitForResponse(
    (r) => r.url() === url + "/bookings",
  );
  await customer.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await resumed;
  const entry = (
    await db.query('SELECT id FROM "QueueEntry" WHERE "queueNumber"=2')
  ).rows[0];
  assert.equal(
    (
      await post(staff, "/queue/east", { entryId: entry.id, status: "SERVING" })
    ).status(),
    409,
  );

  await staff.locator("summary").filter({ hasText: "Add a walk-in" }).click();
  await staff.getByLabel("Visitor name").fill("Sample visitor");
  await staff.getByLabel("Contact (optional)").fill("5550123");
  await button(staff, "Add to queue").click();
  await staff.getByText("Sample visitor 5550123").waitFor();
  await narrow(staff);
  await staff.reload();
  await button(staff, "Staff queue").click();
  await staff.getByText("Sample visitor 5550123").waitFor();
  await capture(staff, "walk-in");
  assert.equal(
    (await customer.request.get(url + "/admin/studio/analytics")).status(),
    404,
  );
  await button(admin, "Administration").click();
  await button(admin, "Analytics").first().click();
  const report = await (
    await admin.request.get(url + "/admin/studio/analytics")
  ).json();
  assert(report.queue.total >= 2);
  await admin
    .getByRole("heading", { name: "Queue entries · " + report.queue.total })
    .waitFor();
  await admin
    .getByRole("heading", { name: "Bookings · " + report.bookings.total })
    .waitFor();
  await narrow(admin);
  await capture(admin, "analytics");
  console.log(
    "Walk-in persistence, restricted analytics, booking and queue totals passed",
  );
  await button(customer, "History").click();
  const completedVisit = customer
    .locator("article")
    .filter({ hasText: "Ticket #2 · Completed" });
  await completedVisit.waitFor();
  await capture(customer, "rebook");
  await button(completedVisit, "Book again").click();
  const service = customer.locator("#booking-service");
  assert.equal(await service.inputValue(), "east-portrait");
  await customer.locator("[type=date]").fill(date);
  await button(customer, /9:00/i).first().click();
  await button(customer, "Confirm booking").waitFor();
  const countBefore = (await slots()).length;
  await button(customer, "Confirm booking").click();
  await customer.getByText("Visit booked.").waitFor();
  await customer.reload();
  await customer.getByText("Confirmed", { exact: true }).waitFor();
  assert.equal((await slots()).length, countBefore - 1);
  const saved = (
    await (await customer.request.get(url + "/bookings")).json()
  ).filter((v) => v.status === "CONFIRMED");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].branchServiceId, "east-portrait");
  console.log(
    "History rebooking preserved the exact offering through confirmation and reload",
  );
  await checkNotices({
    admin,
    customer,
    staff,
    button,
    post,
    saved,
    db,
    url,
    date,
    narrow,
    capture,
    inbox,
  });
  await button(customer, "Account").click();
  await customer.getByText("customer@pila.example").waitFor();
  await button(customer, "Dark mode").click();
  await customer.reload();
  await button(customer, "Account").click();
  assert.equal(
    await button(customer, "Dark mode").getAttribute("aria-pressed"),
    "true",
  );
  await narrow(customer);
  await audit(customer, "account dark");
  await button(customer, "Dark mode").click();
  await button(customer, "Sign out").click();
  await button(customer, "Sign in").waitFor();
  assert.equal((await customer.request.get(url + "/me")).status(), 401);
  await narrow(customer);
  await capture(customer, "signin");
  await audit(customer, "sign in");
  const tickets = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      post(staff, "/queue/east/walk-ins", {
        branchServiceId: "east-portrait",
        name: "Local visitor " + i,
      }),
    ),
  );
  const numbers = await Promise.all(
    tickets.map(async (response) => {
      assert.equal(response.status(), 201);
      return (await response.json()).queueNumber;
    }),
  );
  assert.equal(new Set(numbers).size, 20);
  const queue = await (await staff.request.get(url + "/queue/east")).json();
  for (const n of numbers)
    assert(queue.some((entry) => entry.queueNumber === n));
  console.log(
    "20 simultaneous walk-ins received unique persisted ticket numbers",
  );
  await staff.close();
  await admin.close();
  await other.close();
  // Give the independent account scenario its own rate-limit window.
  const app = await restart();
  for (let pass = 0; pass < 5; pass++) {
    await customer.goto(app + "/app");
    const create = customer.getByRole("link", { name: "Create an account" });
    await create.focus();
    await customer.keyboard.press("Enter");
    await customer.locator("input[name=fullName]").waitFor();
  }
  console.log("Five fresh keyboard registration transitions passed");
  await customer.locator("input[name=fullName]").fill("Test guest");
  await customer.locator("input[name=email]").fill("guest@example.test");
  await customer.locator("input[name=password]").fill("local-test-only");
  await customer.locator("input[name=confirmation]").fill("mismatch");
  await button(customer, "Create account").click();
  await customer.getByText("Enter the same password again.").waitFor();
  await customer.locator("input[name=confirmation]").fill("local-test-only");
  await button(customer, "Create account").click();
  await customer.getByText(/check your email to verify/i).waitFor();
  await capture(customer, "registration");
  const guest = "guest@example.test";
  const verification = app + linkFor(guest, "verify");
  await customer.goto(verification);
  await button(customer, "Verify email").click();
  await customer.getByText(/Email verified/).waitFor();
  await capture(customer, "verified");
  await customer.goto(verification);
  await button(customer, "Verify email").click();
  await customer.getByText(/invalid or has expired/).waitFor();
  async function signIn(pass) {
    await customer.goto(app + "/app");
    await customer.locator("input[name=email]").fill(guest);
    await customer.locator("input[name=password]").fill(pass);
    await button(customer, "Sign in").click();
    await button(customer, "Appointments").waitFor();
  }
  await signIn("local-test-only");
  assert.equal(await button(customer, "Administration").count(), 0);
  await customer.reload();
  await button(customer, "Account").click();
  await customer
    .getByRole("heading", { name: "Test guest", exact: true })
    .waitFor();
  await customer.getByText("guest@example.test").waitFor();

  await customer.getByLabel("Full name").fill("Updated guest");
  await customer.getByLabel("Phone").fill("5550123456");
  await button(customer, "Save profile").click();
  await customer.getByText("Profile saved.").waitFor();
  const reminders = customer.getByLabel("Queue reminders");
  const initial = await reminders.isChecked();
  await reminders.click();
  await button(customer, "Save preferences").click();
  await customer.getByText("Preferences saved.").waitFor();
  await customer.reload();
  await button(customer, "Account").click();
  await customer.getByRole("heading", { name: "Updated guest" }).waitFor();
  assert.equal(await customer.getByLabel("Phone").inputValue(), "5550123456");
  assert.equal(await reminders.isChecked(), !initial);
  await narrow(customer);
  await capture(customer, "profile");
  await audit(customer, "profile");
  await customer.getByLabel("Current password").fill("invalid-password");
  await customer.getByLabel("New password").fill("new-test-password");
  await button(customer, "Update password").click();
  await customer.getByText("Current password is incorrect.").waitFor();
  await customer.getByLabel("Current password").fill("local-test-only");
  await button(customer, "Update password").click();
  await button(customer, "Sign in").waitFor();
  await signIn("new-test-password");
  await button(customer, "Sign out").click();
  await customer.getByText("Forgot password?").click();
  await customer.getByLabel("Account email").fill(guest);
  await button(customer, "Request a reset link").click();
  await customer.getByText(/eligible account/).waitFor();
  const reset = app + linkFor(guest, "reset");
  await customer.goto(reset);
  await customer.getByLabel("New password").fill("recovered-password");
  await customer.getByLabel("Confirm password").fill("recovered-password");
  await button(customer, "Reset password").click();
  await customer.getByText(/reset successfully/).waitFor();
  await capture(customer, "recovered");
  await signIn("recovered-password");
  console.log(
    "Live registration, single-use verification, profile and preferences after reload, password change and recovery passed",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Browser booking, reload, check-in, live serving, completion, stale action and logout passed",
  );
}
