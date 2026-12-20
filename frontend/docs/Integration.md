# Step 10 · Pila and Lucero’s API

The Express server serves the directory at `/directory` and the live, authenticated app at `/app`. Both use the same PostgreSQL database.

## Run the directory

Use Node 24, npm 11 and an empty **local development** PostgreSQL database named `pila_demo`. Set `DATABASE_URL` in `backend/.env` using the local database credentials. Keep that file out of Git and the browser bundle. From the repository root run the following commands.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
cd backend
npm ci
npm run generate
npm run migrate
npm run seed
npm run build
npm start
```

Open [Explore](http://127.0.0.1:3000/directory) and [database health](http://127.0.0.1:3000/health). Express defaults to loopback on port 3000. The server reads `HOST` and `PORT` when set. Run `npm run generate` in `backend` after installing dependencies and after schema changes. The compiler includes the generated Prisma client in `build/`.

Skip the seed to see “No branches listed yet”. You can run `npm run seed` in `backend` later and select **Refresh**. Search for **Makati portrait** and open **East Wing**. Expect one 45-minute service and two Monday opening periods. The inactive service should be absent.

### First administrator

On a new installation, apply all migrations and build the backend. Skip the demo seed. Configure APP_BASE_URL, RESEND_API_KEY and RESEND_FROM on the server, then register and verify the designated account. A trusted database operator runs the following from the backend directory against the intended database, replacing both examples.

```sh
npm run bootstrap -- owner@example.org "Example Studio"
```

The command creates the first organization and admin membership in one transaction. It refuses unverified accounts or a database that already has an administrator. Reload the app and open Administration. No public endpoint grants the first administrator role.

### Demo accounts

Use a URL such as `postgresql://USER:PASSWORD@127.0.0.1:5432/pila_demo`. The seed requires loopback, no URL options and a non-production environment. It inserts missing fixture IDs in one transaction. Repeating it preserves existing records. Reserve this database for synthetic data.

| Account | Example data |
| --- | --- |
| admin@pila.example | Northstar Studio administrator |
| staff@pila.example | Northstar Studio staff assigned to East Wing |
| customer@pila.example | Completed portrait booking and linked queue entry |

The demo password is `PilaDemo24`. Each row uses a random salt and Node scrypt defaults with a 64-byte key. These records support development only. Sign in through [the live application](http://127.0.0.1:3000/app). See the [review guide](../../docs/live-review.md) for the proposed workflow.

## What the page reads

See the [OpenAPI specification](../../docs/openapi.yaml) and [architecture and ERD](../../docs/architecture.md). The page preserves searches in its URL, for example [/directory?q=Makati](http://127.0.0.1:3000/directory?q=Makati). The API accepts GET and HEAD without query parameters or a request body. Unexpected input returns 400, unsupported methods return 405 with an Allow header, and unknown API routes return 404. Errors use a single `error` string. HEAD has no response body.

[GET /api/directory](http://127.0.0.1:3000/api/directory) returns a `branches` array sorted by organization and branch. Each record includes the branch ID, name, address, organization ID and name, operating periods, and active services with their branch service IDs, names and durations. An empty directory returns HTTP 200 with an empty array. A failed database read returns HTTP 503 and a retry action. The page never substitutes sample records.

See the [Prisma query](../../backend/src/directory.ts), [browser response checks](../src/customer/directoryApi.ts) and [Explore screen](../src/customer/LiveDirectory.tsx). The directory excludes customer records, contacts, staff assignments and queue data. Confirm public directory visibility with Lucero before deployment.

## What still needs agreement

The [schema](../../backend/prisma/schema.prisma) separates bookings from queue entries. The file-based demo still uses its own local tickets and statuses. The live branch implements provisional rules for review. Confirm these decisions before sharing a database.

| Area | Decision for the API | Verification |
| --- | --- | --- |
| Sign-in and roles | Identify the customer from the session. Enforce organization membership and branch assignments on the server. | A staff account cannot read or update another branch’s queue. |
| Availability and booking | Agree on branch time zone, slot duration, capacity and conflict responses. Reserve by `branchServiceId` and `scheduledAt`. | Two users competing for the last slot cannot both succeed. The other user sees refreshed choices. |
| Customer history | Distinguish `PENDING` from `CONFIRMED`. Decide when a queue entry is created and when cancellation releases capacity. | After reload, the customer sees only their own appointments and the current status. |
| Staff queue | Agree on transitions for `WAITING`, `SERVING`, `SKIPPED`, `COMPLETED` and `CANCELLED`. Update linked bookings and queue entries together. | A staff action updates the customer view across independent sessions. Stale actions cannot overwrite a completed or cancelled visit. |

## Repeat the checks

Run `npm test` in `backend` for validation and seed guards. Run `npm test` and `npm run format:check` in `frontend` for the file previews. For the database test, install Playwright Chromium or set `CHROME_PATH` as described in the [frontend guide](../README.md#development). Set `PILA_TEST_DATABASE_URL` in the shell to a loopback PostgreSQL URL without query parameters, using a local role allowed to create databases. Run `npm run test:directory` in `frontend`.

The [test](../tests/directory.mjs) builds both applications, creates a separate randomly named database, checks failure before migration, deploys all migrations, seeds twice, validates live JSON against OpenAPI, and exercises empty data, search, details, malformed responses, refresh and reload in Chromium. The test launches a loopback inbox that receives the Resend SDK requests using dummy credentials. It exercises registration and reset links without sending external mail. It drops the temporary database on exit.

### Additional local checks

Run the same database suite with `PILA_BROWSER=firefox` or `PILA_BROWSER=webkit` after installing those engines with `npx playwright install firefox webkit` in the frontend directory. Run one engine at a time. The default is Chromium.

Set `PILA_TEST_HTTPS=1` with OpenSSL on PATH to run a production-mode registration, verification, sign-in and logout through a loopback TLS proxy. The test generates a temporary certificate in memory and accepts it only in an isolated browser context. It does not verify a public certificate or external email delivery.

The suite intentionally simulates a mail outage. Expect a single password reset delivery error in the server output followed by the recovery assertions. It also reapplies migrations after writing data and checks concurrent reset requests and 20 simultaneous walk-ins.

### Release rehearsal

To test an extracted delivery artifact, install its backend dependencies with `npm ci --omit=dev` in its backend folder. Keep the matching frontend directory alongside it. Point `PILA_RELEASE_BACKEND` to the absolute path of that backend folder and enable `PILA_TEST_HTTPS=1` before running the directory suite from the source checkout. Only use a trusted local build. The production-mode tests then run the packaged server and assets against the disposable database and local inbox.

A public deployment needs a hosting project, HTTPS origin, private PostgreSQL database, migration job and a verified mail sender. Set APP_BASE_URL, DATABASE_URL, RESEND_FROM and RESEND_API_KEY in the hosting environment. Run migrations with the full build dependencies available before starting the service. Do not seed a shared environment. Check health, registration, delivery to an approved test inbox, verification and reset on staging before a production rollout. Keep the previous artifact and a tested database backup available.
