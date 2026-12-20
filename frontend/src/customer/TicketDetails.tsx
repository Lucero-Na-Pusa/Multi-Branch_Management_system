import { CalendarDays, CalendarPlus, UsersRound } from "lucide-react";
import { Button, StatusBadge } from "../components/ui";
import { OrganizationMark } from "../components/booking";
import { firstDay } from "../demo/directory";
import { organizations, type Visit } from "../demo/fixtures";
import { PiliPose } from "../demo/PiliPose";
import type { Start } from "./BookingFlow";

export function TicketLocation({ ticket }: { ticket: Visit }) {
  return (
    <div className="row ticket-location">
      <OrganizationMark id={ticket.organizationId} />
      <div>
        <h3>{ticket.organization}</h3>
        <small>{ticket.branch}</small>
      </div>
    </div>
  );
}

export function CancelBooking({
  ticket,
  onKeep,
  onConfirm,
}: {
  ticket: Visit;
  onKeep: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <TicketLocation ticket={ticket} />
      <div>
        <strong>
          {ticket.service} · {ticket.id}
        </strong>
        <p>
          {ticket.date} · {ticket.time}
        </p>
      </div>
      <p>
        This will release your time slot and move the ticket to History. To get
        it back, you’ll need to book again.
      </p>
      <div className="flow-actions">
        <Button variant="secondary" onClick={onKeep}>
          Keep booking
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          Confirm cancellation
        </Button>
      </div>
    </>
  );
}

export function TicketDetails({
  ticket,
  preview,
  onPanel,
  onRepeat,
  onBack,
}: {
  ticket: Visit;
  preview: boolean;
  onPanel: (panel: "queue" | "cancel") => void;
  onRepeat: (start: Start) => void;
  onBack?: () => void;
}) {
  const org = organizations.find((item) => item.id === ticket.organizationId);
  const branch = org?.branches.find((item) => item.id === ticket.branchId);
  return (
    <>
      {ticket.status !== "Cancelled" && (
        <div className="detail-art">
          <PiliPose pose={ticket.status === "Done" ? "done" : "waiting"} />
        </div>
      )}
      <div className="between">
        <TicketLocation ticket={ticket} />
        <StatusBadge status={ticket.status} />
      </div>
      {ticket.service && <p>{ticket.service}</p>}
      <p className="row">
        <CalendarDays />
        {ticket.date} · {ticket.time}
      </p>
      <p>
        Queue number <strong>{ticket.id}</strong>
      </p>
      <small>This ticket uses sample data.</small>
      {!preview && ticket.status === "Booked" && (
        <div className="flow-actions">
          <Button
            variant="secondary"
            className="cancel-action"
            onClick={() => onPanel("cancel")}
          >
            Cancel booking
          </Button>
          <Button onClick={() => onPanel("queue")}>
            <UsersRound />
            Track queue
          </Button>
        </div>
      )}
      {!preview && ticket.status !== "Booked" && org && branch && (
        <Button
          onClick={() =>
            onRepeat({
              org,
              branch,
              day: ticket.day >= firstDay ? ticket.day : firstDay,
              service: ticket.service,
            })
          }
        >
          <CalendarPlus />
          Book again
        </Button>
      )}
      {onBack && (
        <Button variant="secondary" onClick={onBack}>
          Back to this day
        </Button>
      )}
    </>
  );
}
