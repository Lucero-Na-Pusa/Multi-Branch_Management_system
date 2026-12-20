# Pila live application · local review for Lucero

See the [dashboard guide](dashboard-guide.md) for the live screens and remaining API dependencies. No shared migration or publication is required for review.

## Try the live workflow

Use the [setup and demo accounts](../frontend/docs/Integration.md#run-the-directory) with a fresh local database. Apply all migrations. For real email delivery, configure RESEND_API_KEY, RESEND_FROM and APP_BASE_URL on the server. Production startup requires an HTTPS APP_BASE_URL with no credentials, path, query or fragment. A trailing slash is optional. Terminate TLS at the application proxy. Open [the application](http://127.0.0.1:3000/app) in three separate browser profiles. Tabs in one profile share a session.

1. Sign in as the demo administrator. Under Administration add a branch, service and opening period later today. Assign the demo staff account. Reload to verify persistence.
2. Sign in as the demo customer or register. Choose the service and date. Select an available time, review the details and choose **Confirm booking**. Check in on the appointment date.
3. Sign in as the staff member. Open Staff queue, serve the ticket and complete it. Watch the customer's ticket update. Sign in again after assignment changes to refresh navigation.

If registration email delivery fails, repeat registration with the same email and password. This replaces the pending link without changing the account details. Password changes revoke existing sessions and reset links. The reset request always displays the same acknowledgement for known and unknown addresses, including during a delivery outage. Monitor the server log for failed delivery.

## Decisions for Lucero

| Area | Proposed behavior | Confirm before integration |
| --- | --- | --- |
| Identity | Registration creates customers. Salted scrypt credentials and eight-hour sessions with token digests in PostgreSQL and HttpOnly, SameSite Strict cookies. | Backend ownership, email verification, recovery and first administrator provisioning. |
| Roles | Existing administrators may create organizations and manage verified members. Deletion requires no branches or other members. Staff need membership and a branch assignment. Unassignment revokes branch access immediately. | First administrator provisioning and record retention. |
| Capacity | Manila time, today through 90 days ahead. One simultaneous reservation per branch and customer. Slots follow service duration within each opening period. | Parallel capacity, time zones, holidays, lead times and cancellation cutoff. |
| Queue | Same-day check-in allocates a permanent branch number. Staff select any waiting ticket, one serving at a time. Skipping marks the booking missed. Staff can recall a skipped ticket on the same Manila day. Cancellation is final. | Arrival windows, FIFO, missed visits and recall. |
| Admin | Rename the organization. Create, edit and remove branches, service offerings and hours. Assign existing accounts by email. Service names stay fixed after creation. | Archival, service lifecycle and whether changing hours should affect existing reservations. |

## API summary

Routes use the prefix `/api/live`. Send JSON and `X-Pila: 1` on POST and PATCH. The session identifies the user. Responses include 400 for invalid fields, 401 for missing sessions, 403 for invalid request headers, 404 for unavailable records, 409 for conflicts and 429 for login throttling.

| Method and path | Input or result |
| --- | --- |
| POST /register, /login | Login sets a session cookie. Registration takes a name, email and password and returns 202 pending verification. |
| POST /verify-email, /forgot-password, /reset-password | Verification accepts a token, recovery accepts an email, reset accepts a token and password. |
| GET /profile, PATCH /profile | Read account details or save name and phone. |
| PATCH /profile/preferences, /profile/password | Save notification choices or change the password and revoke sessions. |
| POST /queue/:branchId/walk-ins | Staff submit branchServiceId, name and optional contact. |
| GET /admin/:org/analytics | All-time organization, branch and service totals. |
| GET /me, POST /logout | Current identity, memberships and assignments. Logout revokes the session. |
| GET /notices, POST /notices/read | Latest 50 personal updates. Mark displayed IDs read with an ids array. |
| GET /slots | Query by branchServiceId and date (YYYY-MM-DD). Returns UTC instants. |
| GET /bookings | Own visits with branchServiceId for exact rebooking, ticket status and count ahead when waiting. |
| POST /bookings | branchServiceId and scheduledAt from slots. Returns 201 or a conflict if taken. |
| POST /bookings/:id/check-in, /bookings/:id/cancel | Send an empty JSON object. Only the owner can change an eligible visit. |
| GET /queue/:branchId, POST /queue/:branchId | Waiting, serving and same-day skipped tickets. Write entryId and status (SERVING, COMPLETED, SKIPPED, RECALL or CANCELLED). |
| GET /admin/:org, POST /admin/:org | Organization records and changes. See [input schemas](../backend/src/management.ts) for each operation. |

The application polls bookings, slots and queues every three seconds while visible and refreshes them when the tab becomes visible again. Reservations lock the customer then the branch and recheck availability in one transaction. Check-in, cancellation and staff actions lock the branch and update linked records atomically. Other writers must follow the same locking convention to preserve capacity.

Admin writes use the current organization ID. The createOrganization operation takes a name and returns the new organizationId. The deleteOrganization operation takes the exact current name as confirmation. For member changes, send the verified email, existing (false to add, true to edit) and role (ADMIN, STAFF or REMOVE). Self-edits are rejected. Access changes and organization deletion are serialized per organization.

## Operating the service

Set up the first administrator using the [operator procedure](../frontend/docs/Integration.md#first-administrator). The operations migration adds branch cutoffs and closure dates, the MISSED status and a persistent Notice table. Verify migrations before starting the upgraded server. Older clients cannot read MISSED, so test rollback on a restored copy before release.

The running service checks unclaimed appointments and queued mail every three seconds. Email delivery uses a per-notice idempotency key and retries failed deliveries up to five total attempts. Queue reminders older than five minutes are suppressed for email. The inbox stays available during delivery outages. Without a configured sender, email work remains queued. Monitor delivery errors and pending rows before enabling mail on an existing installation.

## Verification and rollback

Run [the test commands](../frontend/docs/Integration.md#repeat-the-checks). The [live tests](../frontend/tests/live.mjs) use independent browser sessions and a disposable database. They move one test booking to today for deterministic check-in. Set PREVIEW to a folder to capture screenshots.

The [migration](../backend/prisma/migrations/20261219210000_sessions/migration.sql) adds a session table and indexes. The previous build can run with the extra table present. Rolling back the application does not undo administrative changes or bookings.

Keep review data local. Before release, agree on the rules above, review authentication and retention, provision an unseeded database and HTTPS origin, validate proxy and rate limiting settings, and run hosted CI and a staging migration rehearsal.
