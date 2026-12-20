import type {
  Booking,
  Organization,
  QueueEntry,
  Slot,
} from "../components/booking";

export const organizations: Organization[] = [
  {
    id: "smile",
    name: "Smile Studio",
    category: "Dental care",
    branches: [
      { id: "makati", name: "Makati Branch", address: "Ayala Avenue, Makati" },
      { id: "bgc", name: "BGC Branch", address: "High Street, Taguig" },
    ],
  },
  {
    id: "cuts",
    name: "Common Cuts",
    category: "Salon",
    branches: [
      {
        id: "qc",
        name: "Quezon City Branch",
        address: "Maginhawa Street, Quezon City",
      },
      { id: "pasig", name: "Pasig Branch", address: "Kapitolyo, Pasig" },
    ],
  },
  {
    id: "campus",
    name: "Campus Services",
    category: "Education",
    branches: [
      { id: "manila", name: "Manila Branch", address: "Taft Avenue, Manila" },
    ],
  },
  {
    id: "fix",
    name: "QuickFix",
    category: "Repairs",
    branches: [
      {
        id: "makati",
        name: "Makati Branch",
        address: "Legazpi Street, Makati",
      },
    ],
  },
  {
    id: "city",
    name: "City Desk",
    category: "Public services",
    branches: [
      { id: "pasig", name: "Pasig Branch", address: "Ortigas Center, Pasig" },
    ],
  },
  {
    id: "well",
    name: "Wellpoint Clinic",
    category: "Healthcare",
    branches: [
      { id: "bgc", name: "BGC Branch", address: "5th Avenue, Taguig" },
    ],
  },
];
export type Visit = Booking & {
  organizationId: string;
  branchId: string;
  day: string;
  // Other customers in the demo have a name. Personal tickets omit it.
  guest?: string;
};

// Keep the branch-local calendar day separate from its presentation.
export function sampleVisit(record: Omit<Visit, "date">): Visit {
  const date = new Date(record.day + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return { ...record, date };
}

export const exampleBooking = sampleVisit({
  id: "A-024",
  service: "Dental cleaning",
  organizationId: "smile",
  branchId: "makati",
  organization: "Smile Studio",
  branch: "Makati Branch",
  day: "2026-12-21",
  time: "10:30 AM",
  status: "Booked",
});
export const pastBookings: Visit[] = [
  sampleVisit({
    id: "C-009",
    organizationId: "cuts",
    branchId: "pasig",
    organization: "Common Cuts",
    branch: "Pasig Branch",
    day: "2026-12-10",
    time: "3:00 PM",
    status: "Done",
  }),
  sampleVisit({
    id: "B-016",
    organizationId: "campus",
    branchId: "manila",
    organization: "Campus Services",
    branch: "Manila Branch",
    day: "2026-11-24",
    time: "1:30 PM",
    status: "Done",
  }),
  sampleVisit({
    id: "A-018",
    organizationId: "smile",
    branchId: "bgc",
    organization: "Smile Studio",
    branch: "BGC Branch",
    day: "2026-11-09",
    time: "9:00 AM",
    status: "Cancelled",
  }),
];
export const queue: QueueEntry[] = [
  { id: "A-022", customer: "Lara Reyes", time: "9:30 AM", status: "Done" },
  {
    id: "A-023",
    customer: "Nico Santos",
    time: "10:00 AM",
    status: "Cancelled",
  },
  { id: "A-024", customer: "Ali Torres", time: "10:30 AM", status: "Booked" },
  { id: "A-025", customer: "Mia Cruz", time: "11:00 AM", status: "Booked" },
  { id: "A-026", customer: "Felix Lim", time: "11:30 AM", status: "Booked" },
  { id: "A-027", customer: "Sen Reyes", time: "12:00 PM", status: "Booked" },
];
export const slots: Slot[] = [
  "9:00 AM",
  "9:30 AM",
  "10:00 AM",
  "10:30 AM",
  "11:00 AM",
  "11:30 AM",
].map((time, i) => ({ time, unavailable: i === 1 || i === 4 }));
