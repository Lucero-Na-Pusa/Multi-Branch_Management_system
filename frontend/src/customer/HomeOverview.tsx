import { useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CalendarPlus,
} from "lucide-react";
import type { Branch, Organization } from "../components/booking";
import { organizations, type Visit } from "../demo/fixtures";
import { OrganizationMark } from "../components/booking";
import { firstDay } from "../demo/directory";

type OverviewProps = {
  upcoming: Visit[];
  onDay: (day: string) => void;
  history: Visit[];
  onDetails: (item: Visit) => void;
  onRepeat: (organization: Organization, branch: Branch) => void;
};

const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const legend = {
  Booked: "Upcoming",
  Done: "Completed",
  Cancelled: "Cancelled",
};
const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

function VisitCalendar({
  upcoming,
  onDay,
  history,
  onDetails,
}: Omit<OverviewProps, "onRepeat">) {
  const [offset, setOffset] = useState(0);
  const [year, month] = (upcoming[0]?.day ?? firstDay).split("-").map(Number);
  const first = new Date(year, month - 1 + offset, 1);
  const count = new Date(year, month + offset, 0).getDate();
  const title = monthFormat.format(first);
  const key =
    first.getFullYear() +
    "-" +
    String(first.getMonth() + 1).padStart(2, "0") +
    "-";
  const visits = [...upcoming, ...history].filter((item) =>
    item.day.startsWith(key),
  );
  return (
    <section className="visit-calendar" aria-label="Appointment calendar">
      <div className="between">
        <h3 aria-live="polite">{title}</h3>
        <div className="row">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setOffset((n) => n - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setOffset((n) => n + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="days">
        {weekdays.map((day) => (
          <small key={day}>{day}</small>
        ))}
        {Array.from({ length: first.getDay() }, (_, i) => (
          <span key={"pad" + i} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const day = i + 1;
          const sameDay = visits.filter((v) => Number(v.day.slice(-2)) === day);
          const visit = sameDay[0];
          return visit ? (
            <button
              key={day}
              type="button"
              data-status={visit.status}
              className={sameDay.length > 1 ? "multiple" : undefined}
              aria-label={
                sameDay.length > 1
                  ? visit.date + ", " + sameDay.length + " appointments"
                  : [visit.date, visit.organization, visit.status].join(", ")
              }
              onClick={() =>
                sameDay.length > 1 ? onDay(visit.day) : onDetails(visit)
              }
            >
              {day}
            </button>
          ) : (
            <span key={day}>{day}</span>
          );
        })}
      </div>
      <div className="calendar-key">
        {offset !== 0 ? (
          <button type="button" onClick={() => setOffset(0)}>
            {upcoming.length
              ? "Back to next appointment"
              : "Back to this month"}
          </button>
        ) : (
          Array.from(new Set(visits.map((visit) => visit.status))).map(
            (status) => (
              <span key={status} data-status={status}>
                {legend[status]}
              </span>
            ),
          )
        )}
      </div>
    </section>
  );
}

export function HomeOverview({
  upcoming,
  onDay,
  history,
  onDetails,
  onRepeat,
}: OverviewProps) {
  const recent = history.filter((visit) => visit.status === "Done").slice(0, 3);
  return (
    <div className="overview">
      <section className="recent">
        <div className="between">
          <h2>Recent visits</h2>
          <a href="#history" className="open-app row">
            Full history <ArrowRight />
          </a>
        </div>
        {recent.length ? (
          recent.map((visit) => {
            const org = organizations.find(
              (item) => item.id === visit.organizationId,
            );
            const branch = org?.branches.find(
              (item) => item.id === visit.branchId,
            );
            return (
              <div className="recent-visit" key={visit.id}>
                <button
                  type="button"
                  onClick={() => onDetails(visit)}
                  className="visit-info"
                >
                  <OrganizationMark id={visit.organizationId} />
                  <span>
                    <strong>{visit.organization}</strong>
                    <small>{visit.branch}</small>
                    <small>{visit.date}</small>
                  </span>
                </button>
                {org && branch && (
                  <button
                    type="button"
                    className="btn secondary repeat"
                    aria-label={
                      "Book again at " +
                      visit.organization +
                      ", " +
                      visit.branch
                    }
                    onClick={() => onRepeat(org, branch)}
                  >
                    <CalendarPlus />
                    <span>Book again</span>
                  </button>
                )}
              </div>
            );
          })
        ) : (
          <p>Your completed visits will appear here.</p>
        )}
      </section>
      <VisitCalendar
        key={upcoming[0]?.day ?? firstDay}
        upcoming={upcoming}
        onDay={onDay}
        history={history}
        onDetails={onDetails}
      />
    </div>
  );
}
