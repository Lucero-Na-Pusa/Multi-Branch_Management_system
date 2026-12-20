import { Operations, type Rules } from "./liveOperations";
import { Analytics } from "./liveFeatures";
import { useState } from "react";
import { Summary, Pending } from "./liveSummary";
import { useRead, type Action } from "./liveApi";
type Item = { id: string };
type Member = {
  role: "ADMIN" | "STAFF";
  user: { name: string; email: string };
};
type Store = {
  memberships: Member[];
  name: string;
  branches: (Rules & {
    name: string;
    address: string;
    operatingHours: (Item & {
      weekday: string;
      opensAt: string;
      closesAt: string;
    })[];
    branchServices: (Item & {
      service: { name: string };
      price: string;
      durationMinutes: number;
    })[];
    staffAssignments: (Item & { user: { email: string } })[];
  })[];
};
type Kind = "organization" | "branch" | "offer" | "hours" | "staff";
export function Admin({
  org,
  email,
  act,
  version,
}: {
  org: string;
  email: string;
  act: Action;
  version: number;
}) {
  const [page, select] = useState("Branches");
  const [search, filter] = useState("");
  const path = "/admin/" + encodeURIComponent(org);
  const { value, error, retry } = useRead<Store>(path, version);
  if (!value)
    return <Pending name="organization" error={error} retry={retry} />;
  const blocked = value.branches.length > 0 || value.memberships.length > 1;
  const branches = value.branches.filter((b) =>
    [b.name, b.address]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  function editor(
    kind: Kind,
    fields: Record<string, string | number>,
    id?: string,
    branchId?: string,
  ) {
    return (
      <form
        className="row"
        key={id ?? kind}
        onSubmit={(e) => {
          e.preventDefault();
          const body: Record<string, unknown> = { kind, id, branchId };
          for (const [name, val] of new FormData(e.currentTarget))
            body[name] = ["price", "durationMinutes"].includes(name)
              ? Number(val)
              : val;
          void act(path, body);
        }}
      >
        {Object.entries(fields).map(([key, v]) => (
          <label key={key}>
            {
              {
                name: "Name",
                address: "Address",
                price: "Price (PHP)",
                durationMinutes: "Minutes",
                email: "Staff email",
                weekday: "Weekday",
                opensAt: "Opens",
                closesAt: "Closes",
              }[key]
            }
            {key === "weekday" ? (
              <select name={key} defaultValue={v}>
                {[
                  "MONDAY",
                  "TUESDAY",
                  "WEDNESDAY",
                  "THURSDAY",
                  "FRIDAY",
                  "SATURDAY",
                  "SUNDAY",
                ].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            ) : (
              <input
                name={key}
                defaultValue={v}
                required
                readOnly={!!id && key === "name" && kind === "offer"}
                type={
                  key === "email"
                    ? "email"
                    : typeof v === "number"
                      ? "number"
                      : key.endsWith("At")
                        ? "time"
                        : "text"
                }
                step={key === "price" ? "0.01" : undefined}
                min={key === "durationMinutes" ? 1 : 0}
              />
            )}
          </label>
        ))}
        <button>
          {id || kind === "organization" ? "Save" : "Add " + kind}
        </button>
        {id && (
          <button
            className="quiet"
            type="button"
            onClick={() =>
              confirm("Remove this record?") &&
              act(path, {
                kind: "remove",
                target: kind,
                id,
                branchId: branchId ?? id,
              })
            }
          >
            Remove
          </button>
        )}
      </form>
    );
  }
  return (
    <div className="stack">
      <section className="panel stack">
        <h2>{value.name}</h2>
        <Summary
          counts={{
            Branches: value.branches.length,
            Offerings: value.branches.reduce(
              (n, b) => n + b.branchServices.length,
              0,
            ),
            Assignments: value.branches.reduce(
              (n, b) => n + b.staffAssignments.length,
              0,
            ),
          }}
        />
        <div
          className="row"
          role="group"
          aria-label={value.name + " management"}
        >
          {[
            "Organization",
            "Branches",
            "Services & hours",
            "Operations",
            "Users & staff",
            "Analytics",
          ].map((name) => (
            <button
              key={name}
              className="quiet"
              aria-pressed={page === name}
              onClick={() => {
                select(name);
                filter("");
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {page === "Analytics" && <Analytics path={path + "/analytics"} />}
        {page === "Organization" &&
          editor("organization", { name: value.name })}
        {page === "Organization" && (
          <>
            <form
              className="row org-action"
              onSubmit={(e) => {
                e.preventDefault();
                void act(path, {
                  kind: "createOrganization",
                  name: new FormData(e.currentTarget).get("organization"),
                });
              }}
            >
              <label>
                New organization
                <input
                  required
                  maxLength={120}
                  name="organization"
                  placeholder="Organization name"
                />
              </label>
              <button>Create organization</button>
            </form>
            <div className="stack org-action">
              <h3>Delete organization</h3>
              {blocked ? (
                <p>
                  Remove all branches and other members first. Branches with
                  bookings or queue history must be retained.
                </p>
              ) : (
                <>
                  <p>
                    This permanently removes {value.name} and its service
                    catalog. Your account stays active.
                  </p>
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (confirm("Permanently delete " + value.name + "?"))
                        void act(path, {
                          kind: "deleteOrganization",
                          confirmation: new FormData(e.currentTarget).get(
                            "confirmation",
                          ),
                        });
                    }}
                  >
                    <label>
                      Type {value.name} to confirm
                      <input required name="confirmation" autoComplete="off" />
                    </label>
                    <button className="danger">Delete organization</button>
                  </form>
                </>
              )}
            </div>
          </>
        )}
        {page === "Users & staff" && (
          <Members
            members={value.memberships}
            email={email}
            path={path}
            act={act}
          />
        )}
        {page === "Branches" && (
          <>
            <h3>New branch</h3>
            {editor("branch", { name: "", address: "" })}
          </>
        )}
        {page !== "Analytics" && page !== "Organization" && (
          <label>
            Find a branch
            <input
              type="search"
              placeholder="Name or address"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          </label>
        )}
        {page !== "Analytics" &&
          page !== "Organization" &&
          !branches.length && <p role="status">No branches found.</p>}
      </section>
      {page !== "Analytics" &&
        page !== "Organization" &&
        branches.map((b) => (
          <section className="panel stack" key={b.id} aria-label={b.name}>
            <h2>{b.name}</h2>
            {page === "Branches" ? (
              editor("branch", { name: b.name, address: b.address }, b.id)
            ) : (
              <p>{b.address}</p>
            )}{" "}
            {page === "Operations" && (
              <Operations branch={b} path={path} act={act} />
            )}
            {page === "Services & hours" && (
              <>
                <h3>Services</h3>
                {b.branchServices.map((s) =>
                  editor(
                    "offer",
                    {
                      name: s.service.name,
                      price: Number(s.price),
                      durationMinutes: s.durationMinutes,
                    },
                    s.id,
                    b.id,
                  ),
                )}
                {editor(
                  "offer",
                  { name: "", price: 0, durationMinutes: 30 },
                  undefined,
                  b.id,
                )}
                <h3>Opening hours</h3>
                {b.operatingHours.map((h) =>
                  editor(
                    "hours",
                    {
                      weekday: h.weekday,
                      opensAt: h.opensAt,
                      closesAt: h.closesAt,
                    },
                    h.id,
                    b.id,
                  ),
                )}
                {editor(
                  "hours",
                  { weekday: "MONDAY", opensAt: "09:00", closesAt: "17:00" },
                  undefined,
                  b.id,
                )}
              </>
            )}
            {page === "Users & staff" && (
              <>
                <h3>Staff</h3>
                <p>Assign an existing account to this branch by email.</p>
                {b.staffAssignments.map((a) => (
                  <div key={a.id} className="between">
                    {a.user.email}
                    <button
                      className="quiet"
                      onClick={() =>
                        confirm("Remove this staff assignment?") &&
                        act(path, {
                          kind: "remove",
                          target: "staff",
                          branchId: b.id,
                          id: a.id,
                        })
                      }
                    >
                      Unassign
                    </button>
                  </div>
                ))}
                {editor("staff", { email: "" }, undefined, b.id)}
              </>
            )}
          </section>
        ))}
    </div>
  );
}

function Members({
  members,
  email,
  path,
  act,
}: {
  members: Member[];
  email: string;
  path: string;
  act: Action;
}) {
  return (
    <div className="stack">
      <h3>Organization access</h3>
      <p>
        Admins manage all branches and members. Staff need a branch assignment
        to serve its queue.
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const role = form.get("role");
          const address = String(form.get("email")).trim();
          if (
            role === "ADMIN" &&
            !confirm(
              "Give " + address + " administrator access to this organization?",
            )
          )
            return;
          void act(path, {
            kind: "member",
            existing: false,
            email: address,
            role,
          });
        }}
      >
        <label>
          Member email
          <input
            type="email"
            required
            name="email"
            placeholder="Verified account email"
          />
        </label>
        <label>
          Access level
          <select name="role">
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
          </select>
        </label>
        <button>Add member</button>
      </form>
      {members.map((m) => {
        const admin = m.role === "ADMIN";
        const update = (role: string) => {
          const impact =
            role === "REMOVE"
              ? "Remove this membership and its branch assignments?"
              : admin
                ? "Make this member staff and revoke admin access?"
                : "Grant admin access and remove this member’s staff assignments?";
          if (confirm(impact))
            void act(path, {
              kind: "member",
              existing: true,
              email: m.user.email,
              role,
            });
        };
        return (
          <div className="between org-action" key={m.user.email}>
            <div>
              <strong>
                {m.user.name} · {admin ? "Admin" : "Staff"}
              </strong>
              <p>{m.user.email}</p>
            </div>
            {email === m.user.email ? (
              <small>Your account</small>
            ) : (
              <div className="row">
                <button
                  className="quiet"
                  onClick={() => update(admin ? "STAFF" : "ADMIN")}
                >
                  {admin ? "Make staff" : "Make admin"}
                </button>
                <button className="quiet" onClick={() => update("REMOVE")}>
                  Remove member
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
