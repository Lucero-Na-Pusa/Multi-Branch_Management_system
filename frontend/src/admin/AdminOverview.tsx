import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarDays,
  Layers,
  MapPin,
  Plus,
  UsersRound,
} from "lucide-react";
import {
  Button,
  DataTable,
  EmptyState,
  OrganizationMark,
  Select,
  StatusBadge,
} from "../components";
import { type Appointments } from "../customer/useAppointments";
import { firstDay } from "../demo/directory";
import { weeklyVolume } from "./seed";
import type { AdminStore } from "./useAdminStore";

export function AdminOverview({
  store,
  appointments,
  onNavigate,
}: {
  store: AdminStore;
  appointments: Appointments;
  onNavigate: (hash: string, orgId?: string, branchId?: string) => void;
}) {
  const [orgFilter, setOrgFilter] = useState("");
  const { data } = store;

  const selectedOrg = data.organizations.find((org) => org.id === orgFilter);
  const visibleOrgs = selectedOrg ? [selectedOrg] : data.organizations;
  const visibleOrgIds = new Set(visibleOrgs.map((org) => org.id));

  const visibleBranches = data.branches.filter((branch) =>
    visibleOrgIds.has(branch.organizationId),
  );
  const visibleBranchIds = new Set(visibleBranches.map((branch) => branch.id));

  const visibleBranchServices = data.branchServices.filter((bs) =>
    visibleBranchIds.has(bs.branchId),
  );
  const activeBranchServices = visibleBranchServices.filter(
    (bs) => bs.isActive,
  );

  const avgPrice = activeBranchServices.length
    ? Math.round(
        activeBranchServices.reduce((sum, item) => sum + item.price, 0) /
          activeBranchServices.length,
      )
    : 0;

  // Booking branch IDs are local to an organization. The admin fixtures
  // qualify them with the organization ID (e.g. smile-makati).
  const branchOwners = new Map(
    data.branches.map((branch) => [branch.id, branch.organizationId]),
  );
  const todaysBookings = appointments.bookings.filter(
    (item) =>
      item.day === firstDay &&
      branchOwners.get(`${item.organizationId}-${item.branchId}`) ===
        item.organizationId,
  );
  const relevantBookings = todaysBookings.filter((item) =>
    visibleOrgIds.has(item.organizationId),
  );
  const bookedCount = relevantBookings.filter(
    (item) => item.status === "Booked",
  ).length;
  const doneCount = relevantBookings.filter(
    (item) => item.status === "Done",
  ).length;
  const cancelledCount = relevantBookings.filter(
    (item) => item.status === "Cancelled",
  ).length;
  const totalBookings = relevantBookings.length;
  const completionRate = totalBookings
    ? Math.round((doneCount / totalBookings) * 100)
    : 0;

  const orgDistribution = data.organizations.map((org) => {
    const count = todaysBookings.filter(
      (b) => b.organizationId === org.id,
    ).length;
    const branchCount = data.branches.filter(
      (b) => b.organizationId === org.id,
    ).length;
    return { org, count, branchCount };
  });
  const maxOrgCount = Math.max(1, ...orgDistribution.map((item) => item.count));

  const scaleFactor = selectedOrg
    ? visibleBranches.length / Math.max(1, data.branches.length)
    : 1;
  const trend = weeklyVolume.map((entry) => ({
    day: entry.day,
    bookings: Math.round(entry.bookings * scaleFactor),
    completed: Math.round(entry.completed * scaleFactor),
  }));
  const maxTrend = Math.max(1, ...trend.map((entry) => entry.bookings));

  const visibleCities = new Set(
    visibleBranches.map((branch) => branch.city.trim()).filter(Boolean),
  );
  const visibleActivity = (
    selectedOrg
      ? data.activity.filter(
          (item) =>
            !item.organizationId || item.organizationId === selectedOrg.id,
        )
      : data.activity
  ).slice(0, 6);

  if (data.organizations.length === 0) {
    return (
      <EmptyState
        title="No organizations configured"
        description="Add an organization to track branches, service capacity, and live queue statistics."
        action={
          <Button onClick={() => onNavigate("#organizations")}>
            <Plus aria-hidden />
            Add organization
          </Button>
        }
      />
    );
  }

  return (
    <div className="admin-overview stack">
      <div className="between admin-filter-bar">
        <Select
          label="Filter organization"
          value={orgFilter}
          onChange={(event) => setOrgFilter(event.target.value)}
        >
          <option value="">
            All organizations ({data.organizations.length})
          </option>
          {data.organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name}
            </option>
          ))}
        </Select>
        <div className="row admin-quick-actions">
          <Button
            variant="secondary"
            onClick={() => onNavigate("#organizations")}
          >
            <Plus aria-hidden />
            Add organization
          </Button>
          <Button
            variant="secondary"
            onClick={() => onNavigate("#branches", orgFilter || undefined)}
          >
            <MapPin aria-hidden />
            Add branch
          </Button>
          <a className="btn primary" href="customer.html#staff">
            Open staff queue <ArrowUpRight aria-hidden />
          </a>
        </div>
      </div>

      <section className="kpi-grid" aria-label="Key metrics">
        <article className="kpi-card">
          <div className="between">
            <span>Organizations</span>
            <Building2 aria-hidden />
          </div>
          <strong>{visibleOrgs.length}</strong>
          <small>
            {selectedOrg
              ? selectedOrg.category
              : `${new Set(data.organizations.map((o) => o.category)).size} service categories`}
          </small>
        </article>
        <article className="kpi-card">
          <div className="between">
            <span>Branches</span>
            <MapPin aria-hidden />
          </div>
          <strong>{visibleBranches.length}</strong>
          <small>
            {visibleCities.size} {visibleCities.size === 1 ? "city" : "cities"}{" "}
            covered
          </small>
        </article>
        <article className="kpi-card">
          <div className="between">
            <span>Active services</span>
            <Layers aria-hidden />
          </div>
          <strong>{activeBranchServices.length}</strong>
          <small>
            {visibleBranchServices.length} configured · ₱{avgPrice} avg
          </small>
        </article>
        <article className="kpi-card">
          <div className="between">
            <span>Live queue entries</span>
            <UsersRound aria-hidden />
          </div>
          <strong>{totalBookings}</strong>
          <small>
            {bookedCount} active · {completionRate}% completed
          </small>
        </article>
      </section>

      <div className="analytics-grid">
        <section className="panel stack" aria-labelledby="org-volume-title">
          <div className="between">
            <h2 id="org-volume-title">Queue load by organization</h2>
            <small>Sample day · Dec 21, 2026</small>
          </div>
          <ul className="bar-list">
            {orgDistribution.map(({ org, count, branchCount }) => {
              const widthPercent = Math.round((count / maxOrgCount) * 100);
              const selected = orgFilter === org.id;
              return (
                <li
                  key={org.id}
                  className={selected ? "bar-row selected" : "bar-row"}
                >
                  <div className="between bar-label">
                    <button
                      type="button"
                      className="bar-org-btn row"
                      onClick={() =>
                        setOrgFilter((prev) => (prev === org.id ? "" : org.id))
                      }
                    >
                      <OrganizationMark id={org.id} />
                      <span>
                        <strong>{org.name}</strong>
                        <small>
                          {branchCount}{" "}
                          {branchCount === 1 ? "branch" : "branches"}
                        </small>
                      </span>
                    </button>
                    <strong className="metric-num">{count}</strong>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <span style={{ width: `${widthPercent}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <div className="stack analytics-side">
          <section className="panel stack" aria-labelledby="status-mix-title">
            <div className="between">
              <h2 id="status-mix-title">Queue status breakdown</h2>
              <small>{totalBookings} total</small>
            </div>
            <div
              className="segmented-bar"
              role="img"
              aria-label={`Booked ${bookedCount}, Done ${doneCount}, Cancelled ${cancelledCount}`}
            >
              {totalBookings > 0 ? (
                <>
                  {bookedCount > 0 && (
                    <span
                      className="seg-booked"
                      style={{ flexGrow: bookedCount }}
                    />
                  )}
                  {doneCount > 0 && (
                    <span
                      className="seg-done"
                      style={{ flexGrow: doneCount }}
                    />
                  )}
                  {cancelledCount > 0 && (
                    <span
                      className="seg-cancelled"
                      style={{ flexGrow: cancelledCount }}
                    />
                  )}
                </>
              ) : (
                <span className="seg-empty" style={{ flexGrow: 1 }} />
              )}
            </div>
            <div className="status-breakdown-grid">
              <div className="status-cell">
                <StatusBadge status="Booked" />
                <strong>{bookedCount}</strong>
              </div>
              <div className="status-cell">
                <StatusBadge status="Done" />
                <strong>{doneCount}</strong>
              </div>
              <div className="status-cell">
                <StatusBadge status="Cancelled" />
                <strong>{cancelledCount}</strong>
              </div>
            </div>
          </section>

          <section className="panel stack" aria-labelledby="weekly-trend-title">
            <div className="between">
              <h2 id="weekly-trend-title">Weekly booking demand</h2>
              <span className="row">
                <CalendarDays aria-hidden />
                <small>Sample week</small>
              </span>
            </div>
            <div className="trend-chart" role="list">
              {trend.map((item) => {
                const heightPct = Math.round((item.bookings / maxTrend) * 100);
                const donePct = Math.round(
                  (item.completed / Math.max(1, item.bookings)) * 100,
                );
                return (
                  <div
                    key={item.day}
                    className="trend-col"
                    role="listitem"
                    aria-label={`${item.day}: ${item.bookings} bookings, ${item.completed} completed`}
                  >
                    <small className="metric-num">{item.bookings}</small>
                    <div className="trend-bar-track">
                      <span
                        className="trend-bar-total"
                        style={{ height: `${heightPct}%` }}
                      >
                        <span
                          className="trend-bar-done"
                          style={{ height: `${donePct}%` }}
                        />
                      </span>
                    </div>
                    <span>{item.day}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <div className="overview-bottom">
        <section
          className="panel stack"
          aria-labelledby="branch-readiness-title"
        >
          <div className="between">
            <h2 id="branch-readiness-title">Branch readiness</h2>
            <Button
              variant="ghost"
              onClick={() => onNavigate("#branches", orgFilter || undefined)}
            >
              Manage branches
            </Button>
          </div>
          <DataTable
            caption="Branch operational readiness"
            rows={visibleBranches}
            rowKey={(branch) => branch.id}
            empty={
              <EmptyState
                title="No branches yet"
                description="Add a branch under this organization to configure services and hours."
                action={
                  <Button
                    variant="secondary"
                    onClick={() =>
                      onNavigate("#branches", orgFilter || undefined)
                    }
                  >
                    Add branch
                  </Button>
                }
              />
            }
            columns={[
              {
                key: "branch",
                title: "Branch",
                render: (branch) => {
                  const org = data.organizations.find(
                    (o) => o.id === branch.organizationId,
                  );
                  return (
                    <div>
                      <strong>{branch.name}</strong>
                      <small className="table-sub">
                        {org?.name ?? "Organization"} · {branch.city}
                      </small>
                    </div>
                  );
                },
              },
              {
                key: "services",
                title: "Services",
                render: (branch) => {
                  const active = data.branchServices.filter(
                    (bs) => bs.branchId === branch.id && bs.isActive,
                  ).length;
                  return `${active} active`;
                },
              },
              {
                key: "hours",
                title: "Open days",
                render: (branch) => {
                  const days = new Set(
                    data.operatingHours
                      .filter((oh) => oh.branchId === branch.id)
                      .map((oh) => oh.weekday),
                  ).size;
                  return days ? `${days} days` : "Closed";
                },
              },
              {
                key: "staff",
                title: "Staff",
                render: (branch) => {
                  const staffCount = data.staffAssignments.filter(
                    (sa) => sa.branchId === branch.id,
                  ).length;
                  return staffCount > 0 ? (
                    `${staffCount} assigned`
                  ) : (
                    <span className="warn-pill">0 staff</span>
                  );
                },
              },
              {
                key: "manage",
                title: "Setup",
                render: (branch) => (
                  <Button
                    variant="ghost"
                    aria-label={`Configure ${branch.name}`}
                    onClick={() =>
                      onNavigate("#services", branch.organizationId, branch.id)
                    }
                  >
                    Configure
                  </Button>
                ),
              },
            ]}
          />
        </section>

        <section
          className="panel stack"
          aria-labelledby="recent-activity-title"
        >
          <div className="between">
            <h2 id="recent-activity-title" className="row">
              <Activity aria-hidden />
              Recent admin activity
            </h2>
          </div>
          {visibleActivity.length ? (
            <ul className="activity-feed">
              {visibleActivity.map((event) => (
                <li key={event.id}>
                  <div>
                    <strong>{event.title}</strong>
                    <small>{event.detail}</small>
                  </div>
                  <small className="activity-time">{event.timestamp}</small>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No recent changes"
              description="Updates to organizations, branches, or staff appear here."
            />
          )}
        </section>
      </div>
    </div>
  );
}
