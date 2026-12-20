import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
assert(
  existsSync(
    fileURLToPath(new URL("../backend/node_modules/pg", import.meta.url)),
  ),
  "Install backend dependencies first (npm --prefix backend ci) so verify-staging.mjs --check-db-grants can run",
);

const runId = randomUUID().slice(0, 8);
const project = `pila-rel-${runId}`;

const tempDir = mkdtempSync(join(tmpdir(), "pila-release-ci-"));
chmodSync(tempDir, 0o755);
const secretDir = join(tempDir, "secrets");
mkdirSync(secretDir, { mode: 0o755 });
chmodSync(secretDir, 0o755);

const writeSecret = (name, value) => {
  const file = join(secretDir, name);
  writeFileSync(file, value, "utf8");
  chmodSync(file, 0o644);
  return file;
};

const docker = (args, options = {}) =>
  execFileSync("docker", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
    ...options,
  });

const dockerCapture = (args, options = {}) =>
  spawnSync("docker", args, {
    cwd: root,
    encoding: "utf8",
    ...options,
  });

const caddyfile = fileURLToPath(
  new URL("./Caddyfile.release", import.meta.url),
);
const provisionSql = readFileSync(
  new URL("./provision-roles.sql", import.meta.url),
  "utf8",
);
const grantsSql = readFileSync(
  new URL("./runtime-grants.sql", import.meta.url),
  "utf8",
);
const backupHostSh = readFileSync(
  new URL("./backup-host.sh", import.meta.url),
  "utf8",
);

const superPassword = "super_ci_only";
const ownerPassword = "owner_ci_only";
const runtimePassword = "runtime_ci_only";
const dbName = "pila_release";

const overrideFile = join(tempDir, "compose.ci.yaml");
writeFileSync(
  overrideFile,
  `services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: ${superPassword}
      POSTGRES_DB: ${dbName}
    ports:
      - "127.0.0.1:0:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U postgres -d ${dbName}"]
      interval: 1s
      timeout: 5s
      retries: 30
  app:
    restart: "no"
    healthcheck:
      interval: 1s
  proxy:
    restart: "no"
    ports: !override
      - "127.0.0.1:0:443"
`,
  "utf8",
);

const standaloneEnv = {
  ...process.env,
  PILA_DOMAIN: "staging.pila.example",
  RESEND_FROM: "no-reply@pila.example",
  PILA_SECRET_DIR: secretDir,
};

const runtimeEnv = {
  ...process.env,
  PILA_DOMAIN: "localhost",
  RESEND_FROM: "no-reply@pila.example",
  PILA_SECRET_DIR: secretDir,
};

const composeBase = [
  "compose",
  "-p",
  project,
  "--project-directory",
  root,
  "-f",
  "compose.release.yaml",
  "-f",
  overrideFile,
];

const composeRun = (args, options = {}) =>
  docker([...composeBase, ...args], { env: runtimeEnv, ...options });

const composeCapture = (args, options = {}) =>
  dockerCapture([...composeBase, ...args], { env: runtimeEnv, ...options });

let composeStarted = false;

