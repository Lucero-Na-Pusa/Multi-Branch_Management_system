import { useEffect, useState } from "react";
import { ArrowUpRight, MapPin, Moon, RefreshCw, Sun } from "lucide-react";
import {
  Button,
  EmptyState,
  Modal,
  OrganizationMark,
  SearchBar,
  Skeleton,
} from "../components";
import { fetchDirectory, type DirectoryBranch } from "./directoryApi";
import mark from "../../../docs/identity-v2/pila.svg";
import artwork from "./map.svg";

export function LiveDirectory({
  dark,
  toggleTheme,
}: {
  dark: boolean;
  toggleTheme: () => void;
}) {
  const [branches, setBranches] = useState<DirectoryBranch[] | "error" | null>(
    null,
  );
  const [request, setRequest] = useState(0);
  const [query, setQuery] = useState(
    () => new URLSearchParams(location.search).get("q") ?? "",
  );
  function updateQuery(text: string) {
    setQuery(text);
    const url = new URL(location.href);
    if (text) url.searchParams.set("q", text);
    else url.searchParams.delete("q");
    history.replaceState(null, "", url);
  }
  const [selected, setSelected] = useState<DirectoryBranch | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let current = true;
    fetchDirectory(controller.signal)
      .then((items) => {
        if (current) setBranches(items);
      })
      .catch(() => {
        if (current) setBranches("error");
      })
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [request]);

  function refresh() {
    setBranches(null);
    setRequest((n) => n + 1);
  }
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = Array.isArray(branches)
    ? branches.filter((branch) => {
        const text = [
          branch.organization.name,
          branch.name,
          branch.address,
          ...branch.services.map((s) => s.name),
        ]
          .join(" ")
          .toLowerCase();
        return words.every((word) => text.includes(word));
      })
    : [];
  return (
    <main className="directory live-directory">
      <header className="between">
        <div className="brand row">
          <img src={mark + (dark ? "#reverse" : "")} alt="" />
          Pila
        </div>
        <Button
          variant="secondary"
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          onClick={toggleTheme}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
      </header>
      <section className="explore-banner">
        <img src={artwork} alt="" />
        <h1>Explore</h1>
        <div className="explore-search">
          <SearchBar
            label="Search organizations, services or branches"
            placeholder="Search services or locations"
            value={query}
            onChange={updateQuery}
          />
        </div>
      </section>
      <div>
        <div className="directory-toolbar">
          <h2 aria-live="polite">
            Branches {Array.isArray(branches) && <span>{matches.length}</span>}
          </h2>
          {Array.isArray(branches) && (
            <button className="reset-directory" type="button" onClick={refresh}>
              <RefreshCw /> Refresh
            </button>
          )}
        </div>
        <small>Browse only. Booking is unavailable.</small>
      </div>
      {branches === null ? (
        <Skeleton label="Loading branches" />
      ) : branches === "error" ? (
        <EmptyState
          title="Couldn’t load branches"
          description="Check your connection and try again."
          action={<Button onClick={refresh}>Try again</Button>}
        />
      ) : !branches.length ? (
        <EmptyState
          title="No branches listed yet"
          description="Check back when the first branch opens."
        />
      ) : !matches.length ? (
        <EmptyState
          title="No matching branches"
          action={
            <Button onClick={() => updateQuery("")}>Show all branches</Button>
          }
        />
      ) : (
        <div className="org-grid">
          {matches.map((branch) => (
            <button
              className="org-card directory-card"
              key={branch.id}
              type="button"
              onClick={() => setSelected(branch)}
            >
              <span className="directory-brand">
                <OrganizationMark id={branch.organization.id} />
                <span>
                  <strong>{branch.organization.name}</strong>
                  <small>{branch.name}</small>
                </span>
                <ArrowUpRight aria-hidden />
              </span>
              <span className="directory-location">
                <MapPin aria-hidden />
                {branch.address}
              </span>
              <span className="directory-summary">
                <small>
                  {branch.services.length}{" "}
                  {branch.services.length === 1 ? "service" : "services"}
                </small>
                View details
              </span>
            </button>
          ))}
        </div>
      )}
      {selected && (
        <Modal
          open
          title={selected.organization.name}
          onClose={() => setSelected(null)}
        >
          <div>
            <h3>{selected.name}</h3>
            <p>{selected.address}</p>
          </div>
          <div>
            <h3>Services</h3>
            {selected.services.map((service) => (
              <p className="between" key={service.branchServiceId}>
                {service.name}
                <small>{service.durationMinutes} min</small>
              </p>
            ))}
            {!selected.services.length && <small>No services listed</small>}
          </div>
          <div>
            <h3>Opening hours</h3>
            {selected.operatingHours.map((h) => (
              <p className="between" key={h.weekday + h.opensAt}>
                {h.weekday[0] + h.weekday.slice(1).toLowerCase()}
                <small>
                  {h.opensAt} – {h.closesAt}
                </small>
              </p>
            ))}
            {!selected.operatingHours.length && (
              <small>Hours unavailable</small>
            )}
          </div>
        </Modal>
      )}
    </main>
  );
}
