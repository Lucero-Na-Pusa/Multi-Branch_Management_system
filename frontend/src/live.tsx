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
import "./styles/live.css";

type Place = { id: string; name: string };
type User = Place & {
  memberships: { role: string; organization: Place }[];
  staffAssignments: { branch: Place & { organizationId: string } }[];
};
type Entry = {
  id: string;
  queueNumber: number;
  status: string;
  branchService: { service: { name: string } };
};
type Visit = {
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

function App() {
  const [version, refresh] = useState(0);
  const [auth, setAuth] = useState(0);
  const { value: user, error: loadError } = useRead<User | null>("/me", auth);
  const [register, toggle] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, select] = useState("Appointments");
  const act: Action = async (path, body) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await api(path, body);
      if (["/login", "/logout", "/register"].includes(path)) {
        toggle(false);
        select("Appointments");
        setAuth((a) => a + 1);
      }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
      return false;
    } finally {
      setBusy(false);
      refresh((v) => v + 1);
    }
  };
  const admins = user?.memberships.filter((m) => m.role === "ADMIN") ?? [];
  const staff =
    user?.staffAssignments.filter((a) =>
      user.memberships.some(
        (m) =>
          m.role === "STAFF" && m.organization.id === a.branch.organizationId,
      ),
    ) ?? [];
  return (
    <main className="portal stack">
      <header className="between">
        <a href="/app" className="row">
          <img width="44" src={mark} alt="" />
          Pila
        </a>
        {user ? (
          <div className="row">
            {user.name}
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
      {busy && <p role="status">Saving…</p>}
      <fieldset disabled={busy} aria-busy={busy}>
        {loadError ? (
          <button onClick={() => setAuth((a) => a + 1)}>
            Retry sign-in check
          </button>
        ) : user === undefined ? (
          <p role="status">Checking sign-in…</p>
        ) : !user ? (
          <section className="panel signin stack">
            <h1>{register ? "Create account" : "Welcome back"}</h1>
            <p>
              {register
                ? "Register to book your first appointment."
                : "Sign in to manage your visits."}
            </p>
            <form
              key={String(register)}
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                void act(
                  register ? "/register" : "/login",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
              }}
            >
              {register && (
                <label>
                  Full name
                  <input required name="name" maxLength={80} />
                </label>
              )}
              <label>
                Email
                <input
                  type="email"
                  autoComplete="email"
                  name="email"
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  name="password"
                  required
                  minLength={8}
                  maxLength={128}
                />
              </label>
              <button>{register ? "Register" : "Sign in"}</button>
            </form>
            <button
              className="quiet"
              onClick={() => {
                toggle(!register);
                setError("");
              }}
            >
              {register ? "Back to sign in" : "Create account"}
            </button>
          </section>
        ) : (
          <div className="stack">
            <nav className="row" aria-label="Workspace">
              {[
                "Appointments",
                ...(staff.length ? ["Staff queue"] : []),
                ...(admins.length ? ["Administration"] : []),
              ].map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  className={tab === t ? "" : "quiet"}
                  onClick={() => {
                    select(t);
                    setError("");
                  }}
                >
                  {t}
                </button>
              ))}
            </nav>
            <h1>{tab}</h1>
            {tab === "Appointments" ? (
              <Customer act={act} version={version} />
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
              admins.map(({ organization }) => (
                <Admin
                  key={organization.id}
                  org={organization.id}
                  act={act}
                  version={version}
                />
              ))
            )}
          </div>
        )}
      </fieldset>
    </main>
  );
}
type Props = { act: Action; version: number };
function Customer({ act, version }: Props) {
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
    offer &&
      date &&
      "/slots?branchServiceId=" + encodeURIComponent(offer) + "&date=" + date,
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
  return (
    <div className="columns">
      <section className="panel stack">
        <h2>Book a visit</h2>
        <label>
          Branch and service
          <select
            disabled={!list}
            value={offer}
            onChange={(e) => choose(e.target.value)}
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
            onChange={(e) => change(e.target.value)}
          />
        </label>
        {offer && (
          <div className="stack">
            <h3>Choose a time to reserve</h3>
            <div className="row">
              {!date ? (
                "Choose a date."
              ) : !slots ? (
                <Pending name="times" error={error} retry={retry} />
              ) : slots.length ? (
                slots.map((s) => (
                  <button
                    key={s}
                    onClick={() =>
                      act("/bookings", {
                        branchServiceId: offer,
                        scheduledAt: s,
                      })
                    }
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
      </section>
      <section className="stack">
        <h2>My visits</h2>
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
        ) : !visits.value.length ? (
          <div className="panel stack">
            <CalendarDays />
            Your appointments will appear here.
          </div>
        ) : (
          [...visits.value]
            .sort((a, b) => visitPriority(a) - visitPriority(b))
            .map((v) => (
              <article className="panel stack" key={v.id}>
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
                <strong aria-live="polite">
                  {v.queueEntry
                    ? "Ticket #" +
                      v.queueEntry.queueNumber +
                      " · " +
                      label(v.queueEntry.status)
                    : label(v.status)}
                </strong>
                {v.ahead !== undefined && (
                  <small>
                    {v.ahead === 0 ? "Next in line" : v.ahead + " ahead of you"}
                  </small>
                )}
                {v.status === "CONFIRMED" &&
                  v.queueEntry?.status !== "SERVING" && (
                    <div className="row">
                      {!v.queueEntry &&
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
                      <button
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
  const path = "/queue/" + encodeURIComponent(branch.id);
  const { value, error, retry } = useRead<Entry[]>(path, version, true);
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
      {!value ? (
        <Pending name="queue" error={error} retry={retry} />
      ) : !value.length ? (
        "No one is waiting."
      ) : (
        value.map((e) => (
          <div className="between" key={e.id}>
            <strong>
              #{e.queueNumber} · {e.branchService.service.name} ·{" "}
              {label(e.status)}
            </strong>
            <div
              className="row"
              role="group"
              aria-label={"Ticket " + e.queueNumber}
            >
              {(e.status === "WAITING"
                ? ["SERVING", "SKIPPED", "CANCELLED"]
                : ["COMPLETED"]
              ).map((status) => (
                <button
                  key={status}
                  onClick={() => act(path, { entryId: e.id, status })}
                >
                  {
                    {
                      SERVING: "Serve",
                      SKIPPED: "Skip",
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
