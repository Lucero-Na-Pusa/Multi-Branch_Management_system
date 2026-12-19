import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Compass,
  History,
  House,
  LifeBuoy,
  Moon,
  Plus,
  Sun,
} from "lucide-react";
import mark from "../../../docs/identity-v2/pila.svg";
import { Modal, NavigationLinks } from "../components";
import { CustomerDashboard } from "../demo/Dashboard";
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
const staff = { id: "staff", label: "Staff dashboard" } as const;
export function customerPage(hash: string) {
  if (hash === "#staff") return staff;
  return items.find((item) => item.href === hash) ?? items[0];
}

type CustomerProps = {
  page: ReturnType<typeof customerPage>;
  dark: boolean;
  toggleTheme: () => void;
  notify: (message: string) => void;
};

export function CustomerApp({
  page,
  dark,
  toggleTheme,
  notify,
}: CustomerProps) {
  const [help, setHelp] = useState(false);
  const appointments = useAppointments(false);
  const content = useRef<HTMLElement>(null);
  const previous = useRef(page.id);
  useEffect(() => {
    if (page.id === previous.current) return;
    previous.current = page.id;
    setHelp(false);
    content.current?.focus({ preventScroll: true });
  }, [page.id]);
  if (page.id === "staff")
    return (
      <StaffDashboard
        appointments={appointments}
        dark={dark}
        toggleTheme={toggleTheme}
        notify={notify}
      />
    );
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
        </div>
        <div className="customer-account">
          <span className="initials" aria-hidden>
            AT
          </span>
          <div>
            <strong>Ali Torres</strong>
            <small>Customer preview</small>
          </div>
        </div>
      </header>
      <main id="customer-content" ref={content} tabIndex={-1}>
        {page.id !== "explore" && (
          <div className="between customer-heading">
            <h1 tabIndex={-1}>{page.title}</h1>
            <a className="btn primary" href="#explore">
              <Plus />
              New booking
            </a>
          </div>
        )}
        <CustomerDashboard
          appointments={appointments}
          view={page.id}
          notify={notify}
        />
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
      </Modal>
    </div>
  );
}
