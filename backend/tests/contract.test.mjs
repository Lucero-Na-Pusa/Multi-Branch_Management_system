import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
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

test("production requires an HTTPS origin without a path or embedded credentials", () => {
  for (const base of [
    "",
    "http://pila.test",
    "https://pila.test/path",
    "https://name@pila.test",
    "https://pila.test?x=1",
    "https://pila.test/",
  ]) {
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", 'await import("./build/src/live.js")'],
      {
        env: {
          ...process.env,
          NODE_ENV: "production",
          APP_BASE_URL: base,
          DATABASE_URL: "postgresql://localhost/unused",
        },
        encoding: "utf8",
        timeout: 15000,
      },
    );
    if (base === "https://pila.test/")
      assert.equal(result.status, 0, result.stderr);
    else {
      assert.equal(result.status, 1);
      assert.match(result.stderr, /APP_BASE_URL|Invalid URL/);
    }
  }
});

test("trusted proxy must be an individual IP address", () => {
  for (const value of [
    "",
    "0.0.0.0/0",
    "172.29.244.2,172.29.244.3",
    "loopback",
  ]) {
    const result = spawnSync(process.execPath, ["build/src/server.js"], {
      env: {
        ...process.env,
        PILA_PROXY_IP: value,
        APP_BASE_URL: "https://pila.test",
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://localhost/unused",
        PORT: "0",
      },
      encoding: "utf8",
      timeout: 15000,
    });
    assert.equal(result.status, 1, value);
    assert.match(
      result.stderr,
      /PILA_PROXY_IP must be one proxy IP address/,
      value,
    );
  }
});

test("trusted proxy scopes X-Forwarded-For rate-limit bucketing to the configured IP", async () => {
  async function withServer(proxyIp, fn) {
    const child = spawn(process.execPath, ["build/src/server.js"], {
      env: {
        ...process.env,
        PILA_PROXY_IP: proxyIp,
        APP_BASE_URL: "https://pila.test",
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://localhost/unused",
        HOST: "127.0.0.1",
        PORT: "0",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      const origin = await new Promise((resolve, reject) => {
        let stderr = "";
        child.stderr.on("data", (d) => {
          stderr += String(d);
        });
        child.once("error", reject);
        child.once("exit", (code) =>
          reject(new Error(`Server exited (${code}): ${stderr}`)),
        );
        child.stdout.on("data", (d) => {
          const match = String(d).match(/Server running at (http:\/\/127\.0\.0\.1:\d+)/);
          if (match) resolve(match[1]);
        });
      });
      await fn(origin);
    } finally {
      if (child.exitCode === null) {
        const exited = once(child, "exit");
        child.kill();
        await exited;
      }
    }
  }

  const attempt = async (origin, forwardedFor) =>
    (
      await fetch(origin + "/api/live/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Pila": "1",
          "X-Forwarded-For": forwardedFor,
        },
        body: "{}",
      })
    ).status;

  await withServer("127.0.0.1", async (origin) => {
    const statuses = [];
    for (let i = 0; i < 11; i++)
      statuses.push(await attempt(origin, "198.51.100.1"));
    assert.deepEqual(statuses, [...Array(10).fill(400), 429]);
    assert.equal(await attempt(origin, "198.51.100.2"), 400);
  });

  await withServer("192.0.2.1", async (origin) => {
    const statuses = [];
    for (let i = 1; i <= 11; i++)
      statuses.push(await attempt(origin, `198.51.100.${i}`));
    assert.deepEqual(statuses, [...Array(10).fill(400), 429]);
  });
});
