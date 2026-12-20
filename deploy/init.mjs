import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const template = readFileSync(
  new URL("./.env.example", import.meta.url),
  "utf8",
);
writeFileSync(
  new URL("./.env", import.meta.url),
  template.replace(
    "PILA_DB_PASSWORD=",
    "PILA_DB_PASSWORD=" + randomBytes(32).toString("hex"),
  ),
  { flag: "wx", mode: 0o600 },
);
console.log("Created deploy/.env for this local database");
