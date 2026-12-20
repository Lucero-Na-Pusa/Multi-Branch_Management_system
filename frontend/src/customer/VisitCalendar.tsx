import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const legend = {
  Booked: "Upcoming",
  Done: "Completed",
  Cancelled: "Cancelled",
  Missed: "Missed",
};
const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

type DayVisit = {
  day: string;
  date: string;
  organization: string;
  status: keyof typeof legend;
};
export function VisitCalendar<T extends DayVisit>({
  baseDay,
  upcoming,
  onDay,
  history,
  onDetails,
}: {
  baseDay: string;
  upcoming: T[];
  history: T[];
  onDay: (day: string) => void;
  onDetails: (visit: T) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [year, month] = (upcoming[0]?.day ?? baseDay).split("-").map(Number);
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
