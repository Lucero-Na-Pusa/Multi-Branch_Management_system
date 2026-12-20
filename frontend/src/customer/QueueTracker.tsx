import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { Button } from "../components/ui";
import { TicketLocation } from "./TicketDetails";
import { firstDay } from "../demo/directory";
import { type Visit } from "../demo/fixtures";
import { queueFor, queueKey } from "../demo/queue";
import { PiliPose } from "../demo/PiliPose";

export function QueueTracker({
  ticket,
  bookings,
  called,
  onChange,
  onBack,
}: {
  ticket: Visit;
  bookings: Visit[];
  called: string[];
  onChange: (called: string[]) => void;
  onBack: () => void;
}) {
  const today = ticket.day === firstDay;
  const line = today
    ? queueFor(queueKey(ticket), bookings)
        .filter((item) => item.status === "Booked")
        .map((item) => item.id)
    : [];
  const waiting = line.filter((id) => !called.includes(id));
  const ahead = waiting.indexOf(ticket.id);
  const label = !today
    ? "Queue opens on " + ticket.date
    : ahead < 0
      ? "Your number was called"
      : ahead === 0
        ? "It’s your turn!"
        : ahead === 1
          ? "You’re next"
          : ahead + " people ahead";
  const canAdvance = today && ahead > 0;
  return (
    <>
      <TicketLocation ticket={ticket} />
      <div className="queue-display" role="status" aria-atomic="true">
        <div className="receipt playing">
          <div>
            <span>Your ticket</span>
            <strong>{ticket.id}</strong>
            <p>{ticket.time}</p>
          </div>
          <PiliPose pose={today && ahead <= 0 ? "done" : "waiting"} />
        </div>
        <h3>{label}</h3>
        {today && (
          <>
            <div className="queue-progress" aria-hidden>
              {line.slice(0, line.indexOf(ticket.id) + 1).map((id) => (
                <span
                  key={id}
                  className={
                    called.includes(id)
                      ? "passed"
                      : id === waiting[0]
                        ? "current"
                        : ""
                  }
                />
              ))}
            </div>
            <div className="between">
              <div>
                <small>Now serving</small>
                <strong>{waiting[0] ?? "Finished"}</strong>
              </div>
              <div>
                <small>Your position</small>
                <strong>{ahead < 0 ? "Called" : ahead + 1}</strong>
              </div>
            </div>
          </>
        )}
      </div>
      <small>
        {!today
          ? "This preview uses December 21, 2026 as today. Future tickets have no position yet."
          : canAdvance
            ? "Advance the sample line one ticket at a time. Your booking stays unchanged."
            : "Restart the simulation to see the queue again. Your booking stays unchanged."}
      </small>
      <div className="flow-actions">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft /> Details
        </Button>
        {today && (
          <Button
            onClick={() => onChange(canAdvance ? [...called, waiting[0]] : [])}
          >
            {canAdvance ? (
              <>
                Advance demo <ArrowRight />
              </>
            ) : (
              <>
                <RotateCcw /> Restart demo
              </>
            )}
          </Button>
        )}
      </div>
    </>
  );
}
