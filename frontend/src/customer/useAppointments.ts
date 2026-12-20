import { useEffect, useState } from "react";
import { branchInfo, services } from "../demo/directory";
import { chronological, queueKey, traffic } from "../demo/queue";
import {
  exampleBooking,
  organizations,
  pastBookings,
  sampleVisit,
  type Visit,
} from "../demo/fixtures";

const storageKey = "pila-demo-appointments-v1";
export type Request = Pick<
  Visit,
  "organizationId" | "branchId" | "day" | "time"
> & { service: string };
type State = { bookings: Visit[]; persistent: boolean };
export type Confirmation =
  { ticket: Visit; persistent: boolean } | { error: string };

const initial = [exampleBooking, ...traffic];
function outcomeKey(item: Visit) {
  return queueKey(item) + "/" + item.id;
}

export function sameTicket(a: Visit, b: Visit) {
  return (
    a.id === b.id &&
    a.day === b.day &&
    a.time === b.time &&
    a.organizationId === b.organizationId &&
    a.branchId === b.branchId &&
    a.service === b.service
  );
}

// Validate against the same fixtures when restoring tickets and committing a draft.
function makeTicket(request: Request, bookings: Visit[]) {
  const { day, time, service, organizationId, branchId } = request;
  const org = organizations.find((item) => item.id === organizationId);
  const branch = org?.branches.find((item) => item.id === branchId);
  if (!org || !branch || !services[organizationId]?.includes(service)) return;
  const schedule = branchInfo(org, branch, day, bookings);
  if (!schedule.slots.some((slot) => slot.time === time && !slot.unavailable))
    return;
  return sampleVisit({
    day,
    time,
    service,
    organizationId,
    branchId,
    organization: org.name,
    branch: branch.name,
    status: "Booked",
    id:
      "P-" +
      String(bookings.filter((item) => !item.guest).length).padStart(3, "0"),
  });
}

function read(): State {
  const bookings = [...initial];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    // Step 7 stored a plain request array. Keep it readable until the next write.
    const data = Array.isArray(saved)
      ? { requests: saved }
      : saved && typeof saved === "object" && "requests" in saved
        ? saved
        : null;
    if (data && Array.isArray(data.requests)) {
      // Restore the sample queue first. A cancelled guest may have freed
      // a slot that was subsequently booked by the customer.
      if (
        "outcomes" in data &&
        data.outcomes &&
        typeof data.outcomes === "object"
      ) {
        const outcomes = data.outcomes as Record<string, unknown>;
        initial.forEach((item, index) => {
          const status = outcomes[outcomeKey(item)];
          if (status === "Done" || status === "Cancelled")
            bookings[index] = { ...item, status };
        });
      }
      if ("sampleCancelled" in data && data.sampleCancelled === true)
        bookings[0] = { ...exampleBooking, status: "Cancelled" };
      for (const request of data.requests) {
        if (!request || typeof request.day !== "string") continue;
        const ticket = makeTicket(request, bookings);
        if (ticket) {
          if (request.cancelled === true) ticket.status = "Cancelled";
          else if (request.done === true) ticket.status = "Done";
          bookings.push(ticket);
        }
      }
    }
    return { bookings, persistent: true };
  } catch {
    return { bookings, persistent: false };
  }
}

function save(bookings: Visit[]) {
  const outcomes = Object.fromEntries(
    bookings
      .slice(0, initial.length)
      .filter((item) => item.status !== "Booked")
      .map((item) => [outcomeKey(item), item.status]),
  );
  const requests = bookings
    .slice(initial.length)
    .map(({ day, time, organizationId, branchId, service, status }) => ({
      day,
      time,
      organizationId,
      branchId,
      service,
      cancelled: status === "Cancelled",
      done: status === "Done",
    }));
  try {
    if (requests.length || Object.keys(outcomes).length)
      localStorage.setItem(storageKey, JSON.stringify({ outcomes, requests }));
    else localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

export function useAppointments(preview: boolean) {
  const [state, setState] = useState<State>(() =>
    preview ? { bookings: [exampleBooking], persistent: false } : read(),
  );
  useEffect(() => {
    if (!state.persistent) return;
    function refresh(event: StorageEvent) {
      if (event.key === null || event.key === storageKey) setState(read());
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [state.persistent]);

  function confirm(request: Request): Confirmation {
    const latest = state.persistent ? read() : state;
    const current = latest.persistent ? latest.bookings : state.bookings;
    const ticket = makeTicket(request, current);
    if (!ticket) {
      if (latest.persistent) setState(latest);
      return { error: "That time is no longer available. Pick another time." };
    }
    if (preview) {
      const sample = { ...ticket, id: "B-012" };
      setState({ bookings: [exampleBooking, sample], persistent: false });
      return { ticket: sample, persistent: false };
    }
    const bookings = [...current, ticket];
    const persistent = save(bookings);
    setState({ bookings, persistent });
    return { ticket, persistent };
  }
  function finish(target: Visit, status: "Cancelled" | "Done"): Confirmation {
    const latest = state.persistent ? read() : state;
    const current = latest.persistent ? latest.bookings : state.bookings;
    const index = current.findIndex(
      (item) => item.status === "Booked" && sameTicket(item, target),
    );
    if (preview || index < 0) {
      if (latest.persistent) setState(latest);
      return { error: "This booking is no longer active." };
    }
    const bookings = [...current];
    const ticket: Visit = { ...current[index], status };
    bookings[index] = ticket;
    const persistent = save(bookings);
    setState({ bookings, persistent });
    return { ticket, persistent };
  }
  function reset() {
    const bookings = preview ? [exampleBooking] : initial;
    if (!preview && !save(bookings) && state.persistent) return false;
    setState({ bookings, persistent: state.persistent });
    return true;
  }
  const personal = state.bookings.filter((item) => !item.guest);
  return {
    upcoming: preview
      ? state.bookings.slice(-1)
      : personal.filter((item) => item.status === "Booked").sort(chronological),
    history: [
      ...pastBookings,
      ...personal.filter((item) => item.status !== "Booked"),
    ].sort((a, b) => chronological(b, a)),
    bookings: preview ? [exampleBooking] : state.bookings,
    hasAdded:
      personal.length > 1 ||
      state.bookings.some((item) => item.status !== "Booked"),
    confirm,
    cancel: (target: Visit) => finish(target, "Cancelled"),
    complete: (target: Visit) => finish(target, "Done"),
    reset,
  };
}

export type Appointments = ReturnType<typeof useAppointments>;
