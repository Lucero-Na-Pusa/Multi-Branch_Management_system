import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  Clock3,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  RotateCcw,
  Sun,
  UserRoundCog,
  UsersRound,
} from "lucide-react";
import mark from "../../../docs/identity-v2/pila.svg";
import {
  Button,
  ConfirmDialog,
  ErrorState,
  LoadingState,
  NavigationLinks,
  Select,
} from "../components";
import { useAppointments } from "../customer/useAppointments";
import { ProfileSettings } from "../shared/ProfileSettings";
import { initialsOf, useProfile } from "../shared/useProfile";
import { AdminOverview } from "./AdminOverview";
import { BranchManager } from "./BranchManager";
import { OrganizationManager } from "./OrganizationManager";
import { ServicesAndHoursManager } from "./ServicesAndHoursManager";
import type { ViewMode } from "./types";
import { useAdminStore } from "./useAdminStore";
import { UserStaffManager } from "./UserStaffManager";
import "../styles/admin.css";

const pages = [
  {
    id: "overview",
    href: "#overview",
    label: "Overview",
    subtitle: "Organizations, branch readiness, and live queue statistics.",
    icon: <LayoutDashboard />,
  },
  {
    id: "organizations",
    href: "#organizations",
    label: "Organizations",
    subtitle: "Create, update, and manage organizations in Pila.",
    icon: <Building2 />,
  },
  {
    id: "branches",
    href: "#branches",
    label: "Branches",
    subtitle: "Manage branch addresses, cities, and queue ticket sequences.",
    icon: <MapPin />,
  },
  {
    id: "services",
    href: "#services",
    label: "Services & hours",
    subtitle: "Configure service catalogs, branch pricing, and weekly hours.",
    icon: <Clock3 />,
  },
  {
    id: "users",
    href: "#users",
    label: "Users & staff",
    subtitle: "Manage user roles, organization access, and branch assignments.",
    icon: <UsersRound />,
  },
  {
    id: "profile",
    href: "#profile",
    label: "Account",
    subtitle: "Manage your admin details, security, and display preferences.",
    icon: <UserRoundCog />,
  },
] as const;

export function adminPage(hash: string) {
  return pages.find((page) => page.href === hash) ?? pages[0];
}

