import { useId, type ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Clock3,
  MapPin,
  UsersRound,
} from "lucide-react";
import { Button, DataTable, StatusBadge, type Status } from "../ui";
import { OrganizationMark } from "./OrganizationMark";
export { OrganizationMark };

export type Branch = { id: string; name: string; address: string };
export type Organization = {
  id: string;
  name: string;
  category: string;
  branches: Branch[];
};
export type Booking = {
  id: string;
  service?: string;
  organization: string;
  branch: string;
  date: string;
  time: string;
  status: Status;
};
export type QueueEntry = {
  id: string;
  customer: string;
  time: string;
  status: Status;
};
export type Slot = { time: string; unavailable?: boolean };

export function OrganizationCard({
  organization,
  icon,
  onSelect,
}: {
  organization: Organization;
  icon?: ReactNode;
  onSelect: (organization: Organization) => void;
}) {
  const { name, category, branches } = organization;
  return (
    <button
      className="org-card"
      onClick={() => onSelect(organization)}
      type="button"
    >
      <span className="between">
        {icon ? (
          <span className="org-icon">{icon}</span>
        ) : (
          <OrganizationMark id={organization.id} />
        )}
        <ArrowUpRight aria-hidden />
      </span>
      <strong>{name}</strong>
      <small>
        {category} · {branches.length}{" "}
        {branches.length === 1 ? "branch" : "branches"}
      </small>
    </button>
  );
}
export function BranchCard({
  branch,
  onSelect,
  selected = false,
}: {
  branch: Branch;
  onSelect: (branch: Branch) => void;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      className="branch-card row"
      aria-pressed={selected}
      onClick={() => onSelect(branch)}
    >
      <MapPin aria-hidden />
      <span>
        <strong>{branch.name}</strong>
        <small>{branch.address}</small>
      </span>
    </button>
  );
}
export function BookingCard({
  booking,
  onDetails,
  onTrack,
  art,
}: {
  booking: Booking;
  onDetails?: (booking: Booking) => void;
  onTrack?: () => void;
  art?: ReactNode;
}) {
  return (
    <article className="booking">
      <div className="booking-main">
        <StatusBadge status={booking.status} />
        <h2>{booking.organization}</h2>
        {booking.service && <p>{booking.service}</p>}
        <p className="row">
          <MapPin />
          {booking.branch}
        </p>
        <div className="row booking-schedule">
          <span>
            <CalendarDays />
            {booking.date}
          </span>
          <span>
            <Clock3 />
            {booking.time}
          </span>
        </div>
        {(onDetails || onTrack) && (
          <div className="row ticket-actions">
            {onDetails && (
              <Button variant="accent" onClick={() => onDetails(booking)}>
                View details <ArrowUpRight />
              </Button>
            )}
            {onTrack && (
              <button
                className="btn track-ticket"
                type="button"
                onClick={onTrack}
              >
                <UsersRound />
                Track queue
              </button>
            )}
          </div>
        )}
      </div>
      {art && <div className="booking-art">{art}</div>}
      <div className="stub">
        <span>Queue number</span>
        <strong>{booking.id}</strong>
        <div className="barcode" aria-hidden />
      </div>
    </article>
  );
}
export function TimeSlotPicker({
  slots,
  value,
  onChange,
  label = "Available times",
}: {
  slots: Slot[];
  value?: string;
  onChange: (time: string) => void;
  label?: string;
}) {
  const name = useId();
  return (
    <fieldset className="slots">
      <legend>{label}</legend>
      {slots.length ? (
        <div>
          {slots.map(({ time, unavailable }) => (
            <label key={time}>
              <input
                type="radio"
                name={name}
                value={time}
                checked={value === time && !unavailable}
                onChange={() => onChange(time)}
                disabled={unavailable}
              />
              <span>{time}</span>
            </label>
          ))}
        </div>
      ) : (
        <small>No times available. Pick another date.</small>
      )}
    </fieldset>
  );
}
export function QueueTable({
  items,
  onView,
}: {
  items: QueueEntry[];
  onView: (row: QueueEntry) => void;
}) {
  return (
    <DataTable
      caption="Appointment queue"
      rows={items}
      rowKey={(row) => row.id}
      columns={[
        { key: "id", title: "Ticket", render: (r) => <strong>{r.id}</strong> },
        { key: "name", title: "Customer", render: (r) => r.customer },
        { key: "time", title: "Time", render: (r) => r.time },
        {
          key: "status",
          title: "Status",
          render: (r) => <StatusBadge status={r.status} />,
        },
        {
          key: "details",
          title: "Details",
          render: (r) => (
            <Button
              variant="ghost"
              aria-label={"View " + r.id}
              onClick={() => onView(r)}
            >
              View <ArrowUpRight />
            </Button>
          ),
        },
      ]}
    />
  );
}