try {
  // 1. Validate backup-host.sh POSIX syntax.
  docker(["run", "--rm", "-i", "postgres:16-alpine", "sh", "-n"], {
    input: backupHostSh,
  });
  console.log("OK deploy/backup-host.sh syntax");

  // 2. Validate standalone compose.release.yaml bindings and security invariants.
  writeSecret(
    "migration_url",
    `postgresql://pila_owner:${ownerPassword}@db:5432/${dbName}\r\n`,
  );
  writeSecret(
    "runtime_url",
    `postgresql://pila_runtime:${runtimePassword}@db:5432/${dbName}\r\n`,
  );
  writeSecret("mail_key", "ci-only-mail-key\r\n");

  docker(
    [
      "compose",
      "-f",
      "compose.release.yaml",
      "--profile",
      "migration",
      "config",
      "--quiet",
    ],
    { env: standaloneEnv },
  );
  const rendered = JSON.parse(
    docker(
      [
        "compose",
        "-f",
        "compose.release.yaml",
        "--profile",
        "migration",
        "config",
        "--format",
        "json",
      ],
      { env: standaloneEnv },
    ),
  );
  const { migrate, app, proxy } = rendered.services ?? {};
  assert(migrate && app && proxy, "Expected migrate, app and proxy services");
  const secretSources = (svc) =>
    (svc.secrets ?? []).map((s) => s.source).sort();
  assert.deepEqual(secretSources(migrate), ["migration_url"]);
  assert.deepEqual(secretSources(app), ["mail_key", "runtime_url"]);
  assert.equal(
    app.environment?.PILA_PROXY_IP,
    "172.29.244.2",
    "Expected PILA_PROXY_IP=172.29.244.2",
  );
  assert.equal(
    proxy.networks?.default?.ipv4_address,
    app.environment?.PILA_PROXY_IP,
    "Expected proxy ipv4_address to match PILA_PROXY_IP",
  );
  assert.equal(proxy.depends_on?.app?.condition, "service_healthy");
  assert(
    (proxy.configs ?? []).some(
      (c) => c.source === "proxy" && c.target === "/etc/caddy/Caddyfile",
    ),
    "Expected proxy Caddyfile config mount",
  );
  assert.deepEqual(
    (proxy.ports ?? []).map((p) => Number(p.target)).sort((a, b) => a - b),
    [80, 443],
    "Expected proxy to publish ports 80 and 443",
  );
  assert(Array.isArray(app.healthcheck?.test), "Expected app healthcheck");
  console.log("OK compose.release.yaml validation");

  // 3. Validate deploy/Caddyfile.release via Caddy itself.
  docker([
    "run",
    "--rm",
    "-e",
    "PILA_DOMAIN=staging.pila.example",
    "-v",
    `${caddyfile}:/etc/caddy/Caddyfile:ro`,
    "caddy:2-alpine",
    "caddy",
    "validate",
    "--config",
    "/etc/caddy/Caddyfile",
    "--adapter",
    "caddyfile",
  ]);
  const adapted = JSON.parse(
    docker([
      "run",
      "--rm",
      "-e",
      "PILA_DOMAIN=staging.pila.example",
      "-v",
      `${caddyfile}:/etc/caddy/Caddyfile:ro`,
      "caddy:2-alpine",
      "caddy",
      "adapt",
      "--config",
      "/etc/caddy/Caddyfile",
      "--adapter",
      "caddyfile",
    ]),
  );
  const servers = Object.values(adapted?.apps?.http?.servers ?? {});
  assert(servers.length > 0, "Expected at least one Caddy HTTP server");
  assert.deepEqual(
    servers[0].protocols,
    ["h1", "h2"],
    "Expected h1 and h2 only (no h3)",
  );
  const adaptedText = JSON.stringify(adapted);
  for (const header of [
    "Strict-Transport-Security",
    "Content-Security-Policy",
    "X-Content-Type-Options",
    "Referrer-Policy",
    "X-Frame-Options",
    "app:3000",
  ]) {
    assert(
      adaptedText.includes(header),
      `Expected ${header} in adapted Caddyfile`,
    );
  }
  console.log("OK deploy/Caddyfile.release validation");

  // 4. Build both Dockerfile release targets (app and migrate) under isolated project tags.
  composeStarted = true;
  composeRun(["--profile", "migration", "build", "app", "migrate"], {
    stdio: "inherit",
  });
  console.log("OK Dockerfile build (app and migrate targets)");

  // 5. Start ephemeral PostgreSQL 16 on Compose's release network and apply provision-roles.sql.
  composeRun(["up", "-d", "--wait", "db"]);

  const pgPort = composeRun(["port", "db", "5432"])
    .trim()
    .match(/^127\.0\.0\.1:(\d+)$/)?.[1];
  assert(pgPort, "Expected ephemeral loopback PostgreSQL port");

  composeRun(
    [
      "exec",
      "-T",
      "db",
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-v",
      `owner_password=${ownerPassword}`,
      "-v",
      `runtime_password=${runtimePassword}`,
      "-U",
      "postgres",
      "-d",
      dbName,
    ],
    { input: provisionSql },
  );
  console.log("OK deploy/provision-roles.sql applied");

  // 6. Exercise compose.release.yaml's actual migrate command: reject empty/CRLF-only secret, then apply + replay.
  writeSecret("migration_url", "\r\n");
  const emptyMigrate = composeCapture(["run", "--rm", "migrate"]);
  assert.notEqual(
    emptyMigrate.status,
    0,
    "Expected migrate command to reject empty/CRLF-only migration_url secret",
  );
  writeSecret(
    "migration_url",
    `postgresql://pila_owner:${ownerPassword}@db:5432/${dbName}\r\n`,
  );

  const firstMigrate = composeRun(["run", "--rm", "migrate"]);
  assert.match(
    firstMigrate,
    /All migrations have been successfully applied|No pending migrations to apply/,
  );
  const secondMigrate = composeRun(["run", "--rm", "migrate"]);
  assert.match(secondMigrate, /No pending migrations to apply/);
  console.log(
    "OK compose.release.yaml migrate service rejected empty secret, applied and replayed as pila_owner",
  );

  // 7. Apply deploy/runtime-grants.sql as pila_owner and verify role, schema, table, and 42501 invariants.
  composeRun(
    [
      "exec",
      "-T",
      "-e",
      `PGPASSWORD=${ownerPassword}`,
      "db",
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "pila_owner",
      "-d",
      dbName,
    ],
    { input: grantsSql },
  );
  console.log("OK deploy/runtime-grants.sql applied as pila_owner");

  const psqlAsPostgres = (sql) =>
    composeRun(
      [
        "exec",
        "-T",
        "db",
        "psql",
        "-XAtq",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
        "-d",
        dbName,
      ],
      { input: sql },
    ).trim();

  const roleCheck = psqlAsPostgres(`
    SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolcanlogin
    FROM pg_roles
    WHERE rolname IN ('pila_owner', 'pila_runtime')
    ORDER BY rolname;
  `);
  assert.equal(
    roleCheck,
    ["pila_owner|f|f|f|f|t", "pila_runtime|f|f|f|f|t"].join("\n"),
    `Unexpected role attributes:\n${roleCheck}`,
  );

  const schemaCheck = psqlAsPostgres(`
    SELECT
      pg_get_userbyid(nspowner),
      has_schema_privilege('public', 'public', 'CREATE'),
      has_schema_privilege('pila_runtime', 'public', 'USAGE'),
      has_schema_privilege('pila_runtime', 'public', 'CREATE')
    FROM pg_namespace
    WHERE nspname = 'public';
  `);
  assert.equal(
    schemaCheck,
    "pila_owner|f|t|f",
    `Unexpected public schema ownership/privileges: ${schemaCheck}`,
  );

  const tableAudit = psqlAsPostgres(`
    SELECT
      c.relname,
      has_table_privilege('pila_runtime', c.oid, 'SELECT')
        AND has_table_privilege('pila_runtime', c.oid, 'INSERT')
        AND has_table_privilege('pila_runtime', c.oid, 'UPDATE')
        AND has_table_privilege('pila_runtime', c.oid, 'DELETE') AS full_dml
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relname <> '_prisma_migrations'
    ORDER BY c.relname;
  `)
    .split(/\r?\n/)
    .filter(Boolean);
  assert(
    tableAudit.length >= 13,
    `Expected at least 13 application tables, got ${tableAudit.length}`,
  );
  const missingGrants = tableAudit
    .filter((row) => !row.endsWith("|t"))
    .map((row) => row.split("|")[0]);
  assert.deepEqual(
    missingGrants,
    [],
    `Tables missing pila_runtime DML grants in deploy/runtime-grants.sql: ${missingGrants.join(", ")}`,
  );

  const ungrantedSequences = psqlAsPostgres(`
    SELECT s.sequencename
    FROM pg_sequences s
    WHERE s.schemaname = 'public'
      AND NOT has_sequence_privilege(
        'pila_runtime',
        format('%I.%I', s.schemaname, s.sequencename),
        'USAGE, SELECT'
      );
  `)
    .split(/\r?\n/)
    .filter(Boolean);
  assert.deepEqual(
    ungrantedSequences,
    [],
    `Sequences missing pila_runtime grants: ${ungrantedSequences.join(", ")}`,
  );

  const migrationsPrivileges = psqlAsPostgres(`
    SELECT
      has_table_privilege('pila_runtime', 'public."_prisma_migrations"', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER');
  `);
  assert.equal(
    migrationsPrivileges,
    "f",
    "Expected pila_runtime to have zero privileges on _prisma_migrations",
  );

  composeRun(
    [
      "exec",
      "-T",
      "-e",
      `PGPASSWORD=${runtimePassword}`,
      "db",
      "psql",
      "-X",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "pila_runtime",
      "-d",
      dbName,
    ],
    {
      input: `
        SELECT count(*) FROM public."Branch";
        DO $$
        DECLARE
          stmt text;
        BEGIN
          FOREACH stmt IN ARRAY ARRAY[
            'CREATE TABLE public._pila_grant_probe(id int)',
            'SELECT count(*) FROM public."_prisma_migrations"',
            'ALTER TABLE public."Branch" ADD COLUMN _pila_probe int',
            'DROP TABLE public."Branch"',
            'TRUNCATE TABLE public."Branch"'
          ] LOOP
            BEGIN
              EXECUTE stmt;
              RAISE EXCEPTION 'Expected 42501 for: %', stmt;
            EXCEPTION WHEN insufficient_privilege THEN
              NULL;
            END;
          END LOOP;
        END $$;
      `,
    },
  );
  console.log("OK pila_runtime positive and negative SQL grant invariants");

  // 8. Test deploy/backup-host.sh positive dump/checksum + negative pg_dump and pg_restore cleanup.
  composeRun(
    [
      "exec",
      "-T",
      "db",
      "sh",
      "-ec",
      `
        mkdir -p /tmp/pila-bk/ok /tmp/pila-bk/fail-dump /tmp/pila-bk/fail-restore /tmp/pila-bk/fake-bin
        cat > /tmp/pila-bk/backup-host.sh
        chmod 700 /tmp/pila-bk/backup-host.sh
        cat > /tmp/pila-bk/pg_service.conf <<'EOF'
[pila_owner]
host=127.0.0.1
port=5432
dbname=${dbName}
user=pila_owner
password=${ownerPassword}
EOF
        chmod 600 /tmp/pila-bk/pg_service.conf
        out="$(PGSERVICEFILE=/tmp/pila-bk/pg_service.conf sh /tmp/pila-bk/backup-host.sh /tmp/pila-bk/ok)"
        test -s "$out"
        test -s "$out.sha256"
        test "$(stat -c %a /tmp/pila-bk/ok)" = 700
        test "$(stat -c %a "$out")" = 600
        test "$(stat -c %a "$out.sha256")" = 600
        sha256sum -c "$out.sha256" >/dev/null

        if PGSERVICEFILE=/tmp/pila-bk/pg_service.conf PILA_PG_SERVICE=missing_service sh /tmp/pila-bk/backup-host.sh /tmp/pila-bk/fail-dump 2>/dev/null; then
          exit 1
        fi
        test -z "$(ls -A /tmp/pila-bk/fail-dump)"

        cat > /tmp/pila-bk/fake-bin/pg_restore <<'EOF'
#!/bin/sh
test -s "$2" && touch /tmp/pila-bk/saw-nonempty-dump
exit 1
EOF
        chmod 700 /tmp/pila-bk/fake-bin/pg_restore
        if PATH="/tmp/pila-bk/fake-bin:$PATH" PGSERVICEFILE=/tmp/pila-bk/pg_service.conf sh /tmp/pila-bk/backup-host.sh /tmp/pila-bk/fail-restore 2>/dev/null; then
          exit 1
        fi
        test -f /tmp/pila-bk/saw-nonempty-dump
        test -z "$(ls -A /tmp/pila-bk/fail-restore)"
      `,
    ],
    { input: backupHostSh },
  );
  console.log(
    "OK deploy/backup-host.sh positive backup/checksum and failed dump/restore cleanup",
  );

  // 9. Boot real compose.release.yaml app + proxy (exercising real secrets, command, healthcheck, static proxy IP, and Caddyfile config).
  composeRun(["up", "-d", "--wait", "app", "proxy"]);

  const appContainer = composeRun(["ps", "-q", "app"]).trim();
  const proxyContainer = composeRun(["ps", "-q", "proxy"]).trim();
  assert(
    appContainer && proxyContainer,
    "Expected running app and proxy containers",
  );

  const proxyIp = docker([
    "inspect",
    "-f",
    "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}",
    proxyContainer,
  ]).trim();
  assert.equal(
    proxyIp,
    "172.29.244.2",
    "Expected proxy container IP to match compose.release.yaml PILA_PROXY_IP",
  );

  const hasMigrationSecret = composeCapture([
    "exec",
    "-T",
    "app",
    "test",
    "-e",
    "/run/secrets/migration_url",
  ]);
  assert.notEqual(
    hasMigrationSecret.status,
    0,
    "Runtime app container must not receive /run/secrets/migration_url",
  );
  console.log(
    "OK compose.release.yaml app + proxy healthy with isolated secrets and static proxy IP",
  );

  const proxyPort = composeRun(["port", "proxy", "443"])
    .trim()
    .match(/^127\.0\.0\.1:(\d+)$/)?.[1];
  assert(proxyPort, "Expected ephemeral loopback HTTPS port");

  let caPem = "";
  for (let i = 0; i < 30; i++) {
    const probe = composeCapture([
      "exec",
      "-T",
      "proxy",
      "cat",
      "/data/caddy/pki/authorities/local/root.crt",
    ]);
    if (probe.status === 0 && probe.stdout.includes("BEGIN CERTIFICATE")) {
      caPem = probe.stdout;
      break;
    }
    await delay(500);
  }
  assert(caPem, "Caddy local root CA was not generated in time");
  const caPath = join(tempDir, "caddy-root.crt");
  writeFileSync(caPath, caPem, "utf8");

  const stagingOrigin = `https://localhost:${proxyPort}`;
  let httpsReady = false;
  for (let i = 0; i < 30; i++) {
    const probe = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const r = await fetch(${JSON.stringify(stagingOrigin + "/health")}); process.exit(r.ok ? 0 : 1);`,
      ],
      { env: { ...process.env, NODE_EXTRA_CA_CERTS: caPath } },
    );
    if (probe.status === 0) {
      httpsReady = true;
      break;
    }
    await delay(500);
  }
  assert(httpsReady, "Caddy HTTPS proxy did not become ready in time");

  // 10. Run deploy/verify-staging.mjs over verified HTTPS (always including --check-db-grants).
  execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL("./verify-staging.mjs", import.meta.url)),
      stagingOrigin,
      "--check-rate-limit",
      "--check-db-grants",
    ],
    {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        NODE_EXTRA_CA_CERTS: caPath,
        RUNTIME_DATABASE_URL: `postgresql://pila_runtime:${runtimePassword}@127.0.0.1:${pgPort}/${dbName}`,
      },
    },
  );

  // 11. Restart app to reset the in-memory auth rate-limit window, then verify production demo denial through Caddy.
  composeRun(["restart", "app"]);
  let appHealthy = false;
  for (let i = 0; i < 30; i++) {
    const probe = composeCapture([
      "exec",
      "-T",
      "app",
      "node",
      "-e",
      "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))",
    ]);
    if (probe.status === 0) {
      appHealthy = true;
      break;
    }
    await delay(500);
  }
  assert(appHealthy, "Restarted app container did not become healthy in time");

  const demoStatus = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `const r = await fetch(${JSON.stringify(stagingOrigin + "/api/live/login")}, { method: "POST", headers: { "Content-Type": "application/json", "X-Pila": "1" }, body: JSON.stringify({ email: "admin@pila.example", password: "demo-password-local" }) }); process.stdout.write(String(r.status));`,
    ],
    {
      encoding: "utf8",
      env: { ...process.env, NODE_EXTRA_CA_CERTS: caPath },
    },
  );
  assert.equal(
    demoStatus,
    "403",
    "Expected production app to reject demo login",
  );
  console.log("OK built release app rejects demo accounts in production mode");
  console.log("All release artifact checks passed");
} finally {
  if (composeStarted) {
    composeCapture([
      "--profile",
      "migration",
      "down",
      "-v",
      "--remove-orphans",
      "--rmi",
      "local",
    ]);
  }
  rmSync(tempDir, { recursive: true, force: true });
}
