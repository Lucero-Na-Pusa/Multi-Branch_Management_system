import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);

export async function audit(page, screen) {
  const axe = process.env.PILA_AXE?.trim();
  const mode = axe?.toLowerCase();
  if (!axe || mode === "0" || mode === "false") return;
  const path =
    mode === "1" || mode === "true"
      ? require.resolve("axe-core/axe.min.js")
      : axe;
  if (!(await page.evaluate(() => Boolean(window.axe))))
    await page.addScriptTag({ path });
  const issues = await page.evaluate(async () =>
    (
      await window.axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
        },
      })
    ).violations.map((i) => ({
      id: i.id,
      impact: i.impact,
      nodes: i.nodes.map((n) => ({
        target: n.target,
        failureSummary: n.failureSummary,
      })),
    })),
  );
  console.log("Accessibility", screen, JSON.stringify(issues));
  assert.deepEqual(
    issues,
    [],
    `Accessibility violations on ${screen}: ${JSON.stringify(issues)}`,
  );
}
export async function verifyAuditGate(browser) {
  const previous = process.env.PILA_AXE;
  const brokenHtml =
    '<html><head><title></title></head><body><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="><button></button></body></html>';
  const probe = await browser.newPage();
  try {
    await probe.setContent(brokenHtml);
    for (const disabled of [undefined, "", "0", "false", "FALSE"]) {
      if (disabled === undefined) delete process.env.PILA_AXE;
      else process.env.PILA_AXE = disabled;
      await audit(probe, "disabled probe");
    }
    for (const enabled of [
      "1",
      "true",
      "TRUE",
      require.resolve("axe-core/axe.min.js"),
    ]) {
      await probe.goto("about:blank");
      await probe.setContent(brokenHtml);
      process.env.PILA_AXE = enabled;
      await assert.rejects(
        () => audit(probe, `violation probe (${enabled})`),
        /Accessibility violations on violation probe/,
      );
    }
    await probe.goto("about:blank");
    await probe.setContent(
      '<html lang="en"><head><title>Accessible</title></head><body><main><h1>Clean</h1></main></body></html>',
    );
    process.env.PILA_AXE = "true";
    await audit(probe, "clean probe");
  } finally {
    if (previous === undefined) delete process.env.PILA_AXE;
    else process.env.PILA_AXE = previous;
    await probe.close();
  }
}
export async function checkOperations({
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
}) {
  const closure = { kind: "closure", date, closed: true, branchId: "east" };
  assert.equal((await post(staff, "/admin/studio", closure)).status(), 404);
  assert.equal(
    (
      await post(admin, "/admin/studio", { ...closure, branchId: "central" })
    ).status(),
    404,
  );
  await button(admin, "Operations").click();
  const east = admin.getByRole("region", { name: "East Annex" });
  await east.getByLabel("Closed date").fill(date);
  await button(east, "Close date").click();
  await button(east, "Reopen " + date).waitFor();
  assert.deepEqual(await slots(), []);
  assert.equal((await post(customer, "/bookings", book)).status(), 409);
  await capture(admin, "operations");
  await audit(admin, "operations");
  await narrow(admin);
  await button(east, "Reopen " + date).click();
  await admin.getByText("Date reopened.").waitFor();
  assert.equal((await slots()).length, 9);
  await east.getByLabel("Cancel before").fill("60");
  await east.getByLabel("Check-in grace").fill("15");
  await button(east, "Save deadlines").click();
  await admin.getByText("Deadlines saved.").waitFor();
  await admin.reload();
  await button(admin, "Administration").click();
  await button(admin, "Operations").click();
  assert.equal(await east.getByLabel("Cancel before").inputValue(), "60");
  assert.equal(await east.getByLabel("Check-in grace").inputValue(), "15");
  console.log(
    "Branch closures, reopening, permission boundaries and saved deadlines passed",
  );
}
export async function checkNotices({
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
}) {
  const id = saved[0].id;
  const announcement = {
    kind: "announcement",
    branchId: "east",
    message: "Private branch update",
  };
  assert.equal(
    (
      await post(admin, "/admin/studio", {
        kind: "closure",
        date,
        closed: true,
        branchId: "east",
      })
    ).status(),
    409,
  );
  assert.equal(
    (await post(customer, "/admin/studio", announcement)).status(),
    404,
  );
  assert.equal(
    (await post(admin, "/admin/studio", announcement)).status(),
    200,
  );
  const read = async (page) =>
    (await page.request.get(url + "/notices")).json();
  assert(
    !(await read(customer)).some((n) => n.title === "Branch announcement"),
  );
  await button(customer, "Account").click();
  await customer.getByLabel("Branch alerts").check();
  await button(customer, "Save preferences").click();
  await customer.getByText("Preferences saved.").waitFor();
  await button(admin, "Operations").click();
  const east = admin.getByRole("region", { name: "East Annex" });
  await east.getByLabel("Message").fill("Use the east entrance <today>");
  admin.once("dialog", (d) => d.accept());
  await button(east, "Send announcement").click();
  await admin.getByText(/Announcement queued/).waitFor();
  await button(customer, "Notifications").click();
  await customer.getByText(/Use the east entrance/).waitFor();
  const expected = [
    "Booking confirmed",
    "Queue reminder",
    "Ticket recalled",
    "Your turn",
    "Branch announcement",
  ];
  for (const title of expected)
    await customer
      .getByRole("heading", { name: title, exact: true })
      .first()
      .waitFor();
  const sent = () =>
    inbox.filter((m) => [m.to].flat().includes("customer@pila.example"));
  for (
    let i = 0;
    i < 50 && !expected.every((t) => sent().some((m) => m.subject === t));
    i++
  )
    await delay(200);
  for (const t of expected)
    assert(
      sent().some((m) => m.subject === t),
      t,
    );
  assert(sent().some((m) => m.html.includes("&lt;today&gt;")));
  assert(!(await read(staff)).some((n) => n.title === "Branch announcement"));
  await capture(customer, "notifications");
  await audit(customer, "notifications");
  await narrow(customer);
  await button(customer, "Mark all as read").click();
  await button(customer, "Mark all as read").waitFor({ state: "detached" });
  assert((await read(customer)).every((n) => n.readAt));
  await db.query(
    `UPDATE "Booking" SET "scheduledAt"=(now() AT TIME ZONE 'UTC')+interval '5 minutes' WHERE id=$1`,
    [id],
  );
  assert.equal(
    (await post(customer, "/bookings/" + id + "/cancel", {})).status(),
    409,
  );
  await db.query(
    `UPDATE "Booking" SET "scheduledAt"=(now() AT TIME ZONE 'UTC')-interval '20 minutes' WHERE id=$1`,
    [id],
  );
  assert.equal(
    (await post(customer, "/bookings/" + id + "/check-in", {})).status(),
    409,
  );
  await button(customer, "History").click();
  await customer
    .getByText("Missed", { exact: true })
    .waitFor({ timeout: 15000 });
  await capture(customer, "missed");
  await audit(customer, "missed history");
  console.log(
    "Inbox, local provider delivery, opt-outs, read state, skip/recall and automatic missed visits passed",
  );
}
