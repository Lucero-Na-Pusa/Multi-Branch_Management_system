import { branchInfo, firstDay, services } from "./directory";
import { organizations, sampleVisit, type Visit } from "./fixtures";

export function startMinutes(time: string) {
  if (time === "Walk-in") return -1;
  const [clock, period] = time.split(" ");
  const [hour, minute] = clock.split(":").map(Number);
  return ((hour % 12) + (period === "PM" ? 12 : 0)) * 60 + minute;
}

export function chronological(a: Visit, b: Visit) {
  return (
    a.day.localeCompare(b.day) || startMinutes(a.time) - startMinutes(b.time)
  );
}

export function queueKey(
  ticket: Pick<Visit, "organizationId" | "branchId" | "day">,
) {
  return [ticket.organizationId, ticket.branchId, ticket.day].join("/");
}

export function queueFor(key: string, bookings: Visit[]) {
  return bookings.filter((item) => queueKey(item) === key).sort(chronological);
}

// Give the walk-in and occupied slots from the customer tracker stable identities.
const names = [
  "Lara Reyes",
  "Nico Santos",
  "Mia Cruz",
  "Felix Lim",
  "Bea Ramos",
  "Sen Reyes",
  "Jo Tan",
  "Ivy Torres",
  "Leo Garcia",
  "Luis Flores",
];
export const traffic = organizations.flatMap((org, index) =>
  org.branches.flatMap((branch) => {
    const { slots } = branchInfo(org, branch, firstDay, []);
    if (!slots.length) return [];
    const options = services[org.id];
    function guest(id: string, time: string, i: number) {
      return sampleVisit({
        id,
        time,
        day: firstDay,
        status: "Booked",
        guest: names[(index + i) % names.length],
        service: options[i % options.length],
        organizationId: org.id,
        organization: org.name,
        branchId: branch.id,
        branch: branch.name,
      });
    }
    return [
      guest("W-001", "Walk-in", 0),
      ...slots.flatMap((slot, i) =>
        slot.unavailable
          ? [guest("Q-" + String(i + 1).padStart(3, "0"), slot.time, i + 1)]
          : [],
      ),
    ];
  }),
);
