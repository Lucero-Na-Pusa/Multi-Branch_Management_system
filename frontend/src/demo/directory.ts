import type { Branch, Organization, Slot } from "../components/booking";
import { organizations, exampleBooking, type Visit } from "./fixtures";

export const firstDay = exampleBooking.day;

// Fixture hours and start times only, independent of the future booking API.
type Schedule = {
  city: string;
  days: "Mon–Fri" | "Mon–Sat" | "Tue–Sun" | "Daily";
  open: number;
  close: number;
  starts: number[];
  fullOn?: string;
};

const schedules: Record<string, Schedule> = {
  "smile/makati": {
    city: "Makati",
    days: "Mon–Sat",
    open: 9,
    close: 17,
    starts: [9, 9.5, 10, 10.5, 13, 14, 15],
  },
  "smile/bgc": {
    city: "Taguig",
    days: "Mon–Fri",
    open: 10,
    close: 18,
    starts: [10, 11, 13, 14, 16],
    fullOn: firstDay,
  },
  "cuts/qc": {
    city: "Quezon City",
    days: "Daily",
    open: 9,
    close: 19,
    starts: [9, 9.5, 10, 11.5, 14, 15, 17],
  },
  "cuts/pasig": {
    city: "Pasig",
    days: "Daily",
    open: 10,
    close: 20,
    starts: [10, 11, 12, 14, 16, 17, 18],
  },
  "campus/manila": {
    city: "Manila",
    days: "Mon–Fri",
    open: 8,
    close: 16,
    starts: [8, 9, 10, 11, 13, 14],
    fullOn: firstDay,
  },
  "fix/makati": {
    city: "Makati",
    days: "Mon–Sat",
    open: 9,
    close: 18,
    starts: [9, 10, 11, 13, 14, 15, 17],
  },
  "city/pasig": {
    city: "Pasig",
    days: "Mon–Fri",
    open: 8,
    close: 17,
    starts: [8, 9, 10, 11, 13, 14, 15, 16],
  },
  "well/bgc": {
    city: "Taguig",
    days: "Tue–Sun",
    open: 8,
    close: 18,
    starts: [8, 9, 10, 11, 13, 14, 15, 16, 17],
  },
};
export const services: Record<string, string[]> = {
  smile: ["Dental cleaning", "Checkup", "Dentist consultation"],
  cuts: ["Haircut", "Barber consultation", "Styling"],
  campus: ["Enrollment", "Student records", "Registrar appointment"],
  fix: ["Device repair", "Phone diagnostics", "Laptop repair"],
  city: ["Permits", "Certificates"],
  well: ["Consultation", "Medical checkup"],
};
export const cities = [
  ...new Set(Object.values(schedules).map((s) => s.city)),
].sort();
export const categories = [
  ...new Set(organizations.map((o) => o.category)),
].sort();

function timeLabel(hour: number) {
  return (
    (Math.floor(hour) % 12 || 12) +
    (hour % 1 ? ":30" : ":00") +
    (hour < 12 ? " AM" : " PM")
  );
}
function scheduleFor(org: Organization, branch: Branch) {
  return schedules[org.id + "/" + branch.id];
}

export function branchInfo(
  org: Organization,
  branch: Branch,
  day: string,
  bookings: readonly Visit[] = [exampleBooking],
) {
  const schedule = scheduleFor(org, branch);
  const date = new Date(day + "T12:00:00");
  if (!schedule)
    return {
      hours: "Hours unavailable",
      city: branch.name,
      state: "Unknown",
      slots: [] as Slot[],
      count: 0,
    };
  const { city, days, open, close, starts, fullOn } = schedule;
  const hours = days + " · " + timeLabel(open) + " – " + timeLabel(close);
  const weekday = date.getDay();
  const closed =
    (days === "Mon–Fri" && (weekday === 0 || weekday === 6)) ||
    (days === "Mon–Sat" && weekday === 0) ||
    (days === "Tue–Sun" && weekday === 1);
  const invalid =
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    day < firstDay ||
    !Number.isFinite(date.getTime());
  // One customer cannot start two appointments at the same time.
  const taken = new Set<string>();
  const released = new Set<string>();
  for (const visit of bookings) {
    if (visit.day !== day) continue;
    if (!visit.guest && visit.status !== "Cancelled") taken.add(visit.time);
    if (
      visit.guest &&
      visit.status === "Cancelled" &&
      visit.organizationId === org.id &&
      visit.branchId === branch.id
    )
      released.add(visit.time);
  }
  const slots =
    closed || invalid
      ? []
      : starts.map((hour, i) => ({
          time: timeLabel(hour),
          unavailable:
            ((fullOn === day || (i + date.getDate()) % 3 === 1) &&
              !released.has(timeLabel(hour))) ||
            taken.has(timeLabel(hour)),
        }));
  const count = slots.filter((slot) => !slot.unavailable).length;
  const state = invalid
    ? "Choose a date"
    : closed
      ? "Closed"
      : count
        ? "Available"
        : "Fully booked";
  return { hours, city, state, slots, count };
}

export type Filters = {
  query: string;
  category: string;
  city: string;
  day: string;
  availableOnly: boolean;
};
export const defaultFilters: Filters = {
  query: "",
  category: "",
  city: "",
  day: firstDay,
  availableOnly: false,
};

export function searchDirectory(
  { query, category, city, day, availableOnly }: Filters,
  bookings?: readonly Visit[],
) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return organizations.flatMap((org) => {
    if (category && category !== org.category) return [];
    const branches = org.branches.filter((branch) => {
      const location = scheduleFor(org, branch)?.city;
      if (city && location !== city) return false;
      if (availableOnly && !branchInfo(org, branch, day, bookings).count)
        return false;
      const text = [
        org.name,
        org.category,
        ...(services[org.id] ?? []),
        branch.name,
        branch.address,
        location,
      ]
        .join(" ")
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    });
    return branches.length ? [{ ...org, branches }] : [];
  });
}
