import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { OrganizationMark } from "../components/booking";
import { Button, EmptyState, SearchBar, StatusBadge } from "../components/ui";
import type { Visit } from "../demo/fixtures";

type VisitProps = { visits: Visit[]; onSelect: (visit: Visit) => void };
const filters = ["All", "Done", "Cancelled"] as const;

export function BookingHistory({ visits, onSelect }: VisitProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = visits.filter((item) => {
    const searchable = [
      item.organization,
      item.branch,
      item.service,
      item.id,
      item.date,
      item.day,
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
  const shown = matches.filter(
    (item) => filter === "All" || item.status === filter,
  );
  return (
    <>
      <div className="history-toolbar">
        <SearchBar
          value={query}
          onChange={setQuery}
          label="Search history"
          placeholder="Search bookings or ticket ID"
        />
        <div
          role="group"
          aria-label="Filter by status"
          className="history-filters"
        >
          {filters.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {value}{" "}
              <span>
                {value === "All"
                  ? matches.length
                  : matches.filter((v) => v.status === value).length}
              </span>
            </button>
          ))}
        </div>
      </div>
      <span className="sr-only" role="status">
        {shown.length} matching appointments
      </span>
      {shown.length ? (
        <VisitList visits={shown} onSelect={onSelect} />
      ) : (
        <EmptyState
          title="No matching appointments"
          description="Try another search or status."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setFilter("All");
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}
    </>
  );
}
export function VisitList({ visits, onSelect }: VisitProps) {
  return (
    <div className="past-list">
      {visits.map((item) => (
        <button
          key={item.id}
          type="button"
          className="past-row"
          onClick={() => onSelect(item)}
        >
          <OrganizationMark id={item.organizationId} />
          <span>
            <strong>{item.organization}</strong>
            <small>{item.branch}</small>
            <small>{item.service}</small>
          </span>
          <span className="past-date">
            {item.date}
            <small>
              {item.time}
              {item.status !== "Booked" && " · " + item.id}
            </small>
          </span>
          {item.status === "Booked" ? (
            <strong className="row-ticket">{item.id}</strong>
          ) : (
            <StatusBadge status={item.status} />
          )}
          <ArrowUpRight />
        </button>
      ))}
    </div>
  );
}
