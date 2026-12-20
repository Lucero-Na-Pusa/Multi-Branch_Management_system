import assert from "node:assert/strict";

export async function verifyRecovery(db, linkFor, restart, failMail, prune) {
  assert.equal(typeof prune, "function", "Expected prune callback");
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
  const activeSession = await login("replacement-local-only");
  assert.equal((await call("me", undefined, activeSession)).status, 200);
  assert.equal((await forgot()).status, 200);
  const activeReset = token("reset");
  const pendingEmail = "prune-pending@example.org";
  assert.equal(
    (
      await call("register", {
        email: pendingEmail,
        password: "pending-local-only",
        name: "Pending prune test",
      })
    ).status,
    202,
  );
  const activeVerify = new URL(
    linkFor(pendingEmail, "verify"),
    base,
  ).searchParams.get("verify");
  const {
    rows: [{ id: userId }],
  } = await db.query('SELECT id FROM "User" WHERE email=$1', [email]);
  const {
    rows: [{ id: pendingUserId }],
  } = await db.query('SELECT id FROM "User" WHERE email=$1', [pendingEmail]);
  // Match Prisma's UTC TIMESTAMP(3) storage regardless of host or PostgreSQL session TimeZone.
  const expiredAt = new Date(Date.now() - 3600_000).toISOString();
  await db.query(
    'INSERT INTO "Session" (digest, "userId", "expiresAt") VALUES ($1, $2, $3::timestamptz AT TIME ZONE \'UTC\')',
    ["expired-session-prune-test", userId, expiredAt],
  );
  await db.query(
    `INSERT INTO "AccountToken" (id, "userId", "tokenHash", purpose, "expiresAt") VALUES
      ($1, $2, $3, 'PASSWORD_RESET', $4::timestamptz AT TIME ZONE 'UTC'),
      ($5, $2, $6, 'EMAIL_VERIFICATION', $4::timestamptz AT TIME ZONE 'UTC')`,
    [
      "expired-reset-prune-test",
      userId,
      "expired-reset-hash-prune-test",
      expiredAt,
      "expired-verify-prune-test",
      "expired-verify-hash-prune-test",
    ],
  );
  const seededIds = ["expired-reset-prune-test", "expired-verify-prune-test"];
  const counts = async () => {
    const cutoff = new Date().toISOString();
    return {
      expiredSessions: Number(
        (
          await db.query(
            'SELECT count(*) FROM "Session" WHERE "userId"=$1 AND "expiresAt" <= ($2::timestamptz AT TIME ZONE \'UTC\')',
            [userId, cutoff],
          )
        ).rows[0].count,
      ),
      activeSessions: Number(
        (
          await db.query(
            'SELECT count(*) FROM "Session" WHERE "userId"=$1 AND "expiresAt" > ($2::timestamptz AT TIME ZONE \'UTC\')',
            [userId, cutoff],
          )
        ).rows[0].count,
      ),
      expiredTokens: Number(
        (
          await db.query(
            'SELECT count(*) FROM "AccountToken" WHERE "userId"=$1 AND "expiresAt" <= ($2::timestamptz AT TIME ZONE \'UTC\')',
            [userId, cutoff],
          )
        ).rows[0].count,
      ),
      activeResetTokens: Number(
        (
          await db.query(
            `SELECT count(*) FROM "AccountToken" WHERE "userId"=$1 AND purpose='PASSWORD_RESET' AND "expiresAt" > ($2::timestamptz AT TIME ZONE 'UTC')`,
            [userId, cutoff],
          )
        ).rows[0].count,
      ),
      activeVerifyTokens: Number(
        (
          await db.query(
            `SELECT count(*) FROM "AccountToken" WHERE "userId"=$1 AND purpose='EMAIL_VERIFICATION' AND "expiresAt" > ($2::timestamptz AT TIME ZONE 'UTC')`,
            [pendingUserId, cutoff],
          )
        ).rows[0].count,
      ),
    };
  };
  assert.deepEqual(await counts(), {
    expiredSessions: 1,
    activeSessions: 1,
    expiredTokens: 2,
    activeResetTokens: 1,
    activeVerifyTokens: 1,
  });
  await prune();
  check(
    "Expired sessions and tokens pruned while active records remain",
    await counts(),
    {
      expiredSessions: 0,
      activeSessions: 1,
      expiredTokens: 0,
      activeResetTokens: 1,
      activeVerifyTokens: 1,
    },
  );
  assert.equal(
    (
      await db.query('SELECT digest FROM "Session" WHERE digest=$1', [
        "expired-session-prune-test",
      ])
    ).rowCount,
    0,
  );
  assert.equal(
    (
      await db.query('SELECT id FROM "AccountToken" WHERE id = ANY($1)', [
        seededIds,
      ])
    ).rowCount,
    0,
  );
  const globalAfter = new Date().toISOString();
  assert.equal(
    Number(
      (
        await db.query(
          'SELECT count(*) FROM "Session" WHERE "expiresAt" <= ($1::timestamptz AT TIME ZONE \'UTC\')',
          [globalAfter],
        )
      ).rows[0].count,
    ),
    0,
  );
  assert.equal(
    Number(
      (
        await db.query(
          'SELECT count(*) FROM "AccountToken" WHERE "expiresAt" <= ($1::timestamptz AT TIME ZONE \'UTC\')',
          [globalAfter],
        )
      ).rows[0].count,
    ),
    0,
  );
  assert.equal((await call("me", undefined, activeSession)).status, 200);
  await prune();
  assert.deepEqual(await counts(), {
    expiredSessions: 0,
    activeSessions: 1,
    expiredTokens: 0,
    activeResetTokens: 1,
    activeVerifyTokens: 1,
  });
  assert.equal((await call("me", undefined, activeSession)).status, 200);
  assert.equal(
    (await call("verify-email", { token: activeVerify })).status,
    200,
  );
  assert.equal((await reset(activeReset)).status, 200);
  assert.equal((await call("me", undefined, activeSession)).status, 401);

  console.log(
    "Production mode, secure cookie flags, demo denial, revoked sessions, expired and replaced links, and auth pruning passed",
  );
}
