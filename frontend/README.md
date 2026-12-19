# Pila V2 frontend

Open [index.html](index.html) after building. The preview runs from disk and loads its fonts locally. Keep the adjacent `docs/identity` and `docs/identity-v2` folders in place for source assets and the brand guide.

## Database-backed application

See [setup and demo accounts](docs/Integration.md) for the public directory and [the live review guide](../docs/live-review.md) for authenticated appointments, staff queues and administration. The file previews below use independent sample data.

## Login and registration preview

Open [Log in](auth.html) or select **Log in** from the dashboard preview. Choose **Customer**, **Staff** or **Admin** to fill in a sample account, then select **Log in**. Customer opens [customer.html](customer.html), Staff opens [Today’s queue](customer.html#staff), and Admin opens [admin.html](admin.html).

[Create an account](auth.html#register) checks the name, email, password length and confirmation. Use made-up details. This preview does not create accounts, save credentials, send login requests or restrict access to the demo pages. Real authentication and permissions require the backend.

## Admin dashboard and management

Open [admin.html](admin.html) or sign in with the **Admin** demo account.

- [Overview](admin.html#overview) shows branch readiness, activity and queue totals for December 21, 2026. Select an organization to narrow the summary. The weekly chart uses illustrative data scaled by branch count.
- [Organizations](admin.html#organizations) lets you search, filter, add, edit and delete organizations. Check the branch, service and membership counts before confirming a deletion.
- [Branches](admin.html#branches) lets you filter by organization or city and manage locations and queue counters. Choose **Setup** to configure a branch. Moving it to another organization clears its staff assignments and service settings.
- [Services & hours](admin.html#services) manages the organization catalog, branch pricing, duration and availability. **Operating hours** supports split shifts. The weekday preset replaces Monday through Friday and keeps weekend hours.
- [Users & staff](admin.html#users) manages roles and branch assignments. Changing the primary organization keeps other memberships. Changing a user to Customer clears their memberships and assignments. The staff profile shows the sample staff member’s assigned branches.

To check updates, open [Today’s queue](customer.html#staff) in another tab of the same browser. Complete a visit at Smile Studio in Makati. On Overview the booked count should drop by one and the done count should rise by one. Future bookings and removed branches stay out of the sample day’s totals. Cross-tab updates require shared browser storage.

Use **Preview state** to inspect loading and error screens. **Try again** returns to the demo. **Reset demo** in Admin restores the sample admin data by clearing `pila-demo-admin-v1`. Bookings and profiles have their own resets. Admin edits do not rewrite the customer directory, available slots, ticket numbering or demo login credentials.

## Profile and account settings

Select the account initials in [Customer](customer.html#profile) or [Admin](admin.html#profile), or choose **Account** in [Staff](customer.html#staff-profile). Use fictional details. The preview saves name, email, phone and notification preferences separately for each role under `pila-demo-profile-v1`. **Reset profile defaults** affects only the current role. The theme is shared across roles. With browser storage blocked, profile and admin edits last only until the page reloads.

Password fields check the sample input locally and clear after successful validation. The preview never stores passwords, changes login credentials or sends notifications. **Sign out** returns to the login preview.

## Customer navigation

Open [customer.html](customer.html) or choose **Open customer app** in the dashboard preview. Home, Explore, My bookings and History use the same navigation links in a desktop sidebar and a mobile bottom bar. Help opens a dialog with a link back to the design system.

Pili gives a short greeting on the ticket. The **Meet Pili** panel plays when it scrolls into view and offers a Replay button. With reduced motion enabled, the poses stay still and Replay is hidden.

Home shows the earliest upcoming ticket, recent completed visits, a monthly calendar and organization search. The calendar opens on the next appointment's month. Select a highlighted date to inspect its bookings, or choose **Book again** to reuse the organization and branch of a completed visit.

History and search results use [organization marks](src/components/booking/OrganizationMark.tsx) keyed by organization ID, with a storefront fallback. Keep the organization and branch IDs when adapting booking records. Branch IDs are local to each organization.

## Explore

[Explore](customer.html#explore) combines category, city, date and availability filters with free text. Each branch must satisfy all filters. For example, typing **barber Kapitolyo** finds the Pasig branch of Common Cuts. **Clear filters** restores all organizations and the initial sample date.

The directory shows total available slots across matching branches. Open a card to see the addresses, operating hours and individual counts. Closed or fully booked branches still allow a different date. The initial sample date is December 21, 2026, and the [directory fixtures](src/demo/directory.ts) supply illustrative schedules.

## Booking a demo appointment

Choose a service, date and available time, then select **Review booking**. **Edit** preserves the selection. Closing before confirmation discards the draft. **Confirm booking** checks the slot again, adds a numbered ticket and updates the calendar and slot counts. Use **View my bookings** to see upcoming appointments in chronological order.

The [appointment store](src/customer/useAppointments.ts) saves demo bookings and status changes under `pila-demo-appointments-v1` in browser storage. It also reads the older array of confirmed bookings and previous cancellations. When storage is unavailable, changes last until reload. **Reset** asks before restoring the original samples and clearing changes across all branches. The design-system sandbox stays separate.

The provisional conflict rule excludes identical start times on the same date for this customer across branches. Duration overlaps, live queue allocation and server-side reservations depend on backend rules. Ticket numbers are local examples.

## Managing tickets

From [My bookings](customer.html#bookings), choose **View details** or select a later appointment. **Cancel booking** asks for confirmation before releasing the time and moving the ticket to [History](customer.html#history). Search by name, branch, service, date or ticket number and filter by status. **Book again** opens the same branch and retains the service and date when available. Choose a time and confirm to create a separate ticket.

**Track queue** opens a simulation for the sample day of December 21, 2026. Each branch starts with a walk-in, followed by the occupied sample slots and active tickets in time order. **Advance demo** calls the next number. Progress is shared across tickets at that branch in the same tab and clears on reload. Advancing the line leaves booking statuses unchanged. Future dates show when tracking would open.

## Staff dashboard

Open [Today’s queue](customer.html#staff) from the dashboard preview or the customer Help dialog. The branch selector switches between sample locations for December 21, 2026. **Active** includes the ticket being served and everyone waiting. Search by customer, ticket, time or service. The displayed positions always refer to the full active line at that branch.

Select **View** to inspect a ticket. Confirm **Complete visit** to mark it Done or **Cancel booking** to release its time. The first remaining active ticket becomes the one being served. Completed and cancelled visits stay visible under their respective filters. Completed slots remain occupied.

To try the two views together, open [My bookings](customer.html#bookings) in another tab of the same browser and select **Track queue**. At Smile Studio’s Makati branch, complete W-001 and cancel Q-002. A-024 moves to the front. Completing A-024 moves it to the customer’s History. Storage events carry changes between tabs where supported. **Advance demo** is a separate, temporary customer simulation. **Reset demo** restores the sample data for every branch.

The branch selector and role switch are preview controls. Staff authentication, branch permissions and server synchronization are outside this local demo.

## Try it

- [Foundations](index.html#foundations) shows the palette, color scales, typography, spacing, radii, breakpoints, icons and Pili illustrations. Choose a swatch to copy its hex value. The theme button remembers the choice when the browser permits storage.
- [Components](index.html#components) provides live examples of button states, dialogs and feedback. Switch groups to try field validation, time selection, linked booking cards, queue search and pagination.
- [Dashboard preview](index.html#dashboard) uses fictional appointments. Select an organization, a branch, a sample date and an available time. Choose **Preview ticket** to replace the example ticket. Reset restores it. Leaving this view or reloading also resets it.

Sample dates, times, ticket numbers and statuses come from the demo. No account, database, availability rules, API calls or real reservations are involved.

## Development

Run these commands in `frontend`. The local development environment used Node 24 and npm 11.

```sh
npm ci
npm run build
npm run format:check
npx playwright install chromium
npm test
```

The generated files in `dist` stay local. The test command type-checks, builds and exercises the preview in Chromium. If Chromium is already installed, set `CHROME_PATH` to its executable and skip the browser installation. The optional `PREVIEW` environment variable names a screenshot output directory. The tests simulate clipboard writes.

On Windows with Chrome installed in its default system location, you can run the suite from PowerShell.

```powershell
$env:CHROME_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm.cmd test
```

After building, run `node tests/admin.mjs` and `node tests/profile.mjs` for focused checks of the management screens, queue totals, profile validation, saved preferences, compact layouts and blocked storage.

## Reuse

Import components from [src/components/index.ts](src/components/index.ts) to load the foundation, control and booking styles together. For example, from a file in `src`:

```tsx
import { Button, StatusBadge, type Booking } from "./components";

export function BookingSummary({ booking, open }: {
  booking: Booking;
  open: (id: string) => void;
}) {
  return (
    <div className="row">
      <StatusBadge status={booking.status} />
      <Button variant="secondary" onClick={() => open(booking.id)}>Details</Button>
    </div>
  );
}
```

These client components expect React, React DOM and Lucide React. The entry imports global CSS including element defaults. Use `data-theme="dark"` or `data-theme="light"` on the root. The demo handles storage and hash navigation separately in [main.tsx](src/main.tsx). The demo uses local display models for bookings, branches and queue entries.

## Component registry

| Source | Exports | Behavior |
| --- | --- | --- |
| [Controls](src/components/ui/controls.tsx) | [Button](docs/Button.md), Input, Select, Textarea, Switch, DatePicker, SearchBar | Native controls with labels, optional hints and errors. Switch sends a boolean. SearchBar sends the next query string. |
| [Feedback](src/components/ui/feedback.tsx) | Modal, ConfirmDialog, StatusBadge, RoleBadge, ActiveBadge, Toast, EmptyState, Skeleton, LoadingState, ErrorState | Modal and ConfirmDialog use native dialogs. The parent controls dismissal, retry and timing. StatusBadge accepts Booked, Done or Cancelled. |
| [Data](src/components/ui/data.tsx) | DataTable, Pagination | Pass typed rows, a key function and column renderers. Page numbers start at 1. The parent filters and slices the data. |
| [Layout](src/components/layout/index.tsx) | Navbar, Sidebar, DashboardLayout | Supply links and an active URL. Pass optional header and sidebar content to the layout. |
| [Booking](src/components/booking/index.tsx) | OrganizationMark, OrganizationCard, BranchCard, BookingCard, TimeSlotPicker, QueueTable | The parent supplies data and handles selections. Slots are controlled radio inputs. Use unique times, unique ticket IDs and unavailable flags from the data source. |

[Components.tsx](src/demo/Components.tsx) and [Dashboard.tsx](src/demo/Dashboard.tsx) show these components working together. The demo layout and mock data are separate from the library.
