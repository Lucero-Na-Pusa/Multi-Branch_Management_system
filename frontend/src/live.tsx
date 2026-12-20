import { Inbox, type Notice } from "./liveOperations";
import { AccountForms, Recovery, WalkIn, recoveryMode } from "./liveFeatures";
import { Summary, Pending } from "./liveSummary";
import { api, useRead, type Action } from "./liveApi";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { CalendarDays, Clock3, LogOut, MapPin } from "lucide-react";
import { fetchDirectory, type DirectoryBranch } from "./customer/directoryApi";
import { Admin } from "./liveAdmin";
import mark from "../../docs/identity-v2/pila.svg";
import "./styles/tokens.css";
import "./styles/components.css";
import "./styles/customer.css";
import "./styles/live.css";
import { AuthPreview } from "./auth/AuthPreview";
import { VisitCalendar } from "./customer/VisitCalendar";
import {
  Bell,
  Compass,
  Users,
  Settings,
  UserRound,
  Ticket,
  History,
} from "lucide-react";

type Place = { id: string; name: string };
type User = Place & {
  email: string;
  memberships: { role: string; organization: Place }[];
  staffAssignments: { branch: Place & { organizationId: string } }[];
};
type Entry = {
  id: string;
  queueNumber: number;
  walkInName?: string;
  walkInContact?: string;
  status: string;
  branchService: { service: { name: string } };
};
type Visit = {
  cancelUntil: string;
  checkInUntil: string;
  branchServiceId: string;
  id: string;
  scheduledAt: string;
  status: string;
  branchService: { service: { name: string }; branch: { name: string } };
  queueEntry: Pick<Entry, "queueNumber" | "status"> | null;
  ahead?: number;
};
function visitPriority(v: Visit) {
  if (v.queueEntry?.status === "SERVING") return 0;
  if (v.queueEntry?.status === "WAITING") return 1;
  return v.status === "CONFIRMED" ? 2 : 3;
}
const today = () =>
  new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const clock = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  hour: "numeric",
  minute: "2-digit",
});
const time = (iso: string) => clock.format(new Date(iso));
const label = (s: string) => s[0] + s.slice(1).toLowerCase();