export function AdminApp({
  page,
  dark,
  toggleTheme,
  notify,
}: {
  page: ReturnType<typeof adminPage>;
  dark: boolean;
  toggleTheme: () => void;
  notify: (message: string, tone?: "success" | "error") => void;
}) {
  const store = useAdminStore();
  const appointments = useAppointments(false);
  const profileState = useProfile("admin");

  const [viewMode, setViewMode] = useState<ViewMode>("normal");
  const [orgFocus, setOrgFocus] = useState<string | undefined>();
  const [branchFocus, setBranchFocus] = useState<string | undefined>();
  const [resetOpen, setResetOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);

  const content = useRef<HTMLElement>(null);
  const previous = useRef(page.id);
  useEffect(() => {
    if (page.id === previous.current) return;
    previous.current = page.id;
    content.current?.focus({ preventScroll: true });
  }, [page.id]);

  function navigateTo(hash: string, orgId?: string, branchId?: string) {
    setOrgFocus(orgId);
    setBranchFocus(branchId);
    location.hash = hash;
  }

  const navItems = pages.slice(0, 5).map(({ href, label, icon }) => ({
    href,
    label,
    icon,
  }));

  const loadingVariant =
    page.id === "overview" ? "stats" : page.id === "profile" ? "form" : "table";

  const { profile } = profileState;

  return (
    <div className="admin-shell">
      <a
        className="skip-nav"
        href="#admin-content"
        onClick={(event) => {
          event.preventDefault();
          content.current?.focus();
        }}
      >
        Skip to content
      </a>

      <header className="admin-rail">
        <div className="admin-rail-top">
          <div className="row admin-brand-group">
            <a className="brand" href="#overview">
              <img src={mark + (dark ? "#reverse" : "")} alt="" />
              Pila
            </a>
            <span className="admin-badge">Admin</span>
          </div>
          <div className="admin-mobile-tools">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <a
              className="initials admin-mobile-avatar"
              href="#profile"
              aria-label="Profile and account settings"
              aria-current={page.id === "profile" ? "page" : undefined}
            >
              {initialsOf(profile.name)}
            </a>
          </div>
        </div>

        <div className="admin-nav">
          <NavigationLinks
            label="Admin navigation"
            items={navItems}
            active={page.href}
          />
        </div>

        <div className="admin-rail-links" aria-label="Switch workspace">
          <a href="customer.html#staff">
            <span>Staff queue</span>
            <ArrowUpRight aria-hidden />
          </a>
          <a href="customer.html">
            <span>Customer app</span>
            <ArrowUpRight aria-hidden />
          </a>
        </div>

        <div className="utilities admin-utilities">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Sun /> : <Moon />}
            <span>{dark ? "Light mode" : "Dark mode"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSignOutOpen(true)}
            aria-label="Sign out"
          >
            <LogOut />
            <span>Sign out</span>
          </button>
        </div>

        <a
          className="customer-account admin-account"
          href="#profile"
          aria-current={page.id === "profile" ? "page" : undefined}
        >
          <span className="initials" aria-hidden>
            {initialsOf(profile.name)}
          </span>
          <div>
            <strong>{profile.name}</strong>
            <small>Admin settings</small>
          </div>
        </a>
      </header>

      <main id="admin-content" ref={content} tabIndex={-1}>
        <div className="between admin-page-header">
          <div>
            <h1>{page.label}</h1>
            <p className="admin-subtitle">{page.subtitle}</p>
          </div>
          <div className="row admin-page-tools">
            <Select
              label="Preview state"
              aria-label="Preview state"
              value={viewMode}
              onChange={(event) => setViewMode(event.target.value as ViewMode)}
            >
              <option value="normal">Live data</option>
              <option value="loading">Loading state</option>
              <option value="error">Error state</option>
            </Select>
            {store.hasChanges && (
              <Button variant="secondary" onClick={() => setResetOpen(true)}>
                <RotateCcw aria-hidden />
                Reset demo
              </Button>
            )}
          </div>
        </div>

        {viewMode === "loading" ? (
          <LoadingState
            variant={loadingVariant}
            label={`Loading ${page.label.toLowerCase()}`}
          />
        ) : viewMode === "error" ? (
          <ErrorState
            title={`Unable to load ${page.label.toLowerCase()}`}
            description="A simulated connection error interrupted this preview. Retry to restore the admin dataset."
            onRetry={() => {
              setViewMode("normal");
              notify("Admin data reloaded");
            }}
          />
        ) : page.id === "organizations" ? (
          <OrganizationManager
            store={store}
            notify={notify}
            onViewBranches={(orgId) => navigateTo("#branches", orgId)}
          />
        ) : page.id === "branches" ? (
          <BranchManager
            store={store}
            initialOrgId={orgFocus}
            notify={notify}
            onConfigureBranch={(branch) =>
              navigateTo("#services", branch.organizationId, branch.id)
            }
          />
        ) : page.id === "services" ? (
          <ServicesAndHoursManager
            store={store}
            initialOrgId={orgFocus}
            initialBranchId={branchFocus}
            notify={notify}
          />
        ) : page.id === "users" ? (
          <UserStaffManager store={store} notify={notify} />
        ) : page.id === "profile" ? (
          <ProfileSettings
            role="admin"
            profileState={profileState}
            dark={dark}
            toggleTheme={toggleTheme}
            notify={notify}
            contextItems={[
              {
                label: "Organizations",
                value: String(store.data.organizations.length),
              },
              {
                label: "Branches",
                value: String(store.data.branches.length),
              },
            ]}
          />
        ) : (
          <AdminOverview
            store={store}
            appointments={appointments}
            onNavigate={navigateTo}
          />
        )}
      </main>

      <ConfirmDialog
        open={resetOpen}
        title="Reset admin demo data?"
        description="Restore all sample organizations, branches, services, operating hours, and staff assignments to their defaults."
        confirmLabel="Reset data"
        cancelLabel="Keep changes"
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          setResetOpen(false);
          setOrgFocus(undefined);
          setBranchFocus(undefined);
          if (store.reset()) notify("Admin demo data reset");
          else notify("Unable to reset browser storage", "error");
        }}
      />

      <ConfirmDialog
        open={signOutOpen}
        title="Sign out of Pila Admin?"
        description="Return to the login preview to switch roles."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        variant="primary"
        onCancel={() => setSignOutOpen(false)}
        onConfirm={() => {
          setSignOutOpen(false);
          location.assign("auth.html");
        }}
      />
    </div>
  );
}
