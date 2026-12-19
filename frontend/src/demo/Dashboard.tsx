import { useEffect, useState } from "react";
import { ResetBookings } from "./ResetBookings";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarPlus,
  RotateCcw,
} from "lucide-react";
import { Button, EmptyState, Modal, SearchBar } from "../components/ui";
import {
  BookingCard,
  OrganizationCard,
  type Organization,
} from "../components/booking";
import { type Visit, organizations } from "./fixtures";
import { defaultFilters, firstDay, searchDirectory } from "./directory";
import { Explore } from "../customer/Explore";
import { BookingFlow, type Start } from "../customer/BookingFlow";
import {
  useAppointments,
  sameTicket,
  type Appointments,
} from "../customer/useAppointments";
import { BookingHistory, VisitList } from "../customer/BookingHistory";
import { QueueTracker } from "../customer/QueueTracker";
import { queueKey } from "./queue";
import { CancelBooking, TicketDetails } from "../customer/TicketDetails";
import { RunningPili } from "./PiliPose";
import { HomeOverview } from "../customer/HomeOverview";

export function OrganizationGrid({
  items,
  onSelect,
}: {
  items: Organization[];
  onSelect: (item: Organization) => void;
}) {
  return (
    <div className="org-grid">
      {items.map((org) => {
        return (
          <OrganizationCard
            key={org.id}
            organization={org}
            onSelect={onSelect}
          />
        );
      })}
    </div>
  );
}

export function Dashboard({ notify }: { notify: (message: string) => void }) {
  const appointments = useAppointments(true);
  return (
    <CustomerDashboard
      appointments={appointments}
      notify={notify}
      view="preview"
    />
  );
}