function preference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function App() {
  const [dark, setDark] = useState(
    () => preference("pila-ui-theme") === "dark",
  );
  const [storageError, setStorageError] = useState(false);
  function theme() {
    setDark(!dark);
    try {
      localStorage.setItem("pila-ui-theme", dark ? "light" : "dark");
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const [version, refresh] = useState(0);
  const [notice, notify] = useState("");
  const [displayName, rename] = useState("");
  const [auth, setAuth] = useState(0);
  const { value: user, error: loadError } = useRead<User | null>("/me", auth);
  const notices = useRead<Notice[]>(user ? "/notices" : "", version, true);
  const [register, toggle] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, select] = useState("Appointments");
  const [organizationId, switchOrg] = useState("");
  const act: Action = async (path, body) => {
    if (busy) return false;
    notify("");
    setBusy(true);
    setError("");
    try {
      const result = await api<{
        message?: string;
        organizationId?: string | null;
      }>(path, body);
      notify(result.message ?? "");
      if (result.organizationId !== undefined) {
        switchOrg(result.organizationId ?? "");
        if (!result.organizationId && admins.length <= 1) select("Account");
        setAuth((a) => a + 1);
      }
      if (["/login", "/logout", "/register"].includes(path)) {
        switchOrg("");
        rename("");
        toggle(false);
        select("Appointments");
        setAuth((a) => a + 1);
      }
      refresh((v) => v + 1);
      return true;
    } catch (e) {
      // Reloading admin data unmounts the form and discards unsaved edits.
      // Other workspaces still need fresh availability after conflicts.
      if (!path.startsWith("/admin/")) refresh((v) => v + 1);
      setError(e instanceof Error ? e.message : "Please retry.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const admins = user?.memberships.filter((m) => m.role === "ADMIN") ?? [];
  const currentOrg =
    admins.find((m) => m.organization.id === organizationId)?.organization ??
    admins[0]?.organization;
  const staff =
    user?.staffAssignments.filter((a) =>
      user.memberships.some(
        (m) =>
          m.role === "STAFF" && m.organization.id === a.branch.organizationId,
      ),
    ) ?? [];
  useEffect(() => {
    if (user) {
      document.title = tab + " · Pila";
      document
        .getElementById("workspace-title")
        ?.focus({ preventScroll: true });
    }
  }, [user, tab]);
  if (recoveryMode) return <Recovery />;
  if (user === null)
    return (
      <AuthPreview
        dark={dark}
        toggleTheme={theme}
        register={register}
        live={{
          submit: act,
          notice,
          busy,
          error,
          switchMode: () => {
            notify("");
            toggle(!register);
            setError("");
          },
        }}
      />
    );
  const pages = [
    { name: "Appointments", icon: CalendarDays },
    { name: "Explore", icon: Compass },
    { name: "History", icon: History },
    ...(staff.length ? [{ name: "Staff queue", icon: Users }] : []),
    ...(admins.length ? [{ name: "Administration", icon: Settings }] : []),
    { name: "Notifications", icon: Bell },
    { name: "Account", icon: UserRound },
  ];
  function navigate(name: string) {
    notify("");
    select(name);
    setError("");
    window.scrollTo(0, 0);
  }
  return (
    <main className="portal stack">
      <header className="between">
        <a href="/app" className="row">
          <img width="44" src={mark} alt="" />
          Pila
        </a>
        {user ? (
          <div className="row">
            <span>{displayName || user.name}</span>
            <button className="quiet" onClick={() => act("/logout", {})}>
              <LogOut />
              Sign out
            </button>
          </div>
        ) : (
          <a href="/directory">Browse branches</a>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {notice && user && <p role="status">{notice}</p>}{" "}
      {busy && <p role="status">Saving…</p>}
      <fieldset disabled={busy} aria-busy={busy}>
        {loadError ? (
          <button onClick={() => setAuth((a) => a + 1)}>
            Retry sign-in check
          </button>
        ) : user === undefined ? (
          <p role="status">Checking sign-in…</p>
        ) : (
          <div className="workspace">
            <nav aria-label="Workspace">
              {pages.map(({ name, icon: Icon }) => (
                <button
                  key={name}
                  aria-description={
                    name === "Notifications" &&
                    notices.value?.some((n) => !n.readAt)
                      ? "Unread notifications"
                      : undefined
                  }
                  aria-pressed={tab === name}
                  className={tab === name ? "" : "quiet"}
                  onClick={() => navigate(name)}
                >
                  <Icon aria-hidden />
                  {name}
                  {name === "Notifications" &&
                    notices.value?.some((n) => !n.readAt) && (
                      <span aria-hidden="true">●</span>
                    )}
                </button>
              ))}
            </nav>
            <div className="stack live-body">
              <h1 id="workspace-title" tabIndex={-1}>
                {tab}
              </h1>
              {tab === "Notifications" ? (
                <Inbox
                  items={notices.value}
                  error={notices.error}
                  retry={notices.retry}
                  act={act}
                />
              ) : tab === "Account" ? (
                <section className="panel stack">
                  <div className="row">
                    <span className="avatar">
                      {(displayName || user.name).slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <h2>{displayName || user.name}</h2>
                      <p>{user.email}</p>
                    </div>
                  </div>
                  {user.memberships.map((m) => (
                    <p key={m.organization.id + m.role}>
                      {m.organization.name} · {label(m.role)}
                    </p>
                  ))}
                  {staff.map(({ branch }) => (
                    <p key={branch.id}>Assigned to {branch.name}</p>
                  ))}
                  <AccountForms rename={rename} />
                  <div className="between">
                    <h3>Appearance</h3>
                    <button aria-pressed={dark} onClick={theme}>
                      Dark mode
                    </button>
                  </div>
                  <small>
                    {storageError
                      ? "Theme changes only last until reload."
                      : "Theme applies to all accounts on this browser."}
                  </small>
                </section>
              ) : ["Appointments", "Explore", "History"].includes(tab) ? (
                <Customer
                  tab={tab}
                  navigate={navigate}
                  act={act}
                  version={version}
                />
              ) : tab === "Staff queue" ? (
                staff.map(({ branch }) => (
                  <Queue
                    key={branch.id}
                    branch={branch}
                    act={act}
                    version={version}
                  />
                ))
              ) : (
                currentOrg && (
                  <>
                    {admins.length > 1 && (
                      <label>
                        Manage organization
                        <select
                          value={currentOrg.id}
                          onChange={(e) => {
                            switchOrg(e.target.value);
                            setError("");
                          }}
                        >
                          {admins.map(({ organization: o }) => (
                            <option value={o.id} key={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <Admin
                      key={currentOrg.id}
                      org={currentOrg.id}
                      email={user.email}
                      act={act}
                      version={version}
                    />
                  </>
                )
              )}
            </div>
          </div>
        )}
      </fieldset>
    </main>
  );
}
type Props = { act: Action; version: number };
const manilaDay = (iso: string) =>
  new Date(Date.parse(iso) + 28800000).toISOString().slice(0, 10);
function Customer({
  act,
  version,
  tab,
  navigate,
}: Props & { tab: string; navigate: (name: string) => void }) {
  const [query, search] = useState("");
  const [day, filterDay] = useState("");
  const [draft, review] = useState("");
  const [notice, announce] = useState("");
  const explore = tab === "Explore";
  const history = tab === "History";
  useEffect(() => {
    filterDay("");
    review("");
    search("");
    announce("");
  }, [tab]);
  const [list, set] = useState<DirectoryBranch[]>();
  const [directoryVersion, reload] = useState(0);
  const [failed, fail] = useState(false);
  const [offer, choose] = useState("");
  const [date, change] = useState(today);
  const {
    value: slots,
    error,
    retry,
  } = useRead<string[]>(
    history
      ? ""
      : offer &&
          date &&
          "/slots?branchServiceId=" +
            encodeURIComponent(offer) +
            "&date=" +
            date,
    version,
    true,
  );
  const visits = useRead<Visit[]>("/bookings", version, true);
  useEffect(() => {
    const controller = new AbortController();
    fetchDirectory(
      AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
    )
      .then(set)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [directoryVersion]);
  const options =
    list?.flatMap((b) =>
      b.services.map((service) => ({ branch: b, service })),
    ) ?? [];
  const selected = options.find((o) => o.service.branchServiceId === offer);
  const results = options.filter(({ branch: b, service: s }) =>
    query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) =>
        [b.name, b.address, b.organization.name, s.name]
          .join(" ")
          .toLowerCase()
          .includes(word),
      ),
  );
  const records = visits.value ?? [];
  const calendar = records.map((v) => ({
    day: manilaDay(v.scheduledAt),
    date: manilaDay(v.scheduledAt),
    organization: v.branchService.branch.name,
    status:
      v.status === "CONFIRMED"
        ? ("Booked" as const)
        : v.status === "COMPLETED"
          ? ("Done" as const)
          : v.status === "MISSED"
            ? ("Missed" as const)
            : ("Cancelled" as const),
  }));
  const upcoming = calendar.filter((v) => v.status === "Booked").reverse();
  const visible = records.filter((v) =>
    history
      ? v.status !== "CONFIRMED"
      : day
        ? manilaDay(v.scheduledAt) === day
        : true,
  );
  function pick(id: string) {
    choose(id);
    review("");
    announce("");
  }
  return (
    <div
      className={
        history ? "stack" : explore ? "columns" : "columns appointments"
      }
    >
      {!history && (
        <section className="panel stack">
          {explore && (
            <>
              <label>
                Search branches and services
                <input
                  type="search"
                  placeholder="Branch, address or service"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {list && !results.length && (
                <p role="status">No matching services.</p>
              )}
              {results.map(({ branch: b, service: s }) => (
                <button
                  key={s.branchServiceId}
                  className="place quiet"
                  aria-pressed={offer === s.branchServiceId}
                  onClick={() => {
                    pick(s.branchServiceId);
                    document.getElementById("booking-service")?.focus();
                  }}
                >
                  <MapPin aria-hidden />
                  <span>
                    {b.organization.name} · {b.name}
                    <br />
                    {s.name} · {s.durationMinutes} min
                    <br />
                    <small>{b.address}</small>
                  </span>
                </button>
              ))}
            </>
          )}
          <h2>Book a visit</h2>
          <label>
            Branch and service
            <select
              id="booking-service"
              disabled={!list}
              value={offer}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="">Choose a service</option>
              {list?.map((b) =>
                b.services.map((s) => (
                  <option key={s.branchServiceId} value={s.branchServiceId}>
                    {b.organization.name} · {b.name} · {s.name} (
                    {s.durationMinutes} min)
                  </option>
                )),
              )}
            </select>
          </label>
          {!list ? (
            <Pending
              name="directory"
              error={failed ? "failed" : undefined}
              retry={() => {
                fail(false);
                reload((n) => n + 1);
              }}
            />
          ) : list && !list.some((b) => b.services.length) ? (
            <p>No services available.</p>
          ) : null}
          {list
            ?.filter((b) => b.services.some((s) => s.branchServiceId === offer))
            .map((b) => (
              <div key={b.id}>
                <p className="row">
                  <MapPin />
                  {b.address}
                </p>
                {b.operatingHours.map((h) => (
                  <small key={h.weekday + h.opensAt}>
                    {label(h.weekday)} {h.opensAt}–{h.closesAt}{" "}
                  </small>
                ))}
              </div>
            ))}
          <label>
            Date · Manila time
            <input
              type="date"
              value={date}
              min={today()}
              max={new Date(Date.now() + 90 * 86400000 + 28800000)
                .toISOString()
                .slice(0, 10)}
              onChange={(e) => {
                change(e.target.value);
                review("");
                announce("");
              }}
            />
          </label>
          {offer && (
            <div className="stack">
              <h3>Choose a time</h3>
              <div className="row">
                {!date ? (
                  "Choose a date."
                ) : !slots ? (
                  <Pending name="times" error={error} retry={retry} />
                ) : slots.length ? (
                  slots.map((s) => (
                    <button
                      key={s}
                      aria-pressed={draft === s}
                      onClick={() => {
                        review(s);
                        announce("");
                      }}
                    >
                      {time(s)}
                    </button>
                  ))
                ) : (
                  "No openings on this date."
                )}
              </div>
            </div>
          )}
          {draft && selected && (
            <div className="review stack" aria-live="polite">
              <h3>Review booking</h3>
              <p>
                {selected.branch.name} · {selected.service.name}
              </p>
              <p>
                {date} · {time(draft)} Manila
              </p>
              {slots && !slots.includes(draft) && (
                <p role="alert">This time is unavailable. Choose another.</p>
              )}
              <div className="row">
                <button
                  disabled={!slots?.includes(draft)}
                  onClick={async () => {
                    if (
                      await act("/bookings", {
                        branchServiceId: offer,
                        scheduledAt: draft,
                      })
                    ) {
                      review("");
                      announce("Visit booked.");
                      filterDay("");
                    }
                  }}
                >
                  Confirm booking
                </button>
                <button className="quiet" onClick={() => review("")}>
                  Edit
                </button>
              </div>
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
        </section>
      )}
      <section className="stack visits">
        <h2>{history ? "Past and cancelled visits" : "My visits"}</h2>
        {history && failed && (
          <Pending
            name="directory"
            error="failed"
            retry={() => {
              fail(false);
              reload((n) => n + 1);
            }}
          />
        )}
        {!history && visits.value && (
          <div className="panel">
            <VisitCalendar
              baseDay={today()}
              upcoming={upcoming}
              history={calendar.filter((i) => i.status !== "Booked")}
              onDay={filterDay}
              onDetails={(v) => filterDay(v.day)}
            />
          </div>
        )}
        {!history && day && (
          <button className="quiet" onClick={() => filterDay("")}>
            {day} · Show all visits
          </button>
        )}
        {visits.value && (
          <Summary
            counts={{
              Booked: visits.value.filter(
                (v) => v.status === "CONFIRMED" && !v.queueEntry,
              ).length,
              "In queue": visits.value.filter((v) => visitPriority(v) < 2)
                .length,
              Completed: visits.value.filter((v) => v.status === "COMPLETED")
                .length,
            }}
          />
        )}
        {!visits.value ? (
          <Pending name="visits" {...visits} />
        ) : !visible.length ? (
          <div className="panel stack">
            <CalendarDays />
            {history ? "No past visits." : "No visits to show."}
            <button onClick={() => navigate("Explore")}>Find a service</button>
          </div>
        ) : (
          [...visible]
            .sort(
              (a, b) =>
                visitPriority(a) - visitPriority(b) ||
                (visitPriority(a) === 2
                  ? a.scheduledAt.localeCompare(b.scheduledAt)
                  : 0),
            )
            .map((v) => (
              <article
                className={
                  visitPriority(v) < 2
                    ? "panel stack active-ticket"
                    : "panel stack"
                }
                key={v.id}
              >
                <h3>
                  {v.branchService.service.name} · {v.branchService.branch.name}
                </h3>
                <p className="row">
                  <Clock3 />
                  {new Date(v.scheduledAt).toLocaleDateString("en-PH", {
                    timeZone: "Asia/Manila",
                    dateStyle: "medium",
                  })}{" "}
                  · {time(v.scheduledAt)}
                </p>
                {visitPriority(v) < 2 && (
                  <div className="ticket-number">
                    <span>Queue number</span>
                    <b>#{v.queueEntry?.queueNumber}</b>
                  </div>
                )}
                <strong className="ticket-status row" aria-live="polite">
                  <Ticket aria-hidden />
                  {v.queueEntry
                    ? "Ticket #" +
                      v.queueEntry.queueNumber +
                      " · " +
                      label(v.queueEntry.status)
                    : label(v.status)}
                </strong>
                {v.status === "MISSED" && v.queueEntry && (
                  <small>
                    Missed visit · Staff can recall skipped tickets on the same
                    day.
                  </small>
                )}
                {v.ahead !== undefined && (
                  <small>
                    {v.ahead === 0 ? "Next in line" : v.ahead + " ahead of you"}
                  </small>
                )}
                {history &&
                  ["COMPLETED", "CANCELLED", "MISSED"].includes(v.status) && (
                    <div>
                      {list &&
                      !options.some(
                        (o) => o.service.branchServiceId === v.branchServiceId,
                      ) ? (
                        <small>
                          This service is no longer available at this branch.
                        </small>
                      ) : (
                        <button
                          className="quiet"
                          disabled={!list}
                          onClick={() => {
                            pick(v.branchServiceId);
                            change(today());
                            navigate("Appointments");
                          }}
                        >
                          Book again
                        </button>
                      )}
                    </div>
                  )}
                {v.status === "CONFIRMED" &&
                  v.queueEntry?.status !== "SERVING" && (
                    <div className="row">
                      {!v.queueEntry &&
                        Date.now() <= Date.parse(v.checkInUntil) &&
                        new Date(Date.parse(v.scheduledAt) + 28800000)
                          .toISOString()
                          .startsWith(today()) && (
                          <button
                            onClick={() =>
                              act("/bookings/" + v.id + "/check-in", {})
                            }
                          >
                            Check in
                          </button>
                        )}
                      <small>
                        Cancel before{" "}
                        {new Date(v.cancelUntil).toLocaleString("en-PH", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Manila",
                        })}{" "}
                        · Check in by {time(v.checkInUntil)} Manila
                      </small>
                      <button
                        disabled={Date.now() >= Date.parse(v.cancelUntil)}
                        className="quiet"
                        onClick={() =>
                          confirm("Cancel this appointment?") &&
                          act("/bookings/" + v.id + "/cancel", {})
                        }
                      >
                        Cancel visit
                      </button>
                    </div>
                  )}
              </article>
            ))
        )}
      </section>
    </div>
  );
}
function Queue({ branch, version, act }: Props & { branch: Place }) {
  const [query, search] = useState("");
  const path = "/queue/" + encodeURIComponent(branch.id);
  const { value, error, retry } = useRead<Entry[]>(path, version, true);
  const matches = value?.filter((e) =>
    (
      "#" +
      e.queueNumber +
      " " +
      e.branchService.service.name +
      " " +
      (e.walkInName ?? "")
    )
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <section className="panel stack">
      <h2>{branch.name}</h2>
      {value && (
        <Summary
          counts={{
            Waiting: value.filter((e) => e.status === "WAITING").length,
            Serving: value.filter((e) => e.status === "SERVING").length,
          }}
        />
      )}
      <WalkIn branch={branch.id} act={act} />{" "}
      <label>
        Find a ticket
        <input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Number, visitor or service"
        />
      </label>
      {!value ? (
        <Pending name="queue" error={error} retry={retry} />
      ) : !value.length ? (
        "No one is waiting."
      ) : !matches?.length ? (
        <p role="status">No matching tickets.</p>
      ) : (
        matches.map((e) => (
          <div className="between queue-item" key={e.id}>
            <strong>
              #{e.queueNumber} · {e.branchService.service.name} ·{" "}
              {label(e.status)}
              {e.walkInName && (
                <small className="walk-name">
                  {e.walkInName} {e.walkInContact}
                </small>
              )}
            </strong>
            <div
              className="row"
              role="group"
              aria-label={"Ticket " + e.queueNumber}
            >
              {(e.status === "WAITING"
                ? ["SERVING", "SKIPPED", "CANCELLED"]
                : e.status === "SKIPPED"
                  ? ["RECALL"]
                  : ["COMPLETED"]
              ).map((status) => (
                <button
                  key={status}
                  className={
                    status === "SKIPPED" || status === "CANCELLED"
                      ? "quiet"
                      : ""
                  }
                  disabled={
                    status === "SERVING" &&
                    value.some((v) => v.status === "SERVING")
                  }
                  onClick={() => {
                    if (
                      (status === "SKIPPED" || status === "CANCELLED") &&
                      !confirm(
                        (status === "SKIPPED"
                          ? "Skip until recalled today? Ticket #"
                          : "Cancel this visit and remove ticket #") +
                          e.queueNumber +
                          "?",
                      )
                    )
                      return;
                    void act(path, { entryId: e.id, status });
                  }}
                >
                  {
                    {
                      SERVING: "Serve",
                      SKIPPED: "Skip",
                      RECALL: "Recall",
                      CANCELLED: "Cancel",
                      COMPLETED: "Complete",
                    }[status]
                  }
                </button>
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
