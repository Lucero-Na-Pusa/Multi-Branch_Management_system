export const WEEKDAYS = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  MONDAY: "Monday",
  TUESDAY: "Tuesday",
  WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday",
  FRIDAY: "Friday",
  SATURDAY: "Saturday",
  SUNDAY: "Sunday",
};

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  MONDAY: "Mon",
  TUESDAY: "Tue",
  WEDNESDAY: "Wed",
  THURSDAY: "Thu",
  FRIDAY: "Fri",
  SATURDAY: "Sat",
  SUNDAY: "Sun",
};

export type AdminOrganization = {
  id: string;
  name: string;
  category: string;
  description: string;
  createdAt: string;
};

export type AdminBranch = {
  id: string;
  organizationId: string;
  name: string;
  address: string;
  city: string;
  contactNumber: string;
  nextQueueNumber: number;
  createdAt: string;
};

export type OperatingHour = {
  id: string;
  branchId: string;
  weekday: Weekday;
  opensAt: string;
  closesAt: string;
};

export type OrgService = {
  id: string;
  organizationId: string;
  name: string;
  description: string;
};

export type BranchServiceItem = {
  id: string;
  branchId: string;
  serviceId: string;
  price: number;
  durationMinutes: number;
  isActive: boolean;
};

export type AccountRole = "ADMIN" | "STAFF" | "CUSTOMER";
export type OrgRole = "ADMIN" | "STAFF";

export type OrganizationMembership = {
  id: string;
  organizationId: string;
  userId: string;
  role: OrgRole;
};

export type BranchStaffAssignment = {
  id: string;
  branchId: string;
  userId: string;
  assignedAt: string;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  createdAt: string;
};

export type ActivityEvent = {
  id: string;
  kind: "organization" | "branch" | "service" | "hours" | "user" | "staff";
  title: string;
  detail: string;
  timestamp: string;
  organizationId?: string;
};

export type WeeklyVolume = {
  day: string;
  bookings: number;
  completed: number;
};

export type AdminDataset = {
  organizations: AdminOrganization[];
  branches: AdminBranch[];
  operatingHours: OperatingHour[];
  services: OrgService[];
  branchServices: BranchServiceItem[];
  users: AdminUser[];
  memberships: OrganizationMembership[];
  staffAssignments: BranchStaffAssignment[];
  activity: ActivityEvent[];
};

export type ViewMode = "normal" | "loading" | "error";

export type MutationResult<T = void> =
  | ({ ok: true; persistent: boolean } & (T extends void
      ? object
      : { data: T }))
  | { error: string; field?: string };
