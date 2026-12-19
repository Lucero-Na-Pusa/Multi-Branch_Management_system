import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Compass,
  History,
  House,
  LifeBuoy,
  LogOut,
  Moon,
  Plus,
  Sun,
} from "lucide-react";
import mark from "../../../docs/identity-v2/pila.svg";
import { Modal, NavigationLinks } from "../components";
import { CustomerDashboard } from "../demo/Dashboard";
import { ProfileSettings } from "../shared/ProfileSettings";
import { firstNameOf, initialsOf, useProfile } from "../shared/useProfile";
import { useAppointments } from "./useAppointments";
import { StaffDashboard } from "../staff/StaffDashboard";

const pages = [
  { id: "home", label: "Home", title: "Hi, Ali!", icon: <House /> },
  { id: "explore", label: "Explore", title: "Explore", icon: <Compass /> },
  {
    id: "bookings",
    label: "My bookings",
    title: "My bookings",
    icon: <CalendarDays />,
  },
  {
    id: "history",
    label: "History",
    title: "Booking history",
    icon: <History />,
  },
] as const;
const items = pages.map((page) => ({ ...page, href: "#" + page.id }));
const staff = {
  id: "staff",
  label: "Staff dashboard",
  href: "#staff",
} as const;
const staffProfile = {
  id: "staff-profile",
  label: "Account settings",
  href: "#staff-profile",
} as const;
const profilePage = {
  id: "profile",
  label: "Account settings",
  title: "Account settings",
  href: "#profile",
} as const;
export function customerPage(hash: string) {
  if (hash === "#staff") return staff;
  if (hash === "#staff-profile") return staffProfile;
  if (hash === "#profile") return profilePage;
  return items.find((item) => item.href === hash) ?? items[0];
}

type CustomerProps = {
  page: ReturnType<typeof customerPage>;
  dark: boolean;
  toggleTheme: () => void;
  notify: (message: string, tone?: "success" | "error") => void;
};

export function CustomerApp({
  page,
  dark,
  toggleTheme,
  notify,
}: CustomerProps) {
  const [help, setHelp] = useState(false);
  const appointments = useAppointments(false);
  const profileState = useProfile("customer");
  const { profile } = profileState;
  const content = useRef<HTMLElement>(null);
  const previous = useRef(page.id);
  useEffect(() => {
    if (page.id === previous.current) return;
    previous.current = page.id;
    setHelp(false);
    content.current?.focus({ preventScroll: true });
  }, [page.id]);
  if (page.id === "staff" || page.id === "staff-profile")
    return (
      <StaffDashboard
        view={page.id === "staff-profile" ? "profile" : "queue"}
        appointments={appointments}
        dark={dark}
        toggleTheme={toggleTheme}
        notify={notify}
      />
    );
  const headingTitle =
    page.id === "home" ? `Hi, ${firstNameOf(profile.name)}!` : page.title;
  return (
    <div className="customer-shell">
      <a
        className="skip-nav"
        href="#customer-content"
        onClick={(event) => {
          event.preventDefault();
          content.current?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="customer-rail">
        <a className="brand" href="#home">
          <img src={mark + (dark ? "#reverse" : "")} alt="" />
          Pila
        </a>
        <NavigationLinks
          label="Customer navigation"
          items={items}
          active={page.href}
        />
        <div className="utilities">
          <button type="button" onClick={() => setHelp(true)} aria-label="Help">
            <LifeBuoy />
            <span>Help</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Sun /> : <Moon />}
            <span>{dark ? "Light mode" : "Dark mode"}</span>
          </button>
          <a className="rail-signout" href="auth.html" aria-label="Sign out">
            <LogOut />
            <span>Sign out</span>
          </a>
        </div>
        <a
          className="customer-account"
          href="#profile"
          aria-current={page.id === "profile" ? "page" : undefined}
          aria-label="Profile and settings"
        >
          <span className="initials" aria-hidden>
            {initialsOf(profile.name)}
          </span>
          <div>
            <strong>{profile.name}</strong>
            <small>Account settings</small>
          </div>
        </a>
      </header>
      <main id="customer-content" ref={content} tabIndex={-1}>
        {page.id !== "explore" && (
          <div className="between customer-heading">
            <h1 tabIndex={-1}>{headingTitle}</h1>
            {page.id !== "profile" && (
              <a className="btn primary" href="#explore">
                <Plus />
                New booking
              </a>
            )}
          </div>
        )}
        {page.id === "profile" ? (
          <ProfileSettings
            role="customer"
            profileState={profileState}
            dark={dark}
            toggleTheme={toggleTheme}
            notify={notify}
            contextItems={[
              {
                label: "Upcoming",
                value: String(appointments.upcoming.length),
              },
              {
                label: "History",
                value: String(appointments.history.length),
              },
            ]}
          />
        ) : (
          <CustomerDashboard
            appointments={appointments}
            view={page.id}
            notify={notify}
          />
        )}
      </main>
      <Modal
        title="Using the preview"
        open={help}
        onClose={() => setHelp(false)}
      >
        <p>
          Open Explore and choose an organization and branch. Pick a service,
          date and time, then review the details. Only Confirm booking adds a
          ticket.
        </p>
        <p>
          On Home, select a highlighted date to see the appointment. Use Book
          again beside a recent visit to start at the same branch.
        </p>
        <p>
          In My bookings, use Track queue to try the simulation for December 21,
          2026. Advance demo moves the line without changing your appointments.
        </p>
        <p>
          Open View details to cancel a ticket. Find it in History and choose
          Book again to pick a new time. Reset restores the original sample
          bookings and clears your changes.
        </p>
        <small>
          Demo bookings stay in this browser when storage is available. No
          appointment is sent to a branch.
        </small>
        <a className="btn secondary" href="index.html">
          View design system <ArrowUpRight />
        </a>
        <a className="btn secondary" href="#staff">
          Staff dashboard <ArrowUpRight />
        </a>
        <a className="btn secondary" href="admin.html">
          Admin dashboard <ArrowUpRight />
        </a>
        <a className="btn secondary" href="auth.html">
          Sign out <ArrowUpRight />
        </a>
      </Modal>
    </div>
  );
}
