import { Analytics } from "./liveFeatures";
import { useState } from "react";
import { Summary, Pending } from "./liveSummary";
import { useRead, type Action } from "./liveApi";
type Item = { id: string };
type Store = {
  name: string;
  branches: (Item & {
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
  act,
  version,
}: {
  org: string;
  act: Action;
  version: number;
}) {
  const [page, select] = useState("Branches");
  const [search, filter] = useState("");
  const path = "/admin/" + encodeURIComponent(org);
  const { value, error, retry } = useRead<Store>(path, version);
  if (!value)
    return <Pending name="organization" error={error} retry={retry} />;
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
          <section className="panel stack" key={b.id}>
            <h2>{b.name}</h2>
            {page === "Branches" ? (
              editor("branch", { name: b.name, address: b.address }, b.id)
            ) : (
              <p>{b.address}</p>
            )}{" "}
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
