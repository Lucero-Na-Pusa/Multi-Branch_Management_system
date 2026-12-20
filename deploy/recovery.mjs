import { compose } from "./local.mjs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  mkdirSync,
  openSync,
  closeSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const db = (...args) => ["exec", "-T", "db", ...args];
const sql = (name, input) =>
  compose(
    db("psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", name),
    { input },
  );
function fingerprint(name) {
  // Compare every public table including migration history, independent of row order.
  const rows = sql(
    name,
    String.raw`
    SELECT format(
      'SELECT %L, count(*), md5(coalesce(string_agg(h, '''' ORDER BY h), '''')) FROM (SELECT md5(to_jsonb(t)::text) h FROM public.%I t) s',
      tablename, tablename)
    FROM pg_tables WHERE schemaname='public' ORDER BY tablename
    \gexec
  `,
  );
  assert.match(
    rows,
    /^_prisma_migrations\|[1-9]/m,
    "Expected a migrated Pila database",
  );
  return rows;
}
function transfer(file, writing, command) {
  const fd = openSync(file, writing ? "wx" : "r", 0o600);
  try {
    compose(db(...command), {
      stdio: writing ? ["ignore", fd, "inherit"] : [fd, "ignore", "inherit"],
    });
  } finally {
    closeSync(fd);
  }
}
const [action, path] = process.argv.slice(2);
if (action === "backup" && !path) {
  const folder = fileURLToPath(new URL("./backups/", import.meta.url));
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, "pila-" + Date.now() + ".dump");
  const before = fingerprint("pila");
  try {
    transfer(file, true, ["pg_dump", "-U", "postgres", "-Fc", "-d", "pila"]);
    transfer(file, false, ["pg_restore", "--list"]);
    assert.equal(
      fingerprint("pila"),
      before,
      "Database changed. Pause writes and repeat the backup.",
    );
    writeFileSync(file + ".manifest", before, { flag: "wx", mode: 0o600 });
  } catch (error) {
    rmSync(file, { force: true });
    throw error;
  }
  console.log(file);
} else if (action === "restore" && path) {
  const target = "pila_restore_" + randomUUID().replaceAll("-", "");
  const expected = readFileSync(path + ".manifest", "utf8");
  transfer(path, false, ["pg_restore", "--list"]);
  compose(db("createdb", "-U", "postgres", "-T", "template0", target));
  console.log("New recovery database", target);
  transfer(path, false, [
    "pg_restore",
    "-U",
    "postgres",
    "--single-transaction",
    "--no-owner",
    "--no-privileges",
    "-d",
    target,
  ]);
  assert.equal(fingerprint(target), expected);
  console.log(
    "Verified row counts and content hashes for",
    expected.trim().split("\n").length,
    "tables",
  );
} else {
  throw Error("Use backup or restore <trusted local dump path>");
}
