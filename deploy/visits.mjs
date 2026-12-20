import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { messages } from "./local.mjs";

export async function checkVisits(browser, origin, admin, branch, secret) {
  const api = origin + "/api/live";
  const post = async (page, path, data, status = 200) => {
    const result = await page.request.post(api + path, {
      headers: { "X-Pila": "1" },
      data,
    });
    assert.equal(result.status(), status, path);
    return result.json();
  };
  const get = async (page, path) => {
    const result = await page.request.get(api + path);
    assert.equal(result.status(), 200, path);
    return result.json();
  };
  async function account(name) {
    const email = name + "@example.test";
    const password = createHmac("sha256", secret).update(name).digest("hex");
    const page = await browser.newPage({ ignoreHTTPSErrors: true });
    page.setDefaultTimeout(12000);
    const signup = await page.request.post(api + "/register", {
      headers: { "X-Pila": "1" },
      data: { email, password, name },
    });
    if (signup.status() === 202) {
      const message = messages().findLast(
        (m) => [m.to].flat().includes(email) && m.html.includes("?verify="),
      );
      const url = new URL(message.html.match(/href="([^"]+)"/)[1]);
      assert.equal(url.origin, origin);
      await post(page, "/verify-email", {
        token: url.searchParams.get("verify"),
      });
    } else assert.equal(signup.status(), 409);
    return async () => {
      await page.goto(origin + "/app");
      await page.getByLabel("Email").fill(email);
      await page.locator("input[name=password]").fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page
        .getByRole("button", { name: "Appointments", exact: true })
        .waitFor();
      return page;
    };
  }
  const staffLogin = await account("clerk");
  const customerLogin = await account("visitor");
  const path = "/admin/" + branch.organization.id;
  const branchId = branch.id;
  const settings = (await get(admin, path)).branches.find(
    (b) => b.id === branchId,
  );
  const change = (data) => post(admin, path, { branchId, ...data });
  if (
    !settings.staffAssignments.some(
      (a) => a.user.email === "clerk@example.test",
    )
  )
    await change({ kind: "staff", email: "clerk@example.test" });
  const name = "Consultation";
  if (!settings.branchServices.some((s) => s.service.name === name))
    await change({ kind: "offer", name, price: 100, durationMinutes: 30 });
  const date = new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10);
  const weekday = new Date(date)
    .toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })
    .toUpperCase();
  if (!settings.operatingHours.some((h) => h.weekday === weekday))
    await change({
      kind: "hours",
      weekday,
      opensAt: "09:00",
      closesAt: "17:00",
    });
  const branchServiceId = (await get(admin, path)).branches
    .find((b) => b.id === branchId)
    .branchServices.find((s) => s.service.name === name).id;
  const staff = await staffLogin(),
    customer = await customerLogin();
  const queue = "/queue/" + branchId;
  assert.equal((await customer.request.get(api + queue)).status(), 404);
  assert.equal((await staff.request.get(api + path)).status(), 404);
  const slots = "/slots?branchServiceId=" + branchServiceId + "&date=" + date;
  const interrupted = (await get(customer, "/bookings")).find(
    (b) =>
      b.status === "CONFIRMED" &&
      b.branchServiceId === branchServiceId &&
      b.scheduledAt.startsWith(date),
  );
  const scheduledAt =
    interrupted?.scheduledAt ?? (await get(customer, slots))[0];
  assert(scheduledAt);
  const visit =
    interrupted ??
    (await post(customer, "/bookings", { branchServiceId, scheduledAt }, 201));
  await post(customer, "/bookings", { branchServiceId, scheduledAt }, 409);
  await customer.reload();
  const card = customer
    .getByRole("article")
    .filter({
      has: customer.getByRole("heading", {
        name: name + " · " + branch.name,
        exact: true,
      }),
    })
    .filter({ hasText: "Cancel visit" })
    .first();
  await card.waitFor();
  assert(
    (await get(customer, "/bookings")).some(
      (b) => b.id === visit.id && b.status === "CONFIRMED",
    ),
  );
  customer.once("dialog", (dialog) => dialog.accept());
  const cancelled = customer.waitForResponse(
    (r) => r.url() === api + "/bookings/" + visit.id + "/cancel",
  );
  await card.getByRole("button", { name: "Cancel visit" }).click();
  assert.equal((await cancelled).status(), 200);
  assert((await get(customer, slots)).includes(scheduledAt));
  const ticket = await post(
    staff,
    queue + "/walk-ins",
    { branchServiceId, name: "Local visitor" },
    201,
  );
  for (const status of ["SERVING", "COMPLETED"])
    await post(staff, queue, { entryId: ticket.id, status });
  assert(!(await get(staff, queue)).some((t) => t.id === ticket.id));
  const totals = (await get(admin, path + "/analytics")).branches.find(
    (b) => b.id === branchId,
  );
  assert(totals.bookings > 0 && totals.queueEntries > 0);
  for (const page of [staff, customer]) await post(page, "/logout", {});
  console.log(
    "Staff and customer access, slot conflict, cancellation, walk-in service and analytics passed",
  );
}
