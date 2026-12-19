import { useEffect, useState } from "react";
import { createInitialAdminData } from "./seed";
import {
  WEEKDAYS,
  type AccountRole,
  type ActivityEvent,
  type AdminDataset,
  type MutationResult,
  type OrgRole,
  type Weekday,
} from "./types";

export const adminStorageKey = "pila-demo-admin-v1";

type StoreState = {
  data: AdminDataset;
  persistent: boolean;
  hasChanges: boolean;
};

function makeId(prefix: string) {
  return (
    prefix +
    "-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 6)
  );
}

function slug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function todayIso() {
  return "2026-12-19";
}

function nowLabel() {
  return "Just now";
}

function timeMinutes(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

function isValidDataset(value: unknown): value is AdminDataset {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    Array.isArray(candidate.organizations) &&
    Array.isArray(candidate.branches) &&
    Array.isArray(candidate.operatingHours) &&
    Array.isArray(candidate.services) &&
    Array.isArray(candidate.branchServices) &&
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.memberships) &&
    Array.isArray(candidate.staffAssignments) &&
    Array.isArray(candidate.activity)
  );
}

function readStore(): StoreState {
  const fallback = createInitialAdminData();
  try {
    const raw = localStorage.getItem(adminStorageKey);
    if (!raw) return { data: fallback, persistent: true, hasChanges: false };
    const parsed: unknown = JSON.parse(raw);
    if (isValidDataset(parsed))
      return { data: parsed, persistent: true, hasChanges: true };
    return { data: fallback, persistent: true, hasChanges: false };
  } catch {
    return { data: fallback, persistent: false, hasChanges: false };
  }
}

