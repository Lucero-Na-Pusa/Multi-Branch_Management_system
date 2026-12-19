# Step 10 · Pila and Lucero’s API

The local integration branch starts from [Lucero’s dev commit 80fde1e](https://github.com/Lucero-Na-Pusa/Multi-Branch_Management_system/tree/80fde1ead07057fa0a676d430de54a82ada0bfe9). The upstream server has a root route and a health check. The directory route and page are local additions for review.

## Run the directory

Use Node 24, npm 11 and an empty **local development** PostgreSQL database. Set `DATABASE_URL` in `backend/.env` using the local database credentials. Keep that file out of Git and the browser bundle. From the repository root run the following commands.

```sh
npm --prefix frontend ci
npm --prefix frontend run build
cd backend
npm ci
npx prisma migrate deploy --config prisma7.config.ts
npm run build
npm start
```

Open [Explore](http://127.0.0.1:3000/directory) and [database health](http://127.0.0.1:3000/health). Express defaults to loopback on port 3000. The server reads `HOST` and `PORT` when set. The backend builds into `build/` to keep the checked-in generated files under `dist/` untouched.

An empty database shows “No branches listed yet”. To try the search, run [the sample SQL](../tests/directory.sql) once in the empty local database after migration and select **Refresh**. Search for **Makati portrait** and open **East Wing**. Expect one 45-minute service and two Monday opening periods. The inactive service should be absent.

## What the page reads

[GET /api/directory](http://127.0.0.1:3000/api/directory) returns a `branches` array sorted by organization and branch. Each record includes the branch ID, name, address, organization ID and name, operating periods, and active services with their branch service IDs, names and durations. An empty directory returns HTTP 200 with an empty array. A failed database read returns HTTP 503 and a retry action. The page never substitutes sample records.

See the [Prisma query](../../backend/src/directory.ts), [browser response checks](../src/customer/directoryApi.ts) and [Explore screen](../src/customer/LiveDirectory.tsx). The directory excludes customer records, contacts, staff assignments and queue data. Confirm public directory visibility with Lucero before deployment.

## What still needs agreement

The [schema](../../backend/prisma/schema.prisma) separates bookings from queue entries. The file-based demo still uses its own local tickets and statuses. Keep it separate until the following decisions are implemented and tested.

| Area | Decision for the API | Verification |
| --- | --- | --- |
| Sign-in and roles | Identify the customer from the session. Enforce organization membership and branch assignments on the server. | A staff account cannot read or update another branch’s queue. |
| Availability and booking | Agree on branch time zone, slot duration, capacity and conflict responses. Reserve by `branchServiceId` and `scheduledAt`. | Two users competing for the last slot cannot both succeed. The other user sees refreshed choices. |
| Customer history | Distinguish `PENDING` from `CONFIRMED`. Decide when a queue entry is created and when cancellation releases capacity. | After reload, the customer sees only their own appointments and the current status. |
| Staff queue | Agree on transitions for `WAITING`, `SERVING`, `SKIPPED`, `COMPLETED` and `CANCELLED`. Update linked bookings and queue entries together. | A staff action updates the customer view across independent sessions. Stale actions cannot overwrite a completed or cancelled visit. |

## Repeat the checks

Run `npm test` and `npm run format:check` in `frontend` for the file previews. For the database test, install Playwright Chromium or set `CHROME_PATH` as described in the [frontend guide](../README.md#development). Set `PILA_TEST_DATABASE_URL` in the shell to a loopback PostgreSQL URL without query parameters, using a local role allowed to create databases. Run `npm run test:directory` in `frontend`.

The [test](../tests/directory.mjs) builds both applications, creates a separate randomly named database, checks failure before migration, applies the initial migration, and exercises empty data, search, details, malformed responses, refresh and reload in Chromium. It drops the temporary database on exit.
