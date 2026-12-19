import { VisitCalendar } from "./VisitCalendar";
import { ArrowRight, CalendarPlus } from "lucide-react";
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
        baseDay={firstDay}
        key={upcoming[0]?.day ?? firstDay}
        upcoming={upcoming}
        onDay={onDay}
        history={history}
        onDetails={onDetails}
      />
    </div>
  );
}
