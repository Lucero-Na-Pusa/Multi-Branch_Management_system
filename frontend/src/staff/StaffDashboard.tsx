import { useState } from "react";
import { ResetBookings } from "../demo/ResetBookings";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  LogOut,
  Moon,
  Radio,
  RotateCcw,
  Sun,
} from "lucide-react";
import mark from "../../../docs/identity-v2/pila.svg";
import {
  Button,
  DataTable,
  EmptyState,
  Modal,
  OrganizationMark,
  SearchBar,
  StatusBadge,
} from "../components";
import { sameTicket, type Appointments } from "../customer/useAppointments";
import { TicketLocation } from "../customer/TicketDetails";
import { exampleBooking, organizations, type Visit } from "../demo/fixtures";
import { firstDay } from "../demo/directory";
import { queueFor, queueKey } from "../demo/queue";
import { PiliPose } from "../demo/PiliPose";
import { ProfileSettings } from "../shared/ProfileSettings";
import { useProfile } from "../shared/useProfile";
import { useAdminStore } from "../admin/useAdminStore";
import "../styles/staff.css";

const locations = organizations.flatMap((org) =>
  org.branches.map((branch) => ({
    org,
    branch,
    key: queueKey({
      organizationId: org.id,
      branchId: branch.id,
      day: firstDay,
    }),
  })),
);
const filters = ["All", "Active", "Done", "Cancelled"] as const;
type Filter = (typeof filters)[number];
type Panel = "details" | "complete" | "cancel";

function customer(item: Visit) {
  return item.guest ?? "Ali Torres";
}

function ServingTicket({
  current,
  onOpen,
}: {
  current: Visit;
  onOpen: (panel: Panel) => void;
}) {
  return (
    <section className="serving-ticket" aria-label="Now serving">
      <div className="serving-id">
        <span className="row">
          <Radio aria-hidden />
          Now serving
        </span>
        <strong>{current.id}</strong>
      </div>
      <div className="serving-customer">
        <h2>{customer(current)}</h2>
        <p>{current.service}</p>
        <span className="row">
          <Clock3 aria-hidden />
          {current.time}
        </span>
      </div>
      <div className="serving-art playing">
        <PiliPose pose="waiting" />
      </div>
      <div className="serving-actions">
        <Button variant="accent" onClick={() => onOpen("complete")}>
          <Check />
          Complete visit
        </Button>
        <Button variant="ghost" onClick={() => onOpen("details")}>
          View details <ArrowUpRight />
        </Button>
      </div>
    </section>
  );
}

function AppointmentList({
  visits,
  active,
  onView,
}: {
  visits: Visit[];
  active: Visit[];
  onView: (item: Visit) => void;
}) {
  const [filter, setFilter] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = visits.filter((item) => {
    const text = [item.id, customer(item), item.time, item.service]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  function filtered(value: Filter) {
    if (value === "All") return matches;
    const status = value === "Active" ? "Booked" : value;
    return matches.filter((item) => item.status === status);
  }
  const rows = filtered(filter);
  return (
    <section className="staff-appointments">
      <div className="between staff-toolbar">
        <div
          role="group"
          className="queue-filters"
          aria-label="Filter appointments"
        >
          {filters.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {value} <span>{filtered(value).length}</span>
            </button>
          ))}
        </div>
        <SearchBar
          label="Search appointments"
          placeholder="Search name or ticket"
          value={query}
          onChange={setQuery}
        />
      </div>
      <span className="sr-only" role="status">
        {rows.length} matching appointments
      </span>
      <DataTable
        rows={rows}
        rowKey={(item) => item.id}
        caption="Today’s appointments"
        empty={
          <EmptyState
            title="No matching appointments"
            description="Try a different name, ticket or status."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  setFilter("All");
                }}
              >
                Clear filters
              </Button>
            }
          />
        }
        columns={[
          {
            key: "position",
            title: "Position",
            render: (item) => (
              <span
                className="queue-number"
                data-active={item.status === "Booked"}
              >
                {active.indexOf(item) + 1 || "—"}
              </span>
            ),
          },
          {
            key: "ticket",
            title: "Ticket",
            render: (item) => (
              <strong className="staff-ticket-id">{item.id}</strong>
            ),
          },
          {
            key: "customer",
            title: "Customer",
            render: (item) => (
              <div className="staff-name">
                <span aria-hidden className="initials">
                  {customer(item)
                    .split(" ")
                    .map((part) => part[0])
                    .join("")}
                </span>
                <strong>{customer(item)}</strong>
              </div>
            ),
          },
          { key: "service", title: "Service", render: (item) => item.service },
          { key: "time", title: "Time", render: (item) => item.time },
          {
            key: "status",
            title: "Status",
            render: (item) =>
              item === active[0] ? (
                <span className="badge serving-badge">
                  <Radio aria-hidden />
                  Serving
                </span>
              ) : (
                <StatusBadge status={item.status} />
              ),
          },
          {
            key: "details",
            title: "Details",
            render: (item) => (
              <Button
                variant="ghost"
                aria-label={"View " + item.id}
                onClick={() => onView(item)}
              >
                View <ChevronRight />
              </Button>
            ),
          },
        ]}
      />
    </section>
  );
}

