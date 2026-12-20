import assert from "node:assert/strict";

export async function verifyRecovery(db, linkFor, restart, failMail) {
  let base = await restart();
  const email = "recovery@example.org";
  const password = "temporary-local-only";
  const account = { email, password, name: "Recovery test" };
  const call = (path, data, cookie = "") =>
    fetch(base + "/api/live/" + path, {
      method: data ? (path === "profile/password" ? "PATCH" : "POST") : "GET",
      headers: { "X-Pila": "1", "Content-Type": "application/json", cookie },
      body: JSON.stringify(data),
    });
  const token = (key) =>
    new URL(linkFor(email, key), base).searchParams.get(key);
  const forgot = () => call("forgot-password", { email });
  const reset = (value) =>
    call("reset-password", {
      token: value,
      password: "replacement-local-only",
    });
  const login = async (password) => {
    const response = await call("login", { email, password });
    assert.equal(response.status, 200);
    const header = response.headers.get("set-cookie");
    for (const flag of [
      "Secure",
      "HttpOnly",
      "SameSite=Strict",
      "Path=/api/live",
    ])
      assert(header.includes(flag));
    return header.split(";")[0];
  };
  const check = (name, actual, expected) => {
    assert.deepEqual(actual, expected, name);
    console.log(name, "passed");
  };
  assert.equal(
    (await call("login", { email: "admin@pila.example", password })).status,
    403,
  );
  failMail(true);
  assert.equal((await call("register", account)).status, 503);
  failMail(false);
  const retry = await call("register", account);
  check("Retry after provider outage", retry.status, 202);

  const verification = token("verify");
  assert.equal((await reset(verification)).status, 400);
  assert.equal(
    (await call("verify-email", { token: verification })).status,
    200,
  );

  assert.equal((await call("register", account)).status, 409);
  const first = await login(password);
  const second = await login(password);
  assert.equal((await forgot()).status, 200);
  const stale = token("reset");
  const changed = "changed-local-only";
  assert.equal(
    (
      await call(
        "profile/password",
        { currentPassword: password, newPassword: changed },
        first,
      )
    ).status,
    200,
  );
  for (const cookie of [first, second])
    assert.equal((await call("me", undefined, cookie)).status, 401);
  check(
    "Reset link invalidated on password change",
    (await reset(stale)).status,
    400,
  );
  base = await restart();
  failMail(true);
  const missing = await call("forgot-password", {
    email: "absent@example.org",
  });
  const existing = await forgot();
  check(
    "Identical recovery response during delivery outage",
    [existing.status, await existing.json()],
    [missing.status, await missing.json()],
  );
  failMail(false);
  await forgot();
  const expired = token("reset");
  await db.query(
    'UPDATE "AccountToken" SET "expiresAt"=now() - interval \'2 days\' WHERE "userId"=(SELECT id FROM "User" WHERE email=$1)',
    [email],
  );
  assert.equal((await reset(expired)).status, 400);
  await forgot();
  const previous = token("reset");
  await forgot();
  const latest = token("reset");
  assert.equal((await reset(previous)).status, 400);
  const results = await Promise.all([reset(latest), reset(latest)]);
  check(
    "Concurrent reset accepts only one request",
    results.map((r) => r.status).sort(),
    [200, 400],
  );
  assert.equal((await reset(latest)).status, 400);
  base = await restart();
  await login("replacement-local-only");

  console.log(
    "Production mode, secure cookie flags, demo denial, revoked sessions, expired and replaced links passed",
  );
}
