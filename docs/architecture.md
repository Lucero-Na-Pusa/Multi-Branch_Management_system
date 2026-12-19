# Pila architecture

## Read path

```mermaid
flowchart LR
  Browser["Browser · /directory"] -->|GET /directory and /dist assets| Express
  Browser -->|GET /api/directory| Express
  Express -->|listBranches| Prisma
  Prisma -->|pg adapter| PostgreSQL
  Express -->|validated JSON| Browser
  Live["React · /app"] -->|/api/live| Express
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
- Foreign keys alone do not guarantee that a service and branch share an organization, or that a queue entry matches its booking. Future writes need these checks and transactional queue allocation. Slot capacity, time zones and lifecycle decisions remain [open](../frontend/docs/Integration.md#what-still-needs-agreement).
