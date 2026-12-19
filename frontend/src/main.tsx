import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  Boxes,
  LayoutDashboard,
  Moon,
  Palette,
  Sun,
} from "lucide-react";
import { Button, Toast, Navbar, DashboardLayout, Sidebar } from "./components";
import { Foundations } from "./demo/Foundations";
import { Components, groups } from "./demo/Components";
import { Dashboard } from "./demo/Dashboard";
import { CustomerApp, customerPage } from "./customer/CustomerApp";
import { AuthPreview } from "./auth/AuthPreview";
import { AdminApp, adminPage } from "./admin/AdminApp";
import { LiveDirectory } from "./customer/LiveDirectory";
import mark from "../../docs/identity-v2/pila.svg";
import "./styles/demo.css";
import "./styles/customer.css";
import "./styles/management.css";
import "./styles/motion.css";

const customer = document.body.dataset.app === "customer";
const auth = document.body.dataset.app === "auth";
const admin = document.body.dataset.app === "admin";
const directory = document.body.dataset.app === "directory";
const pages = [
  { label: "Foundations", href: "#foundations", icon: <Palette /> },
  { label: "Components", href: "#components", icon: <Boxes /> },
  { label: "Dashboard preview", href: "#dashboard", icon: <LayoutDashboard /> },
];
function readTheme() {
  try {
    const saved = localStorage.getItem("pila-ui-theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    /* Storage may be disabled for local files. */
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function App() {
  const [theme, setTheme] = useState(readTheme);
  const [route, setRoute] = useState(location.hash);
  const [toast, setToast] = useState<{
    message: string;
    tone?: "success" | "error";
  } | null>(null);
  const group = groups.find((item) => item.href === route) ?? groups[0];
  const page =
    route === "#dashboard"
      ? pages[2]
      : groups.some((item) => item.href === route)
        ? pages[1]
        : pages[0];
  const dark = theme === "dark";
  const current = customerPage(route);
  const adminCurrent = adminPage(route);
  function toggleTheme() {
    setTheme(dark ? "light" : "dark");
  }
  function notify(message: string, tone: "success" | "error" = "success") {
    setToast({ message, tone });
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("pila-ui-theme", theme);
    } catch {
      /* Session-only theme. */
    }
  }, [theme]);
  useEffect(() => {
    function navigate() {
      setRoute(location.hash);
      setToast(null);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    if (auth || directory) return;
    document.title = admin
      ? adminCurrent.label + " · Pila Admin"
      : customer
        ? current.label + " · Pila"
        : page.label + " · Pila Design System";
  }, [page, current, adminCurrent]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(id);
  }, [toast]);
  if (auth)
    return (
      <AuthPreview
        dark={dark}
        toggleTheme={toggleTheme}
        register={route === "#register"}
      />
    );
  if (directory) return <LiveDirectory dark={dark} toggleTheme={toggleTheme} />;
  const header = (
    <Navbar
      label="Design system"
      items={pages}
      active={page.href}
      brand={
        <a href="#foundations" className="brand">
          <img src={mark + (dark ? "#reverse" : "")} alt="" />
          Pila
        </a>
      }
      tools={
        <>
          <a className="brand-guide" href="../docs/identity-v2/index.html">
            Brand guide <ArrowUpRight />
          </a>
          <Button
            variant="secondary"
            aria-label={"Switch to " + (dark ? "light" : "dark") + " mode"}
            onClick={toggleTheme}
          >
            {dark ? <Sun /> : <Moon />}
          </Button>
        </>
      }
    />
  );
  return (
    <>
      {admin ? (
        <AdminApp
          page={adminCurrent}
          dark={dark}
          toggleTheme={toggleTheme}
          notify={notify}
        />
      ) : customer ? (
        <CustomerApp
          page={current}
          dark={dark}
          toggleTheme={toggleTheme}
          notify={notify}
        />
      ) : (
        <DashboardLayout
          header={header}
          sidebar={
            page === pages[1] && (
              <Sidebar
                label="Component groups"
                items={groups}
                active={group.href}
              />
            )
          }
        >
          {page === pages[1] ? (
            <Components key={group.href} group={group} notify={notify} />
          ) : page === pages[2] ? (
            <Dashboard notify={notify} />
          ) : (
            <Foundations notify={notify} />
          )}
        </DashboardLayout>
      )}
      {toast && (
        <Toast
          message={toast.message}
          tone={toast.tone}
          onDismiss={() => setToast(null)}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
