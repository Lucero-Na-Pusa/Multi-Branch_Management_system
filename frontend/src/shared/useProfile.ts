import { useEffect, useState } from "react";

export type ProfileRole = "customer" | "staff" | "admin";

export type ProfilePreferences = {
  bookingConfirmations: boolean;
  queueReminders: boolean;
  branchAlerts: boolean;
};

export type UserProfile = {
  name: string;
  email: string;
  phone: string;
  memberSince: string;
  preferences: ProfilePreferences;
};

type ProfileStoreMap = Record<ProfileRole, UserProfile>;

export const profileStorageKey = "pila-demo-profile-v1";

const defaults: ProfileStoreMap = {
  customer: {
    name: "Ali Torres",
    email: "customer@pila.example",
    phone: "+63 917 555 0101",
    memberSince: "November 2026",
    preferences: {
      bookingConfirmations: true,
      queueReminders: true,
      branchAlerts: false,
    },
  },
  staff: {
    name: "Maya Cruz",
    email: "staff@pila.example",
    phone: "+63 917 555 0148",
    memberSince: "August 2026",
    preferences: {
      bookingConfirmations: true,
      queueReminders: true,
      branchAlerts: true,
    },
  },
  admin: {
    name: "Rico Navarro",
    email: "admin@pila.example",
    phone: "+63 917 555 0199",
    memberSince: "August 2026",
    preferences: {
      bookingConfirmations: true,
      queueReminders: true,
      branchAlerts: true,
    },
  },
};

function cloneDefaults(): ProfileStoreMap {
  return {
    customer: {
      ...defaults.customer,
      preferences: { ...defaults.customer.preferences },
    },
    staff: {
      ...defaults.staff,
      preferences: { ...defaults.staff.preferences },
    },
    admin: {
      ...defaults.admin,
      preferences: { ...defaults.admin.preferences },
    },
  };
}

function mergeProfile(base: UserProfile, raw: unknown): UserProfile {
  if (!raw || typeof raw !== "object") return base;
  const candidate = raw as Record<string, unknown>;
  const prefs =
    candidate.preferences && typeof candidate.preferences === "object"
      ? (candidate.preferences as Record<string, unknown>)
      : {};
  return {
    name:
      typeof candidate.name === "string" && candidate.name.trim()
        ? candidate.name
        : base.name,
    email:
      typeof candidate.email === "string" && candidate.email.trim()
        ? candidate.email
        : base.email,
    phone: typeof candidate.phone === "string" ? candidate.phone : base.phone,
    memberSince: base.memberSince,
    preferences: {
      bookingConfirmations:
        typeof prefs.bookingConfirmations === "boolean"
          ? prefs.bookingConfirmations
          : base.preferences.bookingConfirmations,
      queueReminders:
        typeof prefs.queueReminders === "boolean"
          ? prefs.queueReminders
          : base.preferences.queueReminders,
      branchAlerts:
        typeof prefs.branchAlerts === "boolean"
          ? prefs.branchAlerts
          : base.preferences.branchAlerts,
    },
  };
}

type State = {
  profiles: ProfileStoreMap;
  persistent: boolean;
};

function readProfiles(): State {
  const base = cloneDefaults();
  try {
    const raw = localStorage.getItem(profileStorageKey);
    if (!raw) return { profiles: base, persistent: true };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object")
      return { profiles: base, persistent: true };
    const obj = parsed as Record<string, unknown>;
    return {
      profiles: {
        customer: mergeProfile(base.customer, obj.customer),
        staff: mergeProfile(base.staff, obj.staff),
        admin: mergeProfile(base.admin, obj.admin),
      },
      persistent: true,
    };
  } catch {
    return { profiles: base, persistent: false };
  }
}

function isEqualProfile(a: UserProfile, b: UserProfile) {
  return (
    a.name === b.name &&
    a.email === b.email &&
    a.phone === b.phone &&
    a.preferences.bookingConfirmations === b.preferences.bookingConfirmations &&
    a.preferences.queueReminders === b.preferences.queueReminders &&
    a.preferences.branchAlerts === b.preferences.branchAlerts
  );
}

function writeProfiles(profiles: ProfileStoreMap): boolean {
  try {
    const clean = cloneDefaults();
    const changed = (["customer", "staff", "admin"] as const).some(
      (role) => !isEqualProfile(profiles[role], clean[role]),
    );
    if (!changed) {
      localStorage.removeItem(profileStorageKey);
    } else {
      // Store only non-sensitive display/preference fields; passwords are never persisted.
      localStorage.setItem(profileStorageKey, JSON.stringify(profiles));
    }
    return true;
  } catch {
    return false;
  }
}

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function firstNameOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts[0] || "there";
}

export function useProfile(role: ProfileRole) {
  const [state, setState] = useState<State>(() => readProfiles());

  useEffect(() => {
    if (!state.persistent) return;
    function refresh(event: StorageEvent) {
      if (event.key === null || event.key === profileStorageKey) {
        setState(readProfiles());
      }
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [state.persistent]);

  const profile = state.profiles[role];
  const isModified = !isEqualProfile(profile, defaults[role]);

  function saveDetails(input: {
    name: string;
    email: string;
    phone: string;
  }): { ok: true; persistent: boolean } | { error: string; field: string } {
    const name = input.name.trim();
    const email = input.email.trim();
    const phone = input.phone.trim();
    if (!name) return { error: "Enter your full name.", field: "fullName" };
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { error: "Enter a valid email address.", field: "email" };
    }
    if (
      phone &&
      (!/^\+?[()\d\s-]{7,20}$/.test(phone) ||
        phone.replace(/\D/g, "").length < 7)
    ) {
      return { error: "Enter a valid phone number.", field: "phone" };
    }
    const latest = state.persistent ? readProfiles() : state;
    const base = latest.persistent ? latest.profiles : state.profiles;
    const next: ProfileStoreMap = {
      ...base,
      [role]: { ...base[role], name, email, phone },
    };
    const persistent = writeProfiles(next);
    setState({ profiles: next, persistent });
    return { ok: true, persistent };
  }

  function updatePreferences(patch: Partial<ProfilePreferences>): boolean {
    const latest = state.persistent ? readProfiles() : state;
    const base = latest.persistent ? latest.profiles : state.profiles;
    const next: ProfileStoreMap = {
      ...base,
      [role]: {
        ...base[role],
        preferences: { ...base[role].preferences, ...patch },
      },
    };
    const persistent = writeProfiles(next);
    setState({ profiles: next, persistent });
    return persistent;
  }

  function resetProfile(): boolean {
    const latest = state.persistent ? readProfiles() : state;
    const base = latest.persistent ? latest.profiles : state.profiles;
    const fresh = cloneDefaults();
    const next: ProfileStoreMap = { ...base, [role]: fresh[role] };
    const persistent = writeProfiles(next);
    if (state.persistent && !persistent) return false;
    setState({ profiles: next, persistent });
    return true;
  }

  return {
    profile,
    persistent: state.persistent,
    isModified,
    saveDetails,
    updatePreferences,
    resetProfile,
  };
}

export type ProfileController = ReturnType<typeof useProfile>;
