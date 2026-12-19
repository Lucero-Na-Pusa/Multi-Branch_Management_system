export type DirectoryBranch = {
  id: string;
  name: string;
  address: string;
  organization: { id: string; name: string };
  operatingHours: { weekday: string; opensAt: string; closesAt: string }[];
  services: {
    branchServiceId: string;
    name: string;
    durationMinutes: number;
  }[];
};

const string = (item: unknown) =>
  typeof item === "string" && item.trim().length > 0;

const weekdays = new Set([
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
]);
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function isBranch(value: unknown): value is DirectoryBranch {
  if (!value || typeof value !== "object") return false;
  const branch = value as Partial<DirectoryBranch>;
  return (
    string(branch.id) &&
    string(branch.name) &&
    string(branch.address) &&
    string(branch.organization?.id) &&
    string(branch.organization?.name) &&
    Array.isArray(branch.operatingHours) &&
    branch.operatingHours.every(
      (h) =>
        weekdays.has(h?.weekday) &&
        string(h.opensAt) &&
        time.test(h.opensAt) &&
        string(h.closesAt) &&
        time.test(h.closesAt),
    ) &&
    Array.isArray(branch.services) &&
    branch.services.every(
      (s) =>
        string(s?.branchServiceId) &&
        string(s.name) &&
        Number.isInteger(s.durationMinutes) &&
        s.durationMinutes > 0,
    )
  );
}

export function isDirectory(value: unknown): value is DirectoryBranch[] {
  return Array.isArray(value) && value.every(isBranch);
}
