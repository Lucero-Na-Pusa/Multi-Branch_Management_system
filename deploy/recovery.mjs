import { compose } from "./local.mjs";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  existsSync,
  mkdirSync,
  openSync,
  closeSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const db = (...args) => ["exec", "-T", "db", ...args];
const sql = (name, input, runCompose = compose) =>
  runCompose(
    db("psql", "-XAtq", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", name),
    { input },
  );
function fingerprint(name, runCompose = compose) {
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
    runCompose,
  );
  assert.match(
    rows,
    /^_prisma_migrations\|[1-9]/m,
    "Expected a migrated Pila database",
  );
  return rows;
}
function transfer(file, writing, command, runCompose = compose, onCreate) {
  const fd = openSync(file, writing ? "wx" : "r", 0o600);
  if (writing) onCreate?.();
  try {
    runCompose(db(...command), {
      stdio: writing ? ["ignore", fd, "inherit"] : [fd, "ignore", "inherit"],
    });
  } finally {
    closeSync(fd);
  }
}
export function backup({
  runCompose = compose,
  folder = fileURLToPath(new URL("./backups/", import.meta.url)),
  now = () => Date.now(),
} = {}) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, "pila-" + now() + ".dump");
  const before = fingerprint("pila", runCompose);
  let created = false;
  try {
    transfer(
      file,
      true,
      ["pg_dump", "-U", "postgres", "-Fc", "-d", "pila"],
      runCompose,
      () => {
        created = true;
      },
    );
    transfer(file, false, ["pg_restore", "--list"], runCompose);
    assert.equal(
      fingerprint("pila", runCompose),
      before,
      "Database changed. Pause writes and repeat the backup.",
    );
    writeFileSync(file + ".manifest", before, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (created) rmSync(file, { force: true });
    throw error;
  }
  return file;
}
export function restore(path, { runCompose = compose } = {}) {
  const target = "pila_restore_" + randomUUID().replaceAll("-", "");
  const expected = readFileSync(path + ".manifest", "utf8");
  transfer(path, false, ["pg_restore", "--list"], runCompose);
  runCompose(db("createdb", "-U", "postgres", "-T", "template0", target));
  console.log("New recovery database", target);
  transfer(
    path,
    false,
    [
      "pg_restore",
      "-U",
      "postgres",
      "--single-transaction",
      "--no-owner",
      "--no-privileges",
      "-d",
      target,
    ],
    runCompose,
  );
  assert.equal(fingerprint(target, runCompose), expected);
  console.log(
    "Verified row counts and content hashes for",
    expected.trim().split("\n").length,
    "tables",
  );
  return target;
}
const isMain =
  Boolean(process.argv[1]) &&
  existsSync(process.argv[1]) &&
  realpathSync.native(process.argv[1]) ===
    realpathSync.native(fileURLToPath(import.meta.url));
if (isMain) {
  const [action, path] = process.argv.slice(2);
  if (action === "backup" && !path) {
    console.log(backup());
  } else if (action === "restore" && path) {
    restore(path);
  } else {
    throw Error("Use backup or restore <trusted local dump path>");
  }
}
