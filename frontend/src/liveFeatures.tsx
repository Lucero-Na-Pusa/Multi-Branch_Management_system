import { useEffect, useState, type FormEvent } from "react";
import { api, useRead, type Action } from "./liveApi";
import { Summary, Pending } from "./liveSummary";
import { fetchDirectory, type DirectoryBranch } from "./customer/directoryApi";

const params = new URLSearchParams(location.search);
export const recoveryMode = params.has("verify")
  ? "verify"
  : params.has("reset")
    ? "reset"
    : params.has("forgot")
      ? "forgot"
      : null;
const token = recoveryMode && params.get(recoveryMode);
if (recoveryMode) history.replaceState(null, "", "/app");

export function Recovery() {
  const [done, finish] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const forgot = recoveryMode === "forgot";
  const reset = recoveryMode === "reset";
  const title = forgot
    ? "Request a reset link"
    : reset
      ? "Reset password"
      : "Verify email";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    if (reset && data.get("password") !== data.get("confirm"))
      return fail("Enter the same password again.");
    wait(true);
    fail("");
    try {
      const result = await api<{ message: string }>(
        forgot
          ? "/forgot-password"
          : reset
            ? "/reset-password"
            : "/verify-email",
        forgot
          ? { email: data.get("email") }
          : reset
            ? { token, password: data.get("password") }
            : { token },
      );
      finish(result.message);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <main className="portal stack recovery">
      <section className="panel stack">
        <h1>{title}</h1>
        {done ? (
          <p role="status">{done}</p>
        ) : (
          <form className="stack" onSubmit={submit}>
            {forgot ? (
              <label>
                Account email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                />
              </label>
            ) : reset ? (
              <>
                <Password label="New password" name="password" />
                <Password label="Confirm password" name="confirm" />
              </>
            ) : (
              <p>Confirm your email address to activate your Pila account.</p>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy}>{title}</button>
          </form>
        )}
        <a href="/app">Back to sign in</a>
      </section>
    </main>
  );
}

function Password({ label, name }: { label: string; name: string }) {
  return (
    <label>
      {label}
      <input
        required
        type="password"
        name={name}
        autoComplete={
          name === "currentPassword" ? "current-password" : "new-password"
        }
        minLength={name === "currentPassword" ? 1 : 8}
        maxLength={128}
      />
    </label>
  );
}

const preferences = {
  bookingConfirmations: "Booking confirmations",
  queueReminders: "Queue reminders",
  branchAlerts: "Branch alerts",
};
type Profile = {
  name: string;
  phone: string;
  memberSince: string;
  preferences: Record<keyof typeof preferences, boolean>;
};
export function AccountForms({ rename }: { rename: (name: string) => void }) {
  const { value, error, retry } = useRead<Profile>("/profile", 0);
  const [busy, wait] = useState(false);
  const [message, notify] = useState("");
  const [problem, fail] = useState("");
  if (!value) return <Pending name="profile" error={error} retry={retry} />;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const path = form.getAttribute("name")!;
    const body =
      path === "/profile/preferences"
        ? Object.fromEntries(
            Object.keys(preferences).map((k) => [k, data.has(k)]),
          )
        : Object.fromEntries(data);
    wait(true);
    fail("");
    notify("");
    try {
      const result = await api<Profile>(path, body);
      if (path === "/profile/password") {
        location.assign("/app");
        return;
      }
      if (path === "/profile") rename(result.name);
      notify(path === "/profile" ? "Profile saved." : "Preferences saved.");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset disabled={busy} className="stack">
      <small>Member since {value.memberSince}</small>
      <form className="stack" name="/profile" onSubmit={save}>
        <h3>Personal details</h3>
        <div className="row">
          <label>
            Full name
            <input
              name="name"
              defaultValue={value.name}
              required
              maxLength={80}
            />
          </label>
          <label>
            Phone
            <input
              type="tel"
              name="phone"
              defaultValue={value.phone}
              maxLength={20}
            />
          </label>
        </div>
        <div>
          <button>Save profile</button>
        </div>
      </form>
      <form className="stack" name="/profile/preferences" onSubmit={save}>
        <h3>Notifications</h3>
        {Object.entries(preferences).map(([key, label]) => (
          <label className="preference" key={key}>
            <input
              type="checkbox"
              name={key}
              defaultChecked={
                value.preferences[key as keyof typeof preferences]
              }
            />
            {label}
          </label>
        ))}
        <div>
          <button>Save preferences</button>
        </div>
      </form>
      <form className="stack" name="/profile/password" onSubmit={save}>
        <h3>Change password</h3>
        <div className="row">
          <Password label="Current password" name="currentPassword" />
          <Password label="New password" name="newPassword" />
        </div>
        <small>
          Use at least 8 characters. You’ll need to sign in again on all
          devices.
        </small>
        <div>
          <button>Update password</button>
        </div>
      </form>
      {problem && <p role="alert">{problem}</p>}
      {message && <p role="status">{message}</p>}
    </fieldset>
  );
}

export function WalkIn({ branch, act }: { branch: string; act: Action }) {
  const [services, set] = useState<DirectoryBranch["services"]>();
  const [attempt, retry] = useState(0);
  const [failed, fail] = useState(false);
  const [added, notify] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fail(false);
    fetchDirectory(
      AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
    )
      .then((list) => set(list.find((b) => b.id === branch)?.services ?? []))
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [branch, attempt]);
  return (
    <details>
      <summary>Add a walk-in</summary>
      {!services ? (
        <Pending
          name="services"
          error={failed ? "Unavailable" : undefined}
          retry={() => retry((a) => a + 1)}
        />
      ) : !services.length ? (
        <p>No active services.</p>
      ) : (
        <form
          className="row"
          onChange={() => notify(false)}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            notify(false);
            if (
              await act(
                "/queue/" + encodeURIComponent(branch) + "/walk-ins",
                Object.fromEntries(new FormData(form)),
              )
            ) {
              form.reset();
              notify(true);
            }
          }}
        >
          <label>
            Service
            <select name="branchServiceId">
              {services.map((s) => (
                <option key={s.branchServiceId} value={s.branchServiceId}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Visitor name
            <input name="name" required maxLength={80} />
          </label>
          <label>
            Contact (optional)
            <input name="contact" maxLength={30} />
          </label>
          <button>Add to queue</button>
        </form>
      )}
      {added && <p role="status">Walk-in added.</p>}
    </details>
  );
}

type Totals = { total: number; byStatus: { status: string; count: number }[] };
type Report = {
  bookings: Totals;
  queue: Totals;
  branches: {
    id: string;
    name: string;
    bookings: number;
    queueEntries: number;
  }[];
  services: { serviceId: string; name: string; bookings: number }[];
};
export function Analytics({ path }: { path: string }) {
  const { value, error, retry } = useRead<Report>(path, 0);
  if (!value) return <Pending name="analytics" error={error} retry={retry} />;
  return (
    <section className="stack analytics">
      <div className="between">
        <h3>All-time activity</h3>
        <button className="quiet" onClick={retry}>
          Refresh analytics
        </button>
      </div>
      {(["bookings", "queue"] as const).map((k) => (
        <div className="stack" key={k}>
          <h3>
            {k === "bookings" ? "Bookings" : "Queue entries"} · {value[k].total}
          </h3>
          <Summary
            counts={Object.fromEntries(
              value[k].byStatus.map(({ status, count }) => [
                status[0] + status.slice(1).toLowerCase(),
                count,
              ]),
            )}
          />
        </div>
      ))}
      <h3>By branch</h3>
      {value.branches.map((b) => (
        <div className="between" key={b.id}>
          <strong>{b.name}</strong>
          <span>
            {b.bookings} bookings · {b.queueEntries} queue entries
          </span>
        </div>
      ))}
      <h3>By service</h3>
      {value.services.map((s) => (
        <div className="between" key={s.serviceId}>
          <strong>{s.name}</strong>
          <span>{s.bookings} bookings</span>
        </div>
      ))}
    </section>
  );
}
