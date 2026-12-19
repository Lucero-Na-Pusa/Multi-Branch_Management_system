import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Pencil,
  TicketCheck,
  UserRound,
} from "lucide-react";
import {
  Button,
  DatePicker,
  Modal,
  Select,
  TimeSlotPicker,
  OrganizationMark,
  type Branch,
  type Organization,
} from "../components";
import { branchInfo, firstDay, services } from "../demo/directory";
import { type Visit } from "../demo/fixtures";
import { PiliPose } from "../demo/PiliPose";
import { BranchOptions } from "./Explore";
import type { Confirmation, Request } from "./useAppointments";
import "../styles/flow.css";

export type Start = {
  org: Organization;
  day: string;
  branch?: Branch;
  service?: string;
};
type Props = {
  start: Start;
  preview: boolean;
  bookings: Visit[];
  confirm: (request: Request) => Confirmation;
  onClose: () => void;
  onPreview: () => void;
};

function Progress({ index, preview }: { index: number; preview: boolean }) {
  const steps = preview
    ? ["Branch", "Schedule"]
    : ["Branch", "Schedule", "Review"];
  return (
    <ol className="flow-progress" aria-label="Booking steps">
      {steps.map((label, i) => (
        <li
          key={label}
          aria-current={index === i ? "step" : undefined}
          className={i < index ? "passed" : ""}
        >
          <span>{i < index ? <Check /> : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function BookingFlow({
  start,
  bookings,
  confirm,
  preview,
  onClose,
  onPreview,
}: Props) {
  const { org } = start;
  const [branch, setBranch] = useState(start.branch);
  const [day, setDay] = useState(start.day);
  const [time, setTime] = useState("");
  const [service, setService] = useState(start.service ?? services[org.id][0]);
  const [review, setReview] = useState(false);
  const [result, setResult] = useState<Confirmation>();
  const ticket = result && "ticket" in result ? result.ticket : undefined;
  const schedule = branch && branchInfo(org, branch, day, bookings);
  const available = schedule?.slots.some(
    (slot) => slot.time === time && !slot.unavailable,
  );
  const index = !branch ? 0 : review ? 2 : 1;
  const title = ticket
    ? "Booking confirmed"
    : index === 0
      ? org.name
      : index === 1
        ? "Choose a time"
        : "Review booking";
  const formatted = day
    ? new Date(day + "T12:00:00").toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";
  function chooseBranch(branch: Branch) {
    setBranch(branch);
    setDay(start.day);
    setTime("");
    setResult(undefined);
  }
  function finish() {
    if (!branch || ticket) return;
    const response = confirm({
      organizationId: org.id,
      branchId: branch.id,
      service,
      day,
      time,
    });
    if ("error" in response) {
      setReview(false);
      setTime("");
    } else if (preview) {
      onPreview();
      return;
    }
    setResult(response);
  }
  const summary = branch && (
    <div className="flow-summary">
      <div className="row">
        <OrganizationMark id={org.id} />
        <div>
          <h3>{org.name}</h3>
          <small>{service}</small>
        </div>
      </div>
      <div>
        <MapPin />
        <span>
          {branch.name}
          <small>{branch.address}</small>
        </span>
      </div>
      <div>
        <CalendarDays />
        <span>{formatted}</span>
      </div>
      <div>
        <Clock3 />
        <span>{time}</span>
      </div>
      {!ticket && (
        <div>
          <UserRound />
          <span>Ali Torres</span>
        </div>
      )}
    </div>
  );
  return (
    <Modal title={title} open onClose={onClose}>
      <div className="booking-flow">
        {ticket ? (
          <>
            <div className="receipt" role="status">
              <div>
                <span>Queue number</span>
                <strong>{ticket.id}</strong>
              </div>
              <PiliPose pose="done" />
            </div>
            {summary}
            <small>
              {result && "persistent" in result && result.persistent
                ? "Saved in this browser."
                : "Browser storage is unavailable. This ticket lasts until you reload."}{" "}
              This demo did not contact the branch.
            </small>
            <div className="flow-actions">
              <Button variant="secondary" onClick={onClose}>
                Done
              </Button>
              <Button
                onClick={() => {
                  onClose();
                  location.hash = "#bookings";
                }}
              >
                View my bookings <ArrowRight />
              </Button>
            </div>
          </>
        ) : (
          <>
            <Progress index={index} preview={preview} />
            {!branch || !schedule ? (
              <BranchOptions
                org={org}
                day={start.day}
                bookings={bookings}
                onSelect={chooseBranch}
              />
            ) : review ? (
              <>
                {summary}
                <small>
                  Confirm to add this sample appointment to My bookings. No
                  reservation will be sent to the branch.
                </small>
                <div className="flow-actions">
                  <Button variant="secondary" onClick={() => setReview(false)}>
                    <Pencil />
                    Edit
                  </Button>
                  <Button onClick={finish}>
                    <TicketCheck />
                    Confirm booking
                  </Button>
                </div>
              </>
            ) : (
              <form
                className="flow-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!available) return;
                  if (preview) finish();
                  else setReview(true);
                }}
              >
                <div className="flow-branch">
                  <button
                    type="button"
                    onClick={() => {
                      setBranch(undefined);
                      setTime("");
                      setResult(undefined);
                    }}
                  >
                    <ArrowLeft />
                    {org.name} · {branch.name}
                  </button>
                  <span>
                    <MapPin />
                    {branch.address}
                  </span>
                  <span>
                    <Clock3 />
                    {schedule.hours}
                  </span>
                </div>
                <div className="flow-fields">
                  <Select
                    label="Service"
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                  >
                    {services[org.id].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </Select>
                  <DatePicker
                    label="Appointment date"
                    required
                    min={firstDay}
                    max="9999-12-31"
                    value={day}
                    onChange={(e) => {
                      setDay(e.target.value);
                      setTime("");
                      setResult(undefined);
                    }}
                  />
                </div>
                {result && "error" in result && (
                  <p className="invalid-text" role="alert">
                    {result.error}
                  </p>
                )}
                {schedule.count ? (
                  <TimeSlotPicker
                    slots={schedule.slots}
                    value={time}
                    onChange={(value) => {
                      setTime(value);
                      setResult(undefined);
                    }}
                  />
                ) : (
                  <p role="status">
                    {schedule.state}. Select another date to see times.
                  </p>
                )}
                <small>
                  Sample times only. Unavailable times are crossed out.
                </small>
                <Button type="submit" disabled={!available}>
                  {preview ? "Preview ticket" : "Review booking"}
                  <ArrowRight />
                </Button>
              </form>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
