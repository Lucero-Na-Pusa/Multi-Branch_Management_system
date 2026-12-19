import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { isDirectory } from "../build/src/directoryContract.js";

const hour = { weekday: "MONDAY", opensAt: "09:00", closesAt: "17:00" };
const service = {
  branchServiceId: "offer",
  name: "Visit",
  durationMinutes: 10,
};
const branch = {
  id: "b",
  name: "East",
  address: "Main Street",
  organization: { id: "o", name: "Studio" },
  operatingHours: [hour],
  services: [service],
};

test("directory accepts empty and valid lists and rejects malformed nested records", () => {
  assert(isDirectory([]));
  assert(isDirectory([branch]));
  for (const invalid of [
    null,
    {},
    { ...branch, name: " " },
    { ...branch, organization: null },
    ...[
      null,
      { ...hour, weekday: "Yesterday" },
      { ...hour, opensAt: "24:00" },
      { ...hour, closesAt: "12:60" },
    ].map((h) => ({ ...branch, operatingHours: [h] })),
    ...[null, 0, -1, 1.5, "15"].map((durationMinutes) => ({
      ...branch,
      services: [{ ...service, durationMinutes }],
    })),
  ])
    assert.equal(isDirectory([branch, invalid]), false);
});

test("seed refuses unsafe targets before connecting", () => {
  for (const [target, mode] of [
    ["example.org/pila_demo"],
    ["localhost/postgres"],
    ["localhost/pila_demo?host=example.org"],
    ["localhost/pila_demo", "production"],
  ]) {
    const result = spawnSync(process.execPath, ["prisma/seed.mjs"], {
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_URL: "postgresql://" + target,
        NODE_ENV: mode ?? "test",
      },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Seed requires a local/);
  }
});
