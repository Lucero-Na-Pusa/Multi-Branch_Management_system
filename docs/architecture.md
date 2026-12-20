# Pila architecture

## Application boundaries

```mermaid
flowchart LR
  Browser["Browser · /directory"] -->|GET /directory and /dist assets| Express
  Browser -->|GET /api/directory| Express
  Express -->|listBranches| Prisma
  Prisma -->|pg adapter| PostgreSQL
  Express -->|validated JSON| Browser
  Live["React · /app"] -->|/api/live| Express
  Express -->|startOperations| Worker["In-process timer"]
  Worker -->|Expire visits and claim notices| Prisma
  Worker -->|Configured notice delivery| Mail["Email provider"]
  Express -->|Verification and reset links| Mail
  Preview["File previews"] -->|sample tickets| Storage["Browser storage"]
```

Express serves the React bundle and API from one origin. The browser requests the entire directory, checks its shape and searches locally. The optional `q` on the page URL survives reloads and can appear in history and HTTP logs. Search terms are never passed to the directory API. Refresh fetches a fresh snapshot. A ten-second browser timeout or a bad response offers retry. No fixtures replace failed reads.

The [query](../backend/src/directory.ts) selects public fields and discards inactive or cross-organization offerings. The [validator](../backend/src/directoryContract.ts) runs on both sides. The [OpenAPI contract](openapi.yaml) disallows extra response fields. A database connectivity check can succeed before migration. Use the directory endpoint to check that records are readable.

The [live app](live-review.md) uses the same Express process with authenticated write access. The public directory remains read-only. The file previews use browser storage independently. Keep database credentials out of frontend assets.

## Entity relationships

The [Prisma schema](../backend/prisma/schema.prisma) defines these relationships. Each fork represents many records and a circle marks an optional relationship.

```mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o{ AccountToken : verifies_or_resets
  User ||--o{ Notice : receives
  User ||--o{ OrganizationMembership : holds
  Organization ||--o{ OrganizationMembership : grants
  Organization ||--o{ Branch : operates
  Organization ||--o{ Service : defines
  User ||--o{ BranchStaffAssignment : receives
  Branch ||--o{ BranchStaffAssignment : assigns
  Branch ||--o{ BranchOperatingHour : opens
  Branch ||--o{ BranchService : offers
  Service ||--o{ BranchService : priced_at
  User ||--o{ Booking : makes
  BranchService ||--o{ Booking : reserved_for
  Booking o|--o| QueueEntry : links
  User o|--o{ QueueEntry : joins
  Branch ||--o{ QueueEntry : numbers
  BranchService ||--o{ QueueEntry : serves
```

- Membership is unique per organization and user. ADMIN and STAFF are organization roles. A customer needs no membership. Branch assignments are separate and unique per branch and user.
- Each branch can have multiple opening periods per weekday with distinct start times. A service name is unique within its organization. A branch and service pair has one price, duration and active flag.
- A booking requires a customer and branch service. A queue entry requires a branch and branch service. Its optional booking ID is unique. Walk-ins can omit a customer ID. Queue numbers are unique within a branch.

## Identity and access

[Authentication](../backend/src/live.ts) stores a salted scrypt password hash. Registration issues a 24-hour verification link. A password reset link lasts 30 minutes. Each `AccountToken` stores a hash, purpose and expiry. The reset request gives the same acknowledgement even if the account is unknown or mail delivery fails. Resetting or changing a password revokes existing sessions and reset links.

After verification, sign-in creates an eight-hour `Session`. The browser holds the opaque `pila` cookie and the server stores its digest. The cookie is HttpOnly, SameSite Strict and scoped to `/api/live`. Production requires an HTTPS origin and sets Secure. Live writes require JSON and the `X-Pila: 1` header.

| Actor | Server checks |
| --- | --- |
| Customer | The session identifies the owner of [profile settings](../backend/src/profile.ts), bookings and notices. Waiting customers see a count of people ahead. |
| Staff | Queue reads and writes require both STAFF membership in the organization and assignment to the requested branch. |
| Administrator | [Management](../backend/src/management.ts) checks ADMIN membership for the organization. Writes lock that organization and recheck access. Changing a staff member to ADMIN or removing membership clears their branch assignments there. |

The [bootstrap command](../backend/src/bootstrap.ts) creates the first organization and administrator membership for a verified account only when no administrator exists. Administrators can create further organizations, manage other verified members and view all-time booking and queue counts by status and branch, plus bookings by service.

## From a slot to a ticket

[Appointments](../backend/src/appointments.ts) interprets operating hours and dates in Asia/Manila. The API returns UTC timestamps. These are the [current rules for review](live-review.md).

1. The server divides each opening period into service-length slots for the next 90 days. It excludes closed dates, inactive or cross-organization offerings, past starts and overlaps with a PENDING or CONFIRMED booking for the branch or customer.
2. Booking locks the customer and branch rows in a transaction, then recomputes availability. One request can claim a time. A conflicting request gets HTTP 409. A successful reservation starts as CONFIRMED without a ticket.
3. On the appointment date, check-in increments the branch counter and creates a WAITING entry. A staff walk-in uses the same counter without a booking or customer account. A branch can have one SERVING entry at a time.
4. Staff actions update the ticket and any linked booking together. The live screens refresh visible visit and queue data about every three seconds and refresh on return to the tab.

| Event | Ticket after the action | Linked booking |
| --- | --- | --- |
| Customer cancels before the cutoff | None or CANCELLED if waiting | CANCELLED |
| Staff cancels a waiting ticket | CANCELLED | CANCELLED |
| Staff starts service | SERVING | CONFIRMED |
| Staff completes service | COMPLETED | COMPLETED |
| Staff skips a waiting ticket | SKIPPED | MISSED |
| Staff recalls a skipped ticket created today | WAITING with its original number | CONFIRMED |
| Check-in deadline passes without a ticket | None | MISSED after the expiry check |

A branch can close today or a future date only after resolving active bookings on that date. Closure blocks new reservations and leaves walk-ins available. Changing or removing a weekly operating period must preserve the full duration of every active booking it covers from today onward. Changes to deadlines apply to existing bookings. Customers must cancel strictly before the start minus `cancelMinutes` (default 0). They may check in through the start plus `graceMinutes` (default 30), capped at the end of the Manila day.

## Missed visits and notifications

[Server startup](../backend/src/server.ts) calls [startOperations](../backend/src/operations.ts). Every three seconds the process starts each idle task independently. The expiry task locks each affected branch and rechecks that a confirmed visit still has no ticket before marking it MISSED. This avoids overwriting a concurrent check-in.

Booking, queue and announcement transactions create `Notice` rows for verified users who enabled the relevant preference. Queue reminders cover check-in, recall and the start of service. Announcements target customers with a confirmed booking at that branch. The inbox shows the latest 50 notices. Reading a notice sets `readAt` independently of email delivery.

The delivery task claims up to 20 due notices per pass, checks preferences again and skips queue reminders at least five minutes old. It uses the notice ID as an idempotency key and retries failed sends up to five total attempts. Without sender configuration, notices stay queued and the inbox still works. Verification and password recovery send links directly during the request. Every ten minutes, `startOperations` also prunes expired `Session` and `AccountToken` rows without removing business records.

## Building from source

After installing dependencies, run `npm --prefix backend run generate` from the repository root before compiling or testing the backend. Repeat after schema changes. Prisma writes the ignored client to `backend/generated/prisma`. The compiler includes it in `backend/build`. Generation does not apply database migrations. See the [local setup and test guide](../frontend/docs/Integration.md).
