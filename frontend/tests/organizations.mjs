import assert from "node:assert/strict";

export async function verifyOrganizations({
  admin,
  staff,
  customer,
  post,
  url,
  button,
  capture,
  narrow,
}) {
  const create = { kind: "createOrganization", name: "Harbor Clinic" };
  for (const actor of [staff, customer])
    assert.equal((await post(actor, "/admin/studio", create)).status(), 404);
  assert.equal(
    (
      await post(admin, "/admin/studio", {
        kind: "deleteOrganization",
        confirmation: "Northstar Studio",
      })
    ).status(),
    409,
  );
  await admin.getByLabel("New organization").fill(create.name);
  await button(admin, "Create organization").click();
  const selector = admin.getByLabel("Manage organization");
  await admin.getByRole("heading", { name: create.name }).waitFor();
  const id = await selector.inputValue();
  assert(id && id !== "studio");
  const path = "/admin/" + id;
  const access = async (page) => (await page.request.get(url + path)).status();
  const remove = { kind: "deleteOrganization", confirmation: create.name };
  assert.equal(
    (await post(admin, path, { ...remove, confirmation: "Wrong" })).status(),
    409,
  );
  assert.equal(
    (
      await post(admin, path, {
        kind: "member",
        email: "admin@pila.example",
        role: "REMOVE",
        existing: true,
      })
    ).status(),
    409,
  );
  await button(admin, "Users & staff").click();
  await admin.getByLabel("Member email").fill("staff@pila.example");
  await button(admin, "Add member").click();
  await button(admin, "Make admin").waitFor();
  assert.equal((await post(admin, path, remove)).status(), 409);
  assert.equal(await access(staff), 404);
  const confirm = async (label) => {
    admin.once("dialog", (d) => d.accept());
    await button(admin, label).click();
  };
  await confirm("Make admin");
  await button(admin, "Make staff").waitFor();
  assert.equal(await access(staff), 200);
  assert.equal((await staff.request.get(url + "/admin/studio")).status(), 404);
  await admin.reload();
  await button(admin, "Administration").click();
  await selector.selectOption(id);
  await button(admin, "Users & staff").click();
  await button(admin, "Make staff").waitFor();
  await capture(admin, "members");
  await narrow(admin);
  await confirm("Make staff");
  await button(admin, "Make admin").waitFor();
  assert.equal(await access(staff), 404);
  await confirm("Remove member");
  await button(admin, "Remove member").waitFor({ state: "detached" });
  await admin.getByLabel("Member email").waitFor();
  assert.equal((await staff.request.get(url + "/queue/east")).status(), 200);
  await button(admin, "Organization").click();
  await admin.getByLabel("Type Harbor Clinic to confirm").fill(create.name);
  await confirm("Delete organization");
  await admin.getByRole("heading", { name: "Northstar Studio" }).waitFor();
  assert.equal(await access(admin), 404);
  await admin.reload();
  await button(admin, "Administration").click();
  await admin.getByRole("heading", { name: "Northstar Studio" }).waitFor();
  assert.equal(await selector.count(), 0);
  console.log(
    "Organization lifecycle, member promotion, demotion, removal, self-protection and cross-organization isolation passed",
  );
}