export function StaffDashboard({
  view = "queue",
  appointments,
  dark,
  toggleTheme,
  notify,
}: {
  view?: "queue" | "profile";
  appointments: Appointments;
  dark: boolean;
  toggleTheme: () => void;
  notify: (message: string, tone?: "success" | "error") => void;
}) {
  const [location, setLocation] = useState(locations[0]);
  const [selection, setSelection] = useState<{ ticket: Visit; panel: Panel }>();
  const [resetOpen, setResetOpen] = useState(false);
  const staffProfile = useProfile("staff");
  const adminStore = useAdminStore();
  const assignedBranches = adminStore.data.staffAssignments
    .filter((sa) => sa.userId === "user-staff-1")
    .map((sa) => {
      const branch = adminStore.data.branches.find((b) => b.id === sa.branchId);
      const org = branch
        ? adminStore.data.organizations.find(
            (o) => o.id === branch.organizationId,
          )
        : undefined;
      return branch ? `${org ? org.name + " · " : ""}${branch.name}` : "";
    })
    .filter(Boolean);
  const visits = queueFor(location.key, appointments.bookings);
  const active = visits.filter((item) => item.status === "Booked");
  const current = active[0];
  const selected =
    selection && visits.find((item) => sameTicket(item, selection.ticket));
  const panel = selected?.status === "Booked" ? selection?.panel : "details";
  const completing = panel === "complete";
  function close() {
    setSelection(undefined);
    setResetOpen(false);
  }
  function finish(ticket: Visit) {
    const result = completing
      ? appointments.complete(ticket)
      : appointments.cancel(ticket);
    close();
    if ("error" in result) notify(result.error);
    else
      notify(
        ticket.id +
          (completing ? " marked done" : " cancelled") +
          (result.persistent ? "" : " for this session only"),
      );
  }
  return (
    <div className="staff">
      <header className="staff-header">
        <div className="wrap between">
          <div className="row">
            <a className="brand row" href="#staff">
              <img src={mark + (dark ? "#reverse" : "")} alt="" />
              Pila
            </a>
            <span className="staff-title">Staff dashboard</span>
          </div>
          <nav className="staff-nav" aria-label="Staff navigation">
            <a
              href="#staff"
              aria-current={view === "queue" ? "page" : undefined}
            >
              Today’s queue
            </a>
            <a
              href="#staff-profile"
              aria-current={view === "profile" ? "page" : undefined}
            >
              Account
            </a>
            <a href="admin.html">Admin</a>
            <a href="auth.html" className="staff-signout">
              <LogOut aria-hidden />
              <span>Sign out</span>
            </a>
          </nav>
          <div className="row staff-tools">
            <a
              className="row open-app"
              href="#bookings"
              aria-label="Customer view"
            >
              <span>Customer view</span>
              <ArrowUpRight />
            </a>
            <Button
              variant="secondary"
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
          </div>
        </div>
      </header>
      <main className="wrap stack">
        {view === "profile" ? (
          <>
            <div className="staff-heading">
              <h1>Account settings</h1>
              <p>Signed in as {staffProfile.profile.name} · Staff workspace</p>
            </div>
            <ProfileSettings
              role="staff"
              profileState={staffProfile}
              dark={dark}
              toggleTheme={toggleTheme}
              notify={notify}
              contextItems={[
                {
                  label: "Assigned branches",
                  value: assignedBranches.length
                    ? assignedBranches.join(", ")
                    : "None assigned",
                },
                {
                  label: "Active today",
                  value: String(active.length),
                },
              ]}
            />
          </>
        ) : (
          <>
            <div className="between staff-heading">
              <div>
                <h1>Today’s queue</h1>
                <p className="row">
                  <CalendarDays aria-hidden />
                  {exampleBooking.date}
                </p>
              </div>
              <label className="branch-switch">
                <OrganizationMark id={location.org.id} />
                <span>
                  <strong>{location.org.name}</strong>
                  <small>{location.branch.name}</small>
                </span>
                <ChevronDown aria-hidden />
                <select
                  aria-label="Branch"
                  value={location.key}
                  onChange={(e) =>
                    setLocation(
                      locations.find((item) => item.key === e.target.value)!,
                    )
                  }
                >
                  {locations.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.org.name} · {item.branch.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {current ? (
              <ServingTicket
                current={current}
                onOpen={(panel) => setSelection({ ticket: current, panel })}
              />
            ) : (
              <div className="staff-empty">
                <PiliPose pose={visits.length ? "done" : "waiting"} />
                <div>
                  <h2>{visits.length ? "Queue complete" : "Branch closed"}</h2>
                  <p>
                    {visits.length
                      ? "No one else is waiting today."
                      : "There are no appointments at this branch today."}
                  </p>
                </div>
              </div>
            )}
            {visits.length > 0 && (
              <AppointmentList
                key={location.key}
                visits={visits}
                active={active}
                onView={(ticket) => setSelection({ ticket, panel: "details" })}
              />
            )}
            <footer className="between">
              <small>
                Demo data · Changes are shared with the customer preview.
              </small>
              {appointments.hasAdded && (
                <Button variant="ghost" onClick={() => setResetOpen(true)}>
                  <RotateCcw />
                  Reset demo
                </Button>
              )}
            </footer>
          </>
        )}
      </main>
      <Modal
        open={!!selection || resetOpen}
        onClose={close}
        title={
          resetOpen
            ? "Reset demo bookings?"
            : completing
              ? "Complete visit?"
              : panel === "cancel"
                ? "Cancel booking?"
                : "Appointment details"
        }
      >
        {resetOpen ? (
          <ResetBookings
            onClose={close}
            notify={notify}
            reset={appointments.reset}
          />
        ) : !selected ? (
          <p>This booking is no longer available.</p>
        ) : (
          <>
            <div className="between">
              <TicketLocation ticket={selected} />
              <StatusBadge status={selected.status} />
            </div>
            <div className="staff-summary">
              <h3>
                {customer(selected)} · {selected.id}
              </h3>
              <p>{selected.service}</p>
              <p>
                {selected.date} · {selected.time}
              </p>
              {selected.status === "Booked" && (
                <strong>
                  {selected === current
                    ? "Now serving"
                    : "Queue position " + (active.indexOf(selected) + 1)}
                </strong>
              )}
            </div>
            {selected.status === "Booked" &&
              (panel === "details" ? (
                <div className="flow-actions">
                  <Button
                    variant="secondary"
                    className="cancel-action"
                    onClick={() =>
                      setSelection({ ticket: selected, panel: "cancel" })
                    }
                  >
                    Cancel booking
                  </Button>
                  <Button
                    onClick={() =>
                      setSelection({ ticket: selected, panel: "complete" })
                    }
                  >
                    <Check />
                    Complete visit
                  </Button>
                </div>
              ) : (
                <>
                  <p>
                    {completing
                      ? "Mark this visit as done and remove it from the active queue?"
                      : "Remove this booking from the active queue? This can’t be undone."}
                  </p>
                  <div className="flow-actions">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setSelection({ ticket: selected, panel: "details" })
                      }
                    >
                      {completing ? "Back" : "Keep booking"}
                    </Button>
                    <Button
                      variant={completing ? "primary" : "danger"}
                      onClick={() => finish(selected)}
                    >
                      {completing
                        ? "Confirm completion"
                        : "Confirm cancellation"}
                    </Button>
                  </div>
                </>
              ))}
          </>
        )}
      </Modal>
    </div>
  );
}
