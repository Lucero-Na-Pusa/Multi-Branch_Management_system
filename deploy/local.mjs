import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function compose(args, options = {}) {
  return execFileSync(
    "docker",
    ["compose", "--env-file", "deploy/.env", ...args],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      encoding: "utf8",
      stdio: ["pipe", "pipe", "inherit"],
      ...options,
    },
  );
}

export function messages() {
  return JSON.parse(
    compose([
      "exec",
      "-T",
      "inbox",
      "node",
      "-e",
      "fetch('http://127.0.0.1:8080/messages').then(r=>r.text()).then(console.log)",
    ]),
  );
}
