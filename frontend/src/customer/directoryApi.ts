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

const string = (item: unknown) => typeof item === "string" && item.length > 0;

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
      (h) => string(h?.weekday) && string(h.opensAt) && string(h.closesAt),
    ) &&
    Array.isArray(branch.services) &&
    branch.services.every(
      (s) =>
        string(s?.branchServiceId) &&
        string(s.name) &&
        Number.isInteger(s.durationMinutes),
    )
  );
}

export async function fetchDirectory(
  signal: AbortSignal,
): Promise<DirectoryBranch[]> {
  const response = await fetch("/api/directory", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Directory unavailable");
  const data = await response.json();
  if (!Array.isArray(data?.branches) || !data.branches.every(isBranch))
    throw new Error("Invalid directory response");
  return data.branches;
}