function writeStore(data: AdminDataset): boolean {
  try {
    localStorage.setItem(adminStorageKey, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function clearStore(): boolean {
  try {
    localStorage.removeItem(adminStorageKey);
    return true;
  } catch {
    return false;
  }
}

function prependActivity(
  existing: ActivityEvent[],
  event: Omit<ActivityEvent, "id" | "timestamp">,
): ActivityEvent[] {
  return [
    { ...event, id: makeId("act"), timestamp: nowLabel() },
    ...existing,
  ].slice(0, 20);
}

export function useAdminStore() {
  const [state, setState] = useState<StoreState>(() => readStore());

  useEffect(() => {
    if (!state.persistent) return;
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === adminStorageKey) {
        setState(readStore());
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [state.persistent]);

  function commit(next: AdminDataset): boolean {
    const persistent = writeStore(next);
    setState({ data: next, persistent, hasChanges: true });
    return persistent;
  }

  function latestData() {
    const latest = state.persistent ? readStore() : state;
    return latest.persistent ? latest.data : state.data;
  }

  function createOrganization(input: {
    name: string;
    category: string;
    description: string;
  }): MutationResult<{ id: string }> {
    const current = latestData();
    const name = input.name.trim();
    const category = input.category.trim();
    const description = input.description.trim();
    if (!name) return { error: "Enter an organization name.", field: "name" };
    if (!category) return { error: "Select a category.", field: "category" };
    if (
      current.organizations.some(
        (org) => org.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return {
        error: "An organization with this name already exists.",
        field: "name",
      };
    }
    let id = slug(name) || makeId("org");
    if (current.organizations.some((org) => org.id === id)) {
      id = makeId(id);
    }
    const next: AdminDataset = {
      ...current,
      organizations: [
        ...current.organizations,
        { id, name, category, description, createdAt: todayIso() },
      ],
      activity: prependActivity(current.activity, {
        kind: "organization",
        title: `Created organization ${name}`,
        detail: `${category} added to directory`,
        organizationId: id,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent, data: { id } };
  }

  function updateOrganization(
    id: string,
    input: { name: string; category: string; description: string },
  ): MutationResult {
    const current = latestData();
    const existing = current.organizations.find((org) => org.id === id);
    if (!existing) return { error: "Organization not found." };
    const name = input.name.trim();
    const category = input.category.trim();
    const description = input.description.trim();
    if (!name) return { error: "Enter an organization name.", field: "name" };
    if (!category) return { error: "Select a category.", field: "category" };
    if (
      current.organizations.some(
        (org) => org.id !== id && org.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return {
        error: "An organization with this name already exists.",
        field: "name",
      };
    }
    const next: AdminDataset = {
      ...current,
      organizations: current.organizations.map((org) =>
        org.id === id ? { ...org, name, category, description } : org,
      ),
      activity: prependActivity(current.activity, {
        kind: "organization",
        title: `Updated organization ${name}`,
        detail: `Category: ${category}`,
        organizationId: id,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function deleteOrganization(id: string): MutationResult {
    const current = latestData();
    const existing = current.organizations.find((org) => org.id === id);
    if (!existing) return { error: "Organization not found." };
    const removedBranches = new Set(
      current.branches
        .filter((branch) => branch.organizationId === id)
        .map((branch) => branch.id),
    );
    const removedServices = new Set(
      current.services
        .filter((service) => service.organizationId === id)
        .map((service) => service.id),
    );
    const next: AdminDataset = {
      ...current,
      organizations: current.organizations.filter((org) => org.id !== id),
      branches: current.branches.filter(
        (branch) => branch.organizationId !== id,
      ),
      services: current.services.filter(
        (service) => service.organizationId !== id,
      ),
      operatingHours: current.operatingHours.filter(
        (hour) => !removedBranches.has(hour.branchId),
      ),
      branchServices: current.branchServices.filter(
        (bs) =>
          !removedBranches.has(bs.branchId) &&
          !removedServices.has(bs.serviceId),
      ),
      memberships: current.memberships.filter(
        (mem) => mem.organizationId !== id,
      ),
      staffAssignments: current.staffAssignments.filter(
        (sa) => !removedBranches.has(sa.branchId),
      ),
      activity: prependActivity(current.activity, {
        kind: "organization",
        title: `Deleted organization ${existing.name}`,
        detail: `Removed ${removedBranches.size} branches and ${removedServices.size} services`,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function createBranch(input: {
    organizationId: string;
    name: string;
    address: string;
    city: string;
    contactNumber: string;
    nextQueueNumber: number;
  }): MutationResult<{ id: string }> {
    const current = latestData();
    const org = current.organizations.find(
      (item) => item.id === input.organizationId,
    );
    if (!org)
      return { error: "Select an organization.", field: "organizationId" };
    const name = input.name.trim();
    const address = input.address.trim();
    const city = input.city.trim();
    const contactNumber = input.contactNumber.trim();
    const nextQueueNumber = input.nextQueueNumber;
    if (!name) return { error: "Enter a branch name.", field: "name" };
    if (!address) return { error: "Enter a street address.", field: "address" };
    if (!city) return { error: "Enter a city.", field: "city" };
    if (!Number.isSafeInteger(nextQueueNumber) || nextQueueNumber < 1) {
      return {
        error: "Queue number must be a whole number of 1 or higher.",
        field: "nextQueueNumber",
      };
    }
    if (
      current.branches.some(
        (b) =>
          b.organizationId === org.id &&
          b.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return {
        error: "This organization already has a branch with that name.",
        field: "name",
      };
    }
    const baseId = slug(org.id + "-" + name) || makeId("branch");
    const id = current.branches.some((b) => b.id === baseId)
      ? makeId(baseId)
      : baseId;
    const next: AdminDataset = {
      ...current,
      branches: [
        ...current.branches,
        {
          id,
          organizationId: org.id,
          name,
          address,
          city,
          contactNumber,
          nextQueueNumber,
          createdAt: todayIso(),
        },
      ],
      activity: prependActivity(current.activity, {
        kind: "branch",
        title: `Added branch ${name}`,
        detail: `${org.name} · ${city}`,
        organizationId: org.id,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent, data: { id } };
  }

  function updateBranch(
    id: string,
    input: {
      organizationId: string;
      name: string;
      address: string;
      city: string;
      contactNumber: string;
      nextQueueNumber: number;
    },
  ): MutationResult {
    const current = latestData();
    const existing = current.branches.find((b) => b.id === id);
    if (!existing) return { error: "Branch not found." };
    const org = current.organizations.find(
      (item) => item.id === input.organizationId,
    );
    if (!org)
      return { error: "Select an organization.", field: "organizationId" };
    const name = input.name.trim();
    const address = input.address.trim();
    const city = input.city.trim();
    const contactNumber = input.contactNumber.trim();
    const nextQueueNumber = input.nextQueueNumber;
    if (!name) return { error: "Enter a branch name.", field: "name" };
    if (!address) return { error: "Enter a street address.", field: "address" };
    if (!city) return { error: "Enter a city.", field: "city" };
    if (!Number.isSafeInteger(nextQueueNumber) || nextQueueNumber < 1) {
      return {
        error: "Queue number must be a whole number of 1 or higher.",
        field: "nextQueueNumber",
      };
    }
    if (
      current.branches.some(
        (b) =>
          b.id !== id &&
          b.organizationId === org.id &&
          b.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return {
        error: "This organization already has a branch with that name.",
        field: "name",
      };
    }
    const orgChanged = existing.organizationId !== org.id;
    const next: AdminDataset = {
      ...current,
      branches: current.branches.map((b) =>
        b.id === id
          ? {
              ...b,
              organizationId: org.id,
              name,
              address,
              city,
              contactNumber,
              nextQueueNumber,
            }
          : b,
      ),
      branchServices: orgChanged
        ? current.branchServices.filter((bs) => bs.branchId !== id)
        : current.branchServices,
      staffAssignments: orgChanged
        ? current.staffAssignments.filter((sa) => sa.branchId !== id)
        : current.staffAssignments,
      activity: prependActivity(current.activity, {
        kind: "branch",
        title: `Updated branch ${name}`,
        detail: `${org.name} · ${city}`,
        organizationId: org.id,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function deleteBranch(id: string): MutationResult {
    const current = latestData();
    const existing = current.branches.find((b) => b.id === id);
    if (!existing) return { error: "Branch not found." };
    const org = current.organizations.find(
      (o) => o.id === existing.organizationId,
    );
    const next: AdminDataset = {
      ...current,
      branches: current.branches.filter((b) => b.id !== id),
      operatingHours: current.operatingHours.filter((oh) => oh.branchId !== id),
      branchServices: current.branchServices.filter((bs) => bs.branchId !== id),
      staffAssignments: current.staffAssignments.filter(
        (sa) => sa.branchId !== id,
      ),
      activity: prependActivity(current.activity, {
        kind: "branch",
        title: `Deleted branch ${existing.name}`,
        detail: org ? `${org.name} · ${existing.city}` : existing.city,
        organizationId: existing.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function createService(input: {
    organizationId: string;
    name: string;
    description: string;
  }): MutationResult<{ id: string }> {
    const current = latestData();
    const org = current.organizations.find(
      (o) => o.id === input.organizationId,
    );
    if (!org)
      return { error: "Select an organization.", field: "organizationId" };
    const name = input.name.trim();
    const description = input.description.trim();
    if (!name) return { error: "Enter a service name.", field: "name" };
    if (
      current.services.some(
        (s) =>
          s.organizationId === org.id &&
          s.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return {
        error: "This service already exists in the organization catalog.",
        field: "name",
      };
    }
    const id = makeId("srv");
    const next: AdminDataset = {
      ...current,
      services: [
        ...current.services,
        { id, organizationId: org.id, name, description },
      ],
      activity: prependActivity(current.activity, {
        kind: "service",
        title: `Created service ${name}`,
        detail: `${org.name} catalog`,
        organizationId: org.id,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent, data: { id } };
  }

  function updateService(
    id: string,
    input: { name: string; description: string },
  ): MutationResult {
    const current = latestData();
    const existing = current.services.find((s) => s.id === id);
    if (!existing) return { error: "Service not found." };
    const name = input.name.trim();
    const description = input.description.trim();
    if (!name) return { error: "Enter a service name.", field: "name" };
    if (
      current.services.some(
        (s) =>
          s.id !== id &&
          s.organizationId === existing.organizationId &&
          s.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      return {
        error: "This service already exists in the organization catalog.",
        field: "name",
      };
    }
    const next: AdminDataset = {
      ...current,
      services: current.services.map((s) =>
        s.id === id ? { ...s, name, description } : s,
      ),
      activity: prependActivity(current.activity, {
        kind: "service",
        title: `Updated service ${name}`,
        detail: "Catalog entry modified",
        organizationId: existing.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function deleteService(id: string): MutationResult {
    const current = latestData();
    const existing = current.services.find((s) => s.id === id);
    if (!existing) return { error: "Service not found." };
    const next: AdminDataset = {
      ...current,
      services: current.services.filter((s) => s.id !== id),
      branchServices: current.branchServices.filter(
        (bs) => bs.serviceId !== id,
      ),
      activity: prependActivity(current.activity, {
        kind: "service",
        title: `Deleted service ${existing.name}`,
        detail: "Removed from catalog and assigned branches",
        organizationId: existing.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function upsertBranchService(input: {
    branchId: string;
    serviceId: string;
    price: number;
    durationMinutes: number;
    isActive: boolean;
  }): MutationResult {
    const current = latestData();
    const branch = current.branches.find((b) => b.id === input.branchId);
    const service = current.services.find((s) => s.id === input.serviceId);
    if (!branch || !service)
      return { error: "Select a valid branch and service." };
    if (branch.organizationId !== service.organizationId) {
      return { error: "Service belongs to a different organization." };
    }
    if (!Number.isFinite(input.price) || input.price < 0) {
      return { error: "Price must be 0 or higher.", field: "price" };
    }
    const durationMinutes = input.durationMinutes;
    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 5 ||
      durationMinutes > 480
    ) {
      return {
        error: "Enter a whole number of minutes between 5 and 480.",
        field: "durationMinutes",
      };
    }
    const price = Math.round(input.price * 100) / 100;
    const existing = current.branchServices.find(
      (bs) => bs.branchId === branch.id && bs.serviceId === service.id,
    );
    const nextBranchServices = existing
      ? current.branchServices.map((bs) =>
          bs.id === existing.id
            ? { ...bs, price, durationMinutes, isActive: input.isActive }
            : bs,
        )
      : [
          ...current.branchServices,
          {
            id: makeId("bs"),
            branchId: branch.id,
            serviceId: service.id,
            price,
            durationMinutes,
            isActive: input.isActive,
          },
        ];
    const next: AdminDataset = {
      ...current,
      branchServices: nextBranchServices,
      activity: prependActivity(current.activity, {
        kind: "service",
        title: `${existing ? "Updated" : "Enabled"} ${service.name}`,
        detail: `${branch.name} · ${durationMinutes} mins`,
        organizationId: branch.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function toggleBranchService(id: string, isActive: boolean): MutationResult {
    const current = latestData();
    const existing = current.branchServices.find((bs) => bs.id === id);
    if (!existing) return { error: "Branch service not found." };
    const branch = current.branches.find((b) => b.id === existing.branchId);
    const service = current.services.find((s) => s.id === existing.serviceId);
    const next: AdminDataset = {
      ...current,
      branchServices: current.branchServices.map((bs) =>
        bs.id === id ? { ...bs, isActive } : bs,
      ),
      activity: prependActivity(current.activity, {
        kind: "service",
        title: `${isActive ? "Activated" : "Paused"} ${service?.name ?? "service"}`,
        detail: branch?.name ?? "Branch",
        organizationId: branch?.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function removeBranchService(id: string): MutationResult {
    const current = latestData();
    const existing = current.branchServices.find((bs) => bs.id === id);
    if (!existing) return { error: "Branch service not found." };
    const branch = current.branches.find((b) => b.id === existing.branchId);
    const service = current.services.find((s) => s.id === existing.serviceId);
    const next: AdminDataset = {
      ...current,
      branchServices: current.branchServices.filter((bs) => bs.id !== id),
      activity: prependActivity(current.activity, {
        kind: "service",
        title: `Removed ${service?.name ?? "service"} from branch`,
        detail: branch?.name ?? "Branch",
        organizationId: branch?.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function validateOperatingPeriod(
    current: AdminDataset,
    branchId: string,
    weekday: Weekday,
    opensAt: string,
    closesAt: string,
    excludeId?: string,
  ): { error: string; field?: string } | null {
    const openMin = timeMinutes(opensAt);
    const closeMin = timeMinutes(closesAt);
    if (openMin < 0)
      return { error: "Enter a valid opening time.", field: "opensAt" };
    if (closeMin < 0)
      return { error: "Enter a valid closing time.", field: "closesAt" };
    if (openMin >= closeMin) {
      return {
        error: "Closing time must be later than opening time.",
        field: "closesAt",
      };
    }
    const sameDay = current.operatingHours.filter(
      (oh) =>
        oh.branchId === branchId &&
        oh.weekday === weekday &&
        oh.id !== excludeId,
    );
    if (sameDay.some((oh) => oh.opensAt === opensAt)) {
      return {
        error: "Another period on this weekday already starts at that time.",
        field: "opensAt",
      };
    }
    if (
      sameDay.some((oh) => {
        const s = timeMinutes(oh.opensAt);
        const e = timeMinutes(oh.closesAt);
        return openMin < e && closeMin > s;
      })
    ) {
      return {
        error: "Operating hours cannot overlap an existing period on this day.",
        field: "opensAt",
      };
    }
    return null;
  }

  function addOperatingHour(input: {
    branchId: string;
    weekday: Weekday;
    opensAt: string;
    closesAt: string;
  }): MutationResult {
    const current = latestData();
    const branch = current.branches.find((b) => b.id === input.branchId);
    if (!branch) return { error: "Branch not found." };
    const invalid = validateOperatingPeriod(
      current,
      branch.id,
      input.weekday,
      input.opensAt,
      input.closesAt,
    );
    if (invalid) return invalid;
    const next: AdminDataset = {
      ...current,
      operatingHours: [
        ...current.operatingHours,
        {
          id: makeId("oh"),
          branchId: branch.id,
          weekday: input.weekday,
          opensAt: input.opensAt,
          closesAt: input.closesAt,
        },
      ],
      activity: prependActivity(current.activity, {
        kind: "hours",
        title: `Added ${input.weekday.toLowerCase()} hours`,
        detail: `${branch.name} · ${input.opensAt} – ${input.closesAt}`,
        organizationId: branch.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function updateOperatingHour(
    id: string,
    input: { weekday: Weekday; opensAt: string; closesAt: string },
  ): MutationResult {
    const current = latestData();
    const existing = current.operatingHours.find((oh) => oh.id === id);
    if (!existing) return { error: "Operating period not found." };
    const branch = current.branches.find((b) => b.id === existing.branchId);
    const invalid = validateOperatingPeriod(
      current,
      existing.branchId,
      input.weekday,
      input.opensAt,
      input.closesAt,
      id,
    );
    if (invalid) return invalid;
    const next: AdminDataset = {
      ...current,
      operatingHours: current.operatingHours.map((oh) =>
        oh.id === id
          ? {
              ...oh,
              weekday: input.weekday,
              opensAt: input.opensAt,
              closesAt: input.closesAt,
            }
          : oh,
      ),
      activity: prependActivity(current.activity, {
        kind: "hours",
        title: `Updated ${input.weekday.toLowerCase()} hours`,
        detail: `${branch?.name ?? "Branch"} · ${input.opensAt} – ${input.closesAt}`,
        organizationId: branch?.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function deleteOperatingHour(id: string): MutationResult {
    const current = latestData();
    const existing = current.operatingHours.find((oh) => oh.id === id);
    if (!existing) return { error: "Operating period not found." };
    const branch = current.branches.find((b) => b.id === existing.branchId);
    const next: AdminDataset = {
      ...current,
      operatingHours: current.operatingHours.filter((oh) => oh.id !== id),
      activity: prependActivity(current.activity, {
        kind: "hours",
        title: `Removed ${existing.weekday.toLowerCase()} hours`,
        detail: `${branch?.name ?? "Branch"} · ${existing.opensAt} – ${existing.closesAt}`,
        organizationId: branch?.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function applyWeekdayPreset(
    branchId: string,
    opensAt: string,
    closesAt: string,
  ): MutationResult {
    const current = latestData();
    const branch = current.branches.find((b) => b.id === branchId);
    if (!branch) return { error: "Branch not found." };
    const openMin = timeMinutes(opensAt);
    const closeMin = timeMinutes(closesAt);
    if (openMin < 0 || closeMin < 0 || openMin >= closeMin) {
      return { error: "Closing time must be later than opening time." };
    }
    const weekdays = new Set<Weekday>(WEEKDAYS.slice(0, 5));
    const kept = current.operatingHours.filter(
      (oh) => !(oh.branchId === branchId && weekdays.has(oh.weekday)),
    );
    const created = WEEKDAYS.slice(0, 5).map((weekday) => ({
      id: makeId("oh"),
      branchId,
      weekday,
      opensAt,
      closesAt,
    }));
    const next: AdminDataset = {
      ...current,
      operatingHours: [...kept, ...created],
      activity: prependActivity(current.activity, {
        kind: "hours",
        title: "Applied Mon–Fri preset",
        detail: `${branch.name} · ${opensAt} – ${closesAt}`,
        organizationId: branch.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function createUser(input: {
    name: string;
    email: string;
    role: AccountRole;
    organizationId?: string;
    orgRole?: OrgRole;
  }): MutationResult<{ id: string }> {
    const current = latestData();
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (!name) return { error: "Enter a full name.", field: "name" };
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { error: "Enter a valid email address.", field: "email" };
    }
    if (current.users.some((u) => u.email.toLowerCase() === email)) {
      return {
        error: "That email address is already registered.",
        field: "email",
      };
    }
    if (
      input.role !== "CUSTOMER" &&
      !current.organizations.some((org) => org.id === input.organizationId)
    ) {
      return {
        error: "Select an organization for staff or admin accounts.",
        field: "organizationId",
      };
    }
    const id = makeId("user");
    const nextMemberships =
      input.role !== "CUSTOMER" && input.organizationId
        ? [
            ...current.memberships,
            {
              id: makeId("mem"),
              organizationId: input.organizationId,
              userId: id,
              role:
                input.orgRole ?? (input.role === "ADMIN" ? "ADMIN" : "STAFF"),
            },
          ]
        : current.memberships;
    const next: AdminDataset = {
      ...current,
      users: [
        ...current.users,
        { id, name, email, role: input.role, createdAt: todayIso() },
      ],
      memberships: nextMemberships,
      activity: prependActivity(current.activity, {
        kind: "user",
        title: `Added user ${name}`,
        detail: `${input.role} · ${email}`,
        organizationId: input.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent, data: { id } };
  }

  function updateUser(
    id: string,
    input: {
      name: string;
      email: string;
      role: AccountRole;
      organizationId?: string;
      orgRole?: OrgRole;
    },
  ): MutationResult {
    const current = latestData();
    const existing = current.users.find((u) => u.id === id);
    if (!existing) return { error: "User not found." };
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (!name) return { error: "Enter a full name.", field: "name" };
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { error: "Enter a valid email address.", field: "email" };
    }
    if (
      current.users.some((u) => u.id !== id && u.email.toLowerCase() === email)
    ) {
      return {
        error: "That email address is already registered.",
        field: "email",
      };
    }
    if (id === "user-admin-1" && input.role !== "ADMIN") {
      return {
        error: "Keep the primary demo admin account as Admin.",
        field: "role",
      };
    }
    if (
      input.role !== "CUSTOMER" &&
      !current.organizations.some((org) => org.id === input.organizationId)
    ) {
      return {
        error: "Select an organization for staff or admin accounts.",
        field: "organizationId",
      };
    }
    let nextMemberships = current.memberships;
    let nextAssignments = current.staffAssignments;
    if (input.role === "CUSTOMER") {
      nextMemberships = current.memberships.filter((m) => m.userId !== id);
      nextAssignments = current.staffAssignments.filter(
        (sa) => sa.userId !== id,
      );
    } else if (input.organizationId) {
      const targetOrgId = input.organizationId;
      const targetRole: OrgRole =
        input.orgRole ?? (input.role === "ADMIN" ? "ADMIN" : "STAFF");
      // The editor reads the user's first membership as their primary one.
      const membership = nextMemberships.find(
        (m) => m.userId === id && m.organizationId === targetOrgId,
      );
      nextMemberships = [
        {
          id: membership?.id ?? makeId("mem"),
          organizationId: targetOrgId,
          userId: id,
          role: targetRole,
        },
        ...nextMemberships.filter((m) => m !== membership),
      ];
    }
    const next: AdminDataset = {
      ...current,
      users: current.users.map((u) =>
        u.id === id ? { ...u, name, email, role: input.role } : u,
      ),
      memberships: nextMemberships,
      staffAssignments: nextAssignments,
      activity: prependActivity(current.activity, {
        kind: "user",
        title: `Updated user ${name}`,
        detail: `Role: ${input.role}`,
        organizationId: input.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function deleteUser(id: string): MutationResult {
    const current = latestData();
    const existing = current.users.find((u) => u.id === id);
    if (!existing) return { error: "User not found." };
    if (id === "user-admin-1") {
      return { error: "The signed-in demo admin account cannot be removed." };
    }
    const next: AdminDataset = {
      ...current,
      users: current.users.filter((u) => u.id !== id),
      memberships: current.memberships.filter((m) => m.userId !== id),
      staffAssignments: current.staffAssignments.filter(
        (sa) => sa.userId !== id,
      ),
      activity: prependActivity(current.activity, {
        kind: "user",
        title: `Removed user ${existing.name}`,
        detail: existing.email,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function assignStaffToBranch(
    branchId: string,
    userId: string,
  ): MutationResult {
    const current = latestData();
    const branch = current.branches.find((b) => b.id === branchId);
    const user = current.users.find((u) => u.id === userId);
    if (!branch || !user) return { error: "Select a branch and staff member." };
    const member = current.memberships.find(
      (m) => m.organizationId === branch.organizationId && m.userId === user.id,
    );
    if (!member) {
      return {
        error:
          "User must belong to this organization before branch assignment.",
      };
    }
    if (
      current.staffAssignments.some(
        (sa) => sa.branchId === branchId && sa.userId === userId,
      )
    ) {
      return { error: `${user.name} is already assigned to ${branch.name}.` };
    }
    const next: AdminDataset = {
      ...current,
      staffAssignments: [
        ...current.staffAssignments,
        { id: makeId("bsa"), branchId, userId, assignedAt: todayIso() },
      ],
      activity: prependActivity(current.activity, {
        kind: "staff",
        title: `Assigned ${user.name}`,
        detail: branch.name,
        organizationId: branch.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function unassignStaffFromBranch(assignmentId: string): MutationResult {
    const current = latestData();
    const existing = current.staffAssignments.find(
      (sa) => sa.id === assignmentId,
    );
    if (!existing) return { error: "Staff assignment not found." };
    const branch = current.branches.find((b) => b.id === existing.branchId);
    const user = current.users.find((u) => u.id === existing.userId);
    const next: AdminDataset = {
      ...current,
      staffAssignments: current.staffAssignments.filter(
        (sa) => sa.id !== assignmentId,
      ),
      activity: prependActivity(current.activity, {
        kind: "staff",
        title: `Unassigned ${user?.name ?? "staff member"}`,
        detail: branch?.name ?? "Branch",
        organizationId: branch?.organizationId,
      }),
    };
    const persistent = commit(next);
    return { ok: true, persistent };
  }

  function reset(): boolean {
    const initial = createInitialAdminData();
    if (state.persistent && !clearStore()) return false;
    setState({
      data: initial,
      persistent: state.persistent,
      hasChanges: false,
    });
    return true;
  }

  return {
    data: state.data,
    persistent: state.persistent,
    hasChanges: state.hasChanges,
    createOrganization,
    updateOrganization,
    deleteOrganization,
    createBranch,
    updateBranch,
    deleteBranch,
    createService,
    updateService,
    deleteService,
    upsertBranchService,
    toggleBranchService,
    removeBranchService,
    addOperatingHour,
    updateOperatingHour,
    deleteOperatingHour,
    applyWeekdayPreset,
    createUser,
    updateUser,
    deleteUser,
    assignStaffToBranch,
    unassignStaffFromBranch,
    reset,
  };
}

export type AdminStore = ReturnType<typeof useAdminStore>;
