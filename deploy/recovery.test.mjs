import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { backup, restore } from "./recovery.mjs";

const validManifest = "_prisma_migrations|5|abc123\nUser|1|def456\n";

function withTempDir(fn) {
  const folder = mkdtempSync(join(tmpdir(), "pila-recovery-test-"));
  try {
    fn(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test("backup removes partial dump when pg_dump fails", () => {
  withTempDir((folder) => {
    const runCompose = (args, options) => {
      if (args.includes("psql")) return validManifest;
      if (args.includes("pg_dump")) {
        writeSync(options.stdio[1], "partial-dump-bytes");
        throw new Error("pg_dump exited 1");
      }
      throw new Error("Unexpected command: " + args.join(" "));
    };

    assert.throws(
      () => backup({ runCompose, folder, now: () => 1001 }),
      /pg_dump exited 1/,
    );
    assert.deepEqual(readdirSync(folder), []);
  });
});

test("backup removes dump when pg_restore --list rejects archive", () => {
  withTempDir((folder) => {
    const runCompose = (args, options) => {
      if (args.includes("psql")) return validManifest;
      if (args.includes("pg_dump")) {
        writeSync(options.stdio[1], "corrupt-archive");
        return "";
      }
      if (args.includes("pg_restore")) {
        throw new Error("pg_restore: invalid archive");
      }
      throw new Error("Unexpected command: " + args.join(" "));
    };

    assert.throws(
      () => backup({ runCompose, folder, now: () => 1002 }),
      /invalid archive/,
    );
    assert.deepEqual(readdirSync(folder), []);
  });
});

test("backup removes dump when database fingerprint changes mid-backup", () => {
  withTempDir((folder) => {
    let fingerprints = 0;
    const runCompose = (args, options) => {
      if (args.includes("psql")) {
        fingerprints++;
        return fingerprints === 1
          ? validManifest
          : "_prisma_migrations|5|abc123\nUser|2|changed\n";
      }
      if (args.includes("pg_dump")) {
        writeSync(options.stdio[1], "dump-bytes");
        return "";
      }
      if (args.includes("pg_restore")) return "";
      throw new Error("Unexpected command: " + args.join(" "));
    };

    assert.throws(
      () => backup({ runCompose, folder, now: () => 1003 }),
      /Database changed\. Pause writes and repeat the backup\./,
    );
    assert.deepEqual(readdirSync(folder), []);
  });
});

test("backup removes newly created dump if manifest write fails without deleting existing manifest", () => {
  withTempDir((folder) => {
    const manifestPath = join(folder, "pila-1004.dump.manifest");
    writeFileSync(manifestPath, "existing-manifest", "utf8");

    const runCompose = (args, options) => {
      if (args.includes("psql")) return validManifest;
      if (args.includes("pg_dump")) {
        writeSync(options.stdio[1], "dump-bytes");
        return "";
      }
      if (args.includes("pg_restore")) return "";
      throw new Error("Unexpected command: " + args.join(" "));
    };

    assert.throws(
      () => backup({ runCompose, folder, now: () => 1004 }),
      (error) => error?.code === "EEXIST",
    );
    assert.deepEqual(readdirSync(folder), ["pila-1004.dump.manifest"]);
    assert.equal(readFileSync(manifestPath, "utf8"), "existing-manifest");
  });
});

test("backup preserves pre-existing dump file on EEXIST collision", () => {
  withTempDir((folder) => {
    const existing = join(folder, "pila-1005.dump");
    writeFileSync(existing, "precious-prior-backup", "utf8");

    const runCompose = (args) => {
      if (args.includes("psql")) return validManifest;
      throw new Error("Should not invoke pg_dump when target file exists");
    };

    assert.throws(
      () => backup({ runCompose, folder, now: () => 1005 }),
      (error) => error?.code === "EEXIST",
    );
    assert.deepEqual(readdirSync(folder), ["pila-1005.dump"]);
    assert.equal(readFileSync(existing, "utf8"), "precious-prior-backup");
  });
});

test("backup rejects unmigrated database before creating files", () => {
  withTempDir((folder) => {
    const runCompose = () => "User|0|\n";
    assert.throws(
      () => backup({ runCompose, folder, now: () => 1006 }),
      /Expected a migrated Pila database/,
    );
    assert.deepEqual(readdirSync(folder), []);
  });
});

test("backup writes verified dump and manifest on success", () => {
  withTempDir((folder) => {
    const runCompose = (args, options) => {
      if (args.includes("psql")) return validManifest;
      if (args.includes("pg_dump")) {
        writeSync(options.stdio[1], "verified-dump-payload");
        return "";
      }
      if (args.includes("pg_restore")) return "";
      throw new Error("Unexpected command: " + args.join(" "));
    };

    const file = backup({ runCompose, folder, now: () => 1007 });
    assert.equal(file, join(folder, "pila-1007.dump"));
    assert.equal(readFileSync(file, "utf8"), "verified-dump-payload");
    assert.equal(readFileSync(file + ".manifest", "utf8"), validManifest);
  });
});

test("backup removes 0-byte dump when pg_dump fails before writing", () => {
  withTempDir((folder) => {
    const runCompose = (args) => {
      if (args.includes("psql")) return validManifest;
      if (args.includes("pg_dump")) {
        throw new Error("pg_dump connection refused");
      }
      throw new Error("Unexpected command: " + args.join(" "));
    };

    assert.throws(
      () => backup({ runCompose, folder, now: () => 1008 }),
      /connection refused/,
    );
    assert.deepEqual(readdirSync(folder), []);
  });
});

test("backup removes dump when post-dump fingerprint query throws", () => {
  withTempDir((folder) => {
    let psqlCalls = 0;
    const runCompose = (args, options) => {
      if (args.includes("psql")) {
        psqlCalls++;
        if (psqlCalls === 1) return validManifest;
        throw new Error("psql disconnected");
      }
      if (args.includes("pg_dump")) {
        writeSync(options.stdio[1], "dump-bytes");
        return "";
      }
      if (args.includes("pg_restore")) return "";
      throw new Error("Unexpected command: " + args.join(" "));
    };

    assert.throws(
      () => backup({ runCompose, folder, now: () => 1009 }),
      /psql disconnected/,
    );
    assert.deepEqual(readdirSync(folder), []);
  });
});

test("restore verifies archive, creates database, restores and checks fingerprint", () => {
  withTempDir((folder) => {
    const dumpPath = join(folder, "pila-2001.dump");
    writeFileSync(dumpPath, "dump-payload", "utf8");
    writeFileSync(dumpPath + ".manifest", validManifest, "utf8");

    const calls = [];
    const runCompose = (args) => {
      calls.push(args);
      if (args.includes("psql")) return validManifest;
      return "";
    };

    const target = restore(dumpPath, { runCompose });
    assert.match(target, /^pila_restore_[a-f0-9]{32}$/);
    assert.equal(calls.length, 4);
    assert(calls[0].includes("--list"));
    assert.deepEqual(calls[1].slice(-6), [
      "createdb",
      "-U",
      "postgres",
      "-T",
      "template0",
      target,
    ]);
    assert(calls[2].includes("--single-transaction"));
    assert(calls[2].includes("--no-owner"));
    assert(calls[2].includes("--no-privileges"));
    assert(calls[2].includes(target));
    assert(calls[3].includes("psql"));
    assert(calls[3].includes(target));
  });
});

test("restore fails before createdb when pg_restore --list rejects archive", () => {
  withTempDir((folder) => {
    const dumpPath = join(folder, "pila-2002.dump");
    writeFileSync(dumpPath, "corrupt-dump", "utf8");
    writeFileSync(dumpPath + ".manifest", validManifest, "utf8");

    const calls = [];
    const runCompose = (args) => {
      calls.push(args);
      if (args.includes("--list")) {
        throw new Error("pg_restore: invalid archive");
      }
      throw new Error("Should not run after --list failure: " + args.join(" "));
    };

    assert.throws(() => restore(dumpPath, { runCompose }), /invalid archive/);
    assert.equal(calls.length, 1);
  });
});

test("restore fails when manifest file is missing without invoking docker", () => {
  withTempDir((folder) => {
    const dumpPath = join(folder, "pila-2003.dump");
    writeFileSync(dumpPath, "dump-without-manifest", "utf8");

    const runCompose = () => {
      throw new Error("Should not invoke compose without manifest");
    };

    assert.throws(
      () => restore(dumpPath, { runCompose }),
      (error) => error?.code === "ENOENT",
    );
  });
});

test("restore fails when restored database fingerprint mismatches manifest", () => {
  withTempDir((folder) => {
    const dumpPath = join(folder, "pila-2004.dump");
    writeFileSync(dumpPath, "dump-payload", "utf8");
    writeFileSync(dumpPath + ".manifest", validManifest, "utf8");

    const runCompose = (args) => {
      if (args.includes("psql")) {
        return "_prisma_migrations|5|abc123\nUser|99|tampered\n";
      }
      return "";
    };

    assert.throws(() => restore(dumpPath, { runCompose }), {
      name: "AssertionError",
    });
  });
});

test("recovery CLI rejects invalid usage", () => {
  const script = fileURLToPath(new URL("./recovery.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "invalid"], {
    encoding: "utf8",
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Use backup or restore/);
});
