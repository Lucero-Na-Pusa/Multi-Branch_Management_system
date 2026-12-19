import { useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Clock3,
  MapPin,
  LayoutGrid,
  X,
} from "lucide-react";
import { DatePicker, EmptyState, SearchBar } from "../components/ui";
import type { Branch, Organization } from "../components/booking";
import {
  branchInfo,
  categories,
  cities,
  defaultFilters,
  firstDay,
  searchDirectory,
  services,
} from "../demo/directory";
import { OrganizationMark } from "../components/booking";
import type { Visit } from "../demo/fixtures";
import artwork from "./map.svg";
import "../styles/explore.css";

function SlotCount({ count, state }: { count: number; state: string }) {
  return (
    <span className="slot-count" data-open={count > 0}>
      {count ? count + (count === 1 ? " slot" : " slots") : state}
    </span>
  );
}

function DirectoryCard({
  org,
  day,
  onSelect,
  bookings,
}: {
  bookings: Visit[];
  org: Organization;
  day: string;
  onSelect: () => void;
}) {
  const locations = org.branches.map((b) => branchInfo(org, b, day, bookings));
  const count = locations.reduce((n, b) => n + b.count, 0);
  const state =
    locations.find((b) => b.state === "Fully booked")?.state ??
    locations[0].state;
  return (
    <button
      type="button"
      className="org-card directory-card"
      onClick={onSelect}
    >
      <span className="directory-brand">
        <OrganizationMark id={org.id} />
        <span>
          <strong>{org.name}</strong>
          <small>{org.category}</small>
        </span>
        <ArrowUpRight aria-hidden />
      </span>
      <span className="directory-location">
        <MapPin aria-hidden />
        {locations.map((item) => item.city).join(" · ")}
      </span>
      <span className="directory-summary">
        <small>
          {locations.length} {locations.length === 1 ? "branch" : "branches"}
        </small>
        <SlotCount count={count} state={state} />
      </span>
    </button>
  );
}

export function BranchOptions({
  org,
  day,
  onSelect,
  bookings,
}: {
  bookings: Visit[];
  org: Organization;
  day: string;
  onSelect: (branch: Branch) => void;
}) {
  const label = new Date(day + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return (
    <>
      <div className="row">
        <OrganizationMark id={org.id} />
        <div>
          <h3>Choose a branch</h3>
          <small>Sample availability for {label}</small>
        </div>
      </div>
      {services[org.id]?.length > 0 && (
        <small>{services[org.id].join(" · ")}</small>
      )}
      {org.branches.map((branch) => {
        const info = branchInfo(org, branch, day, bookings);
        return (
          <button
            type="button"
            className="branch-card directory-branch"
            key={branch.id}
            onClick={() => onSelect(branch)}
          >
            <span className="between">
              <strong>{branch.name}</strong>
              <SlotCount state={info.state} count={info.count} />
            </span>
            <span>
              <MapPin />
              {branch.address}
            </span>
            <span>
              <Clock3 />
              {info.hours}
            </span>
            <span className="branch-link">
              {info.count ? "View times" : "Check another date"}{" "}
              <ArrowUpRight />
            </span>
          </button>
        );
      })}
    </>
  );
}

export function Explore({
  onOpen,
  bookings,
}: {
  bookings: Visit[];
  onOpen: (org: Organization, day: string) => void;
}) {
  const [filters, setFilters] = useState(defaultFilters);
  const { category, city, query, day, availableOnly } = filters;
  function update(patch: Partial<typeof filters>) {
    setFilters((prev) => ({ ...prev, ...patch }));
  }
  const invalid = !day || day < firstDay;
  const results = invalid ? [] : searchDirectory(filters, bookings);
  const filtered = !!(
    category ||
    city ||
    query.trim() ||
    availableOnly ||
    day !== firstDay
  );
  const clear = () => setFilters(defaultFilters);
  return (
    <div className="directory">
      <section className="explore-banner">
        <img src={artwork} alt="" />
        <h1>Explore</h1>
        <div className="explore-search">
          <SearchBar
            label="Search organizations, services or branches"
            placeholder="Search services or locations"
            value={query}
            onChange={(query) => update({ query })}
          />
          <label className="city-select">
            <MapPin />
            <select
              aria-label="City"
              value={city}
              onChange={(event) => update({ city: event.target.value })}
            >
              <option value="">All cities</option>
              {cities.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
      </section>
      <div className="categories" role="group" aria-label="Service category">
        {["", ...categories].map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={item === category}
            onClick={() => update({ category: item })}
          >
            {!item && <LayoutGrid />}
            {item || "All services"}
          </button>
        ))}
      </div>
      <div className="directory-toolbar">
        <h2 aria-live="polite">
          Organizations <span>{results.length}</span>
        </h2>
        <div className="date-tools">
          <label className="availability-switch">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(event) =>
                update({ availableOnly: event.target.checked })
              }
            />
            <span aria-hidden />
            Available only
          </label>
          <DatePicker
            label="Availability date"
            required
            min={firstDay}
            value={day}
            onChange={(event) => update({ day: event.target.value })}
          />
        </div>
      </div>
      <div className="directory-note between">
        <small>Sample availability for the selected date</small>
        {filtered && results.length > 0 && (
          <button className="reset-directory" type="button" onClick={clear}>
            <X />
            Clear filters
          </button>
        )}
      </div>
      {results.length ? (
        <div className="org-grid">
          {results.map((org) => (
            <DirectoryCard
              key={org.id}
              org={org}
              bookings={bookings}
              day={day}
              onSelect={() => onOpen(org, day)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title={invalid ? "Choose an available date" : "No matching branches"}
          description={
            invalid
              ? "Select December 21, 2026 or later."
              : "Try another city, service or date."
          }
          action={
            <button className="btn secondary" type="button" onClick={clear}>
              Clear filters
            </button>
          }
        />
      )}
    </div>
  );
}