export function CustomerDashboard({
  notify,
  view,
  appointments,
}: {
  appointments: Appointments;
  notify: (message: string) => void;
  view: "preview" | "home" | "explore" | "bookings" | "history";
}) {
  const [query, setQuery] = useState("");
  const preview = view === "preview";
  const { upcoming, bookings, history, confirm, cancel, reset, hasAdded } =
    appointments;
  const booking = upcoming[0];
  const [start, setStart] = useState<Start>();
  const [selected, setSelected] = useState<Visit>();
  const [panel, setPanel] = useState<"details" | "cancel" | "queue">("details");
  const [called, setCalled] = useState<Record<string, string[]>>({});
  const [day, setDay] = useState<string>();
  const all = [...upcoming, ...history];
  const details = selected && all.find((item) => sameTicket(item, selected));
  const daily = day && all.filter((item) => item.day === day);
  const tracking = panel === "queue" && details?.status === "Booked";
  const cancelling = panel === "cancel" && details?.status === "Booked";
  function setDetails(visit?: Visit) {
    setPanel("details");
    setSelected(visit);
  }
  const [resetOpen, setResetOpen] = useState(false);
  const results = searchDirectory({ ...defaultFilters, query }, bookings);
  function close() {
    setStart(undefined);
    setDetails(undefined);
    setDay(undefined);
    setResetOpen(false);
  }
  useEffect(() => {
    close();
    setQuery("");
  }, [view]);
  const showTicket = preview || view === "home" || view === "bookings";
  return (
    <div className="dashboard stack">
      {showTicket && (
        <>
          <div className="between ticket-heading">
            {preview ? (
              <h1 id="dashboard-title" tabIndex={-1}>
                Hi, Ali!
              </h1>
            ) : (
              <h2>Next appointment</h2>
            )}
            <div className="row">
              {hasAdded && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (preview) reset();
                    else setResetOpen(true);
                  }}
                >
                  <RotateCcw />
                  Reset
                </Button>
              )}
              {preview && (
                <a className="row open-app" href="auth.html">
                  Log in <ArrowUpRight />
                </a>
              )}
              {preview && (
                <a className="row open-app" href="admin.html">
                  Admin dashboard <ArrowUpRight />
                </a>
              )}
              {preview && (
                <a className="row open-app" href="customer.html#staff">
                  Staff dashboard <ArrowUpRight />
                </a>
              )}
              {preview && (
                <a className="row open-app" href="customer.html">
                  Open customer app <ArrowUpRight />
                </a>
              )}
              {view === "bookings" && (
                <a className="row open-app" href="#history">
                  View history <ArrowRight />
                </a>
              )}
            </div>
          </div>
          {booking ? (
            <BookingCard
              booking={booking}
              art={<RunningPili />}
              onDetails={() => setDetails(booking)}
              onTrack={
                preview
                  ? undefined
                  : () => {
                      setSelected(booking);
                      setPanel("queue");
                    }
              }
            />
          ) : (
            <EmptyState
              title="No upcoming appointments"
              description="Choose a service and time to get a new ticket."
              illustration={<CalendarPlus />}
              action={
                <a className="btn primary" href="#explore">
                  Explore services <ArrowRight />
                </a>
              }
            />
          )}
        </>
      )}
      {view === "home" && (
        <HomeOverview
          upcoming={upcoming}
          onDay={setDay}
          history={history}
          onDetails={setDetails}
          onRepeat={(organization, location) => {
            setStart({ org: organization, branch: location, day: firstDay });
          }}
        />
      )}
      {view === "bookings" && upcoming.length > 1 && (
        <section className="stack more-bookings">
          <h2>Later appointments</h2>
          <VisitList visits={upcoming.slice(1)} onSelect={setDetails} />
        </section>
      )}
      {view === "history" && (
        <BookingHistory visits={history} onSelect={setDetails} />
      )}
      {view === "explore" && (
        <Explore
          bookings={bookings}
          onOpen={(item, day) => {
            setStart({ org: item, day });
          }}
        />
      )}
      {(preview || view === "home") && (
        <section className="stack">
          <div className="between discovery">
            <h2>Browse organizations</h2>
            {view === "home" ? (
              <a className="row open-app" href="#explore">
                View all <ArrowRight />
              </a>
            ) : (
              <SearchBar
                value={query}
                onChange={setQuery}
                label="Search"
                placeholder="Organization, service or branch"
              />
            )}
          </div>
          {view === "home" && (
            <SearchBar
              value={query}
              onChange={setQuery}
              label="Search organizations"
              placeholder="Search organizations, services or branches"
            />
          )}
          {results.length ? (
            <OrganizationGrid
              items={
                view === "home" && !query.trim()
                  ? organizations.slice(0, 3)
                  : results
              }
              onSelect={(org) => setStart({ org, day: firstDay })}
            />
          ) : (
            <EmptyState
              title="No matching organizations"
              description="Try another name or location."
              action={
                <Button variant="secondary" onClick={() => setQuery("")}>
                  Clear filters
                </Button>
              }
            />
          )}
        </section>
      )}
      {start && (
        <BookingFlow
          start={start}
          preview={preview}
          bookings={bookings}
          confirm={confirm}
          onClose={close}
          onPreview={() => {
            close();
            setQuery("");
            notify("Sample ticket updated");
            requestAnimationFrame(() =>
              document.getElementById("dashboard-title")?.focus(),
            );
          }}
        />
      )}
      <Modal
        open={!!selected || !!daily || resetOpen}
        title={
          resetOpen
            ? "Reset demo bookings?"
            : tracking
              ? "Queue simulation"
              : cancelling
                ? "Cancel booking?"
                : selected
                  ? "Appointment details"
                  : "Appointments on this day"
        }
        onClose={close}
      >
        {resetOpen ? (
          <ResetBookings
            onClose={close}
            notify={notify}
            reset={() => {
              if (!reset()) return false;
              setCalled({});
              return true;
            }}
          />
        ) : selected && !details ? (
          <p>This booking is no longer available.</p>
        ) : details && tracking ? (
          <QueueTracker
            ticket={details}
            bookings={bookings}
            called={called[queueKey(details)] ?? []}
            onChange={(ids) =>
              setCalled((previous) => ({
                ...previous,
                [queueKey(details)]: ids,
              }))
            }
            onBack={() => setPanel("details")}
          />
        ) : details && cancelling ? (
          <CancelBooking
            ticket={details}
            onKeep={() => setPanel("details")}
            onConfirm={() => {
              const result = cancel(details);
              close();
              if ("error" in result) notify(result.error);
              else
                notify(
                  result.persistent
                    ? details.id + " cancelled and moved to History"
                    : "Cancelled for this session only. Storage unavailable.",
                );
            }}
          />
        ) : details ? (
          <TicketDetails
            ticket={details}
            preview={preview}
            onPanel={setPanel}
            onRepeat={(item) => {
              close();
              setStart(item);
            }}
            onBack={daily ? () => setDetails(undefined) : undefined}
          />
        ) : (
          daily &&
          (daily.length ? (
            <VisitList visits={daily} onSelect={setDetails} />
          ) : (
            <p>No appointments on this day.</p>
          ))
        )}
      </Modal>
    </div>
  );
}
