# Local deployment rehearsal

This stack runs the compiled Pila application in production mode at [https://localhost:8443/app](https://localhost:8443/app). Use synthetic data only. The proxy publishes one IPv4 loopback port. PostgreSQL, the app and the test inbox share an internal Docker network. Only the proxy joins the second network. Mail stays in the inbox container and disappears when it restarts.

## Start from a clean checkout

Use Docker Desktop with Linux containers and Compose v2 or newer, Node 24 and a Chromium browser. Run these commands from the repository root. The first build downloads public images and dependencies.

~~~powershell
node deploy/init.mjs
docker compose --env-file deploy/.env config --quiet
docker compose --env-file deploy/.env up -d --build --wait
docker compose --env-file deploy/.env ps -a
docker compose --env-file deploy/.env logs migrate
~~~

Run the first command only once. It creates an ignored file with a random database password and refuses to overwrite an existing one. Keep that file with the local volume. Changing the password in the file alone will not change PostgreSQL credentials. To use another free port, edit PILA_HTTPS_PORT before starting and use the matching localhost URL.

The database starts first. Prisma deploys the checked-in migrations without seeding. A successful migration container exits with code 0. The app waits for that exit and a healthy inbox. The proxy waits for a successful directory read. Check for healthy db, inbox and app containers and a running proxy. To confirm migration replay, run the following command and look for “No pending migrations to apply.”

~~~powershell
docker compose --env-file deploy/.env run --rm --no-deps migrate
~~~

Caddy issues a local certificate. A normal browser may warn about its private issuer. The test checks the certificate chain and localhost name against the proxy’s own root before opening isolated browser contexts with private certificates allowed. It makes no machine-wide trust changes. Keep this setup local. Authentication requests share a single ten-per-minute limit behind this proxy.

## Verify the release and initialize the first administrator

Use a fresh rehearsal database for the first run. Install the frontend test dependencies if missing. The example uses Chrome on Windows. With Playwright Chromium installed, omit the CHROME_PATH line.

~~~powershell
npm.cmd --prefix frontend ci
$env:CHROME_PATH = "C:/Program Files/Google/Chrome/Application/chrome.exe"
node deploy/verify.mjs
~~~

The check registers operator@example.test, verifies its link through the local receiver and invokes the bootstrap command inside the app container. It checks that unverified users and a second bootstrap are rejected. The local operator password lives in the ignored file `deploy/.env.operator` after initialization. Keep this file private. Use the operator account to inspect Administration.

The check creates Local Annex, a consultation service, opening hours and two test users. It signs in through Chrome, checks role restrictions, books a slot, rejects a duplicate booking, cancels through the UI, serves a walk-in and checks analytics. Repeating it adds visit history. Allow at least a minute between runs to avoid the authentication limit. For a wider set of failure and recovery cases, see the [source test guide](../frontend/docs/Integration.md#repeat-the-checks).

## Back up and rehearse recovery

Run this on the local database with writes paused. For a consistent snapshot, stop the app and proxy while leaving the database running. The following PowerShell commands keep the binary dump out of the shell pipeline.

~~~powershell
docker compose --env-file deploy/.env stop proxy app
try {
  $file = node deploy/recovery.mjs backup
  if ($LASTEXITCODE) { throw "Backup failed" }
  Write-Output $file
  node deploy/recovery.mjs restore $file
  if ($LASTEXITCODE) { throw "Recovery check failed" }
} finally {
  docker compose --env-file deploy/.env up -d --wait
}
~~~

The backup command saves a timestamped PostgreSQL custom archive and a matching .manifest in deploy/backups. It checks the archive listing and compares table fingerprints before and after the dump. If data changed, wait for writes to finish and repeat. Keep both files private and together. The archive contains account and session data in plaintext or recoverable form.

Restore accepts a trusted local dump path. It creates a new pila_restore_ database with a random suffix, restores in one transaction and compares every public table’s row count and content fingerprint, including migration history. The original database remains active. A mismatch exits with an error. The new database stays available for inspection. This is a recovery rehearsal. It does not switch traffic, restore PostgreSQL roles, or back up secrets and certificates.

## Stop and resume

~~~powershell
docker compose --env-file deploy/.env down
docker compose --env-file deploy/.env up -d --wait
~~~

Keep the named volumes. Removing them erases the local databases and certificate authority. Keep deploy/.env, deploy/.env.operator and deploy/backups out of source control.

## Before public deployment

Use a managed secret store, a dedicated database role with limited privileges, a separate migration identity, a public HTTPS origin, a verified mail sender and a backup retention policy with off-host storage. Review directory visibility and proxy trust with the team. The local database uses its initialization role for convenience, the proxy strips forwarded client addresses and the inbox accepts test messages without external delivery. These settings are for a single workstation.
