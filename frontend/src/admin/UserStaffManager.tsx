import { useState, type FormEvent } from "react";
import {
  BriefcaseBusiness,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  UsersRound,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Input,
  Modal,
  Pagination,
  RoleBadge,
  SearchBar,
  Select,
} from "../components";
import { initialsOf } from "../shared/useProfile";
import type { AccountRole, AdminUser, OrgRole } from "./types";
import type { AdminStore } from "./useAdminStore";

const PAGE_SIZE = 6;

export function UserStaffManager({
  store,
  notify,
}: {
  store: AdminStore;
  notify: (message: string, tone?: "success" | "error") => void;
}) {
  const { users, organizations, branches, memberships, staffAssignments } =
    store.data;

  const [tab, setTab] = useState<"users" | "assignments">("users");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | AccountRole>("");
  const [orgFilter, setOrgFilter] = useState("");
  const [page, setPage] = useState(1);

  // User modal state
  const [userModal, setUserModal] = useState<"create" | "edit" | null>(null);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AccountRole>("STAFF");
  const [organizationId, setOrganizationId] = useState(
    organizations[0]?.id ?? "",
  );
  const [orgRole, setOrgRole] = useState<OrgRole>("STAFF");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);

  // Branch assignments state
  const [assignOrgId, setAssignOrgId] = useState(organizations[0]?.id ?? "");
  const activeAssignOrgId = organizations.some((o) => o.id === assignOrgId)
    ? assignOrgId
    : (organizations[0]?.id ?? "");
  const orgBranches = branches.filter(
    (b) => b.organizationId === activeAssignOrgId,
  );
  const [assignBranchId, setAssignBranchId] = useState(
    orgBranches[0]?.id ?? "",
  );
  const activeAssignBranchId = orgBranches.some((b) => b.id === assignBranchId)
    ? assignBranchId
    : (orgBranches[0]?.id ?? "");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [unassignTarget, setUnassignTarget] = useState<{
    id: string;
    userName: string;
    branchName: string;
  } | null>(null);

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filteredUsers = users.filter((user) => {
    if (roleFilter && user.role !== roleFilter) return false;
    if (orgFilter) {
      const inOrg = memberships.some(
        (m) => m.userId === user.id && m.organizationId === orgFilter,
      );
      if (!inOrg) return false;
    }
    if (!terms.length) return true;
    const text = [user.name, user.email, user.role].join(" ").toLowerCase();
    return terms.every((term) => text.includes(term));
  });

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const userRows = filteredUsers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function openCreateUser(presetRole: AccountRole = "STAFF") {
    setUserModal("create");
    setEditingUser(null);
    setName("");
    setEmail("");
    setRole(presetRole);
    setOrganizationId(organizations[0]?.id ?? "");
    setOrgRole(presetRole === "ADMIN" ? "ADMIN" : "STAFF");
    setFormErrors({});
  }

  function openEditUser(user: AdminUser) {
    const firstMembership = memberships.find((m) => m.userId === user.id);
    setUserModal("edit");
    setEditingUser(user);
    setName(user.name);
    setEmail(user.email);
    setRole(user.role);
    setOrganizationId(
      firstMembership?.organizationId ?? organizations[0]?.id ?? "",
    );
    setOrgRole(
      firstMembership?.role ?? (user.role === "ADMIN" ? "ADMIN" : "STAFF"),
    );
    setFormErrors({});
  }

  function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = {
      name,
      email,
      role,
      organizationId: role === "CUSTOMER" ? undefined : organizationId,
      orgRole: role === "CUSTOMER" ? undefined : orgRole,
    };
    const result =
      userModal === "edit" && editingUser
        ? store.updateUser(editingUser.id, payload)
        : store.createUser(payload);
    if ("error" in result) {
      const key = result.field ?? "name";
      setFormErrors({ [key]: result.error });
      const el = form.elements.namedItem(key);
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
        el.focus();
      }
      return;
    }
    const label = userModal === "edit" ? "User updated" : "User created";
    setUserModal(null);
    setEditingUser(null);
    notify(result.persistent ? label : `${label} for this session only`);
  }

  function clearUserFilters() {
    setQuery("");
    setRoleFilter("");
    setOrgFilter("");
    setPage(1);
  }

  const activeBranch = branches.find((b) => b.id === activeAssignBranchId);
  const currentAssignments = activeBranch
    ? staffAssignments.filter((sa) => sa.branchId === activeBranch.id)
    : [];
  const assignedUserIds = new Set(currentAssignments.map((sa) => sa.userId));
  const orgMemberIds = new Set(
    memberships
      .filter((m) => m.organizationId === activeAssignOrgId)
      .map((m) => m.userId),
  );
  const eligibleStaff = users.filter(
    (u) =>
      u.role !== "CUSTOMER" &&
      orgMemberIds.has(u.id) &&
      !assignedUserIds.has(u.id),
  );
  const activeSelectedUserId = eligibleStaff.some(
    (u) => u.id === selectedUserId,
  )
    ? selectedUserId
    : (eligibleStaff[0]?.id ?? "");

  return (
    <div className="stack">
      <div className="admin-tabs-wrap">
        <div
          className="admin-tabs"
          role="tablist"
          aria-label="User and staff management"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "users"}
            onClick={() => setTab("users")}
          >
            <UsersRound aria-hidden />
            Users & roles
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "assignments"}
            onClick={() => setTab("assignments")}
          >
            <BriefcaseBusiness aria-hidden />
            Branch assignments
          </button>
        </div>
      </div>

      {tab === "users" ? (
        <section className="panel stack">
          <div className="admin-toolbar">
            <div className="admin-toolbar-filters three">
              <SearchBar
                label="Search users"
                placeholder="Search name or email"
                value={query}
                onChange={(value) => {
                  setQuery(value);
                  setPage(1);
                }}
              />
              <Select
                label="Role"
                value={roleFilter}
                onChange={(event) => {
                  setRoleFilter(event.target.value as "" | AccountRole);
                  setPage(1);
                }}
              >
                <option value="">All roles</option>
                <option value="ADMIN">Admin</option>
                <option value="STAFF">Staff</option>
                <option value="CUSTOMER">Customer</option>
              </Select>
              <Select
                label="Organization"
                value={orgFilter}
                onChange={(event) => {
                  setOrgFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">All organizations</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button onClick={() => openCreateUser("STAFF")}>
              <Plus aria-hidden />
              Add user
            </Button>
          </div>

          <div className="between admin-count-bar">
            <small role="status">
              Showing {filteredUsers.length} of {users.length} accounts
            </small>
            {(query.trim() || roleFilter || orgFilter) && (
              <Button variant="ghost" onClick={clearUserFilters}>
                Clear filters
              </Button>
            )}
          </div>

          <DataTable
            caption="Users and roles"
            rows={userRows}
            rowKey={(user) => user.id}
            empty={
              <EmptyState
                title="No matching users"
                description="Try another name, email, role, or organization filter."
                action={
                  <Button variant="secondary" onClick={clearUserFilters}>
                    Clear filters
                  </Button>
                }
              />
            }
            columns={[
              {
                key: "user",
                title: "User",
                render: (user) => (
                  <div className="staff-name">
                    <span className="initials" aria-hidden>
                      {initialsOf(user.name)}
                    </span>
                    <div>
                      <strong>{user.name}</strong>
                      <small className="table-sub">{user.email}</small>
                    </div>
                  </div>
                ),
              },
              {
                key: "role",
                title: "Role",
                render: (user) => <RoleBadge role={user.role} />,
              },
              {
                key: "orgs",
                title: "Organizations",
                render: (user) => {
                  const userMems = memberships.filter(
                    (m) => m.userId === user.id,
                  );
                  if (!userMems.length)
                    return user.role === "CUSTOMER"
                      ? "Customer account"
                      : "No organization";
                  return userMems
                    .map(
                      (m) =>
                        organizations.find((o) => o.id === m.organizationId)
                          ?.name ?? m.organizationId,
                    )
                    .join(", ");
                },
              },
              {
                key: "branches",
                title: "Branch assignments",
                render: (user) => {
                  const userBranches = staffAssignments
                    .filter((sa) => sa.userId === user.id)
                    .map((sa) => {
                      const branch = branches.find((b) => b.id === sa.branchId);
                      const org = branch
                        ? organizations.find(
                            (o) => o.id === branch.organizationId,
                          )
                        : undefined;
                      return branch
                        ? `${org ? org.name + " · " : ""}${branch.name}`
                        : "";
                    })
                    .filter(Boolean);
                  return userBranches.length ? userBranches.join(", ") : "None";
                },
              },
              {
                key: "actions",
                title: "Actions",
                render: (user) => (
                  <div className="table-actions">
                    <Button
                      variant="ghost"
                      aria-label={`Edit ${user.name}`}
                      onClick={() => openEditUser(user)}
                    >
                      <Pencil aria-hidden />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      className="cancel-action"
                      disabled={user.id === "user-admin-1"}
                      aria-label={`Remove ${user.name}`}
                      onClick={() => setDeleteTarget(user)}
                    >
                      <Trash2 aria-hidden />
                      Remove
                    </Button>
                  </div>
                ),
              },
            ]}
          />

          <Pagination
            page={currentPage}
            pages={totalPages}
            onChange={setPage}
          />
        </section>
      ) : (
        <div className="stack">
          <section className="panel stack">
            <div className="between admin-section-head">
              <div>
                <h2>Branch staffing coverage</h2>
                <small>Select a branch below to inspect or update staff.</small>
              </div>
            </div>
            <div className="coverage-grid">
              {branches.map((branch) => {
                const org = organizations.find(
                  (o) => o.id === branch.organizationId,
                );
                const count = staffAssignments.filter(
                  (sa) => sa.branchId === branch.id,
                ).length;
                const selected = branch.id === activeAssignBranchId;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    className="coverage-card"
                    aria-pressed={selected}
                    onClick={() => {
                      setAssignOrgId(branch.organizationId);
                      setAssignBranchId(branch.id);
                    }}
                  >
                    <div className="between">
                      <strong>{branch.name}</strong>
                      {count === 0 ? (
                        <span className="warn-pill">0 staff</span>
                      ) : (
                        <span className="count-pill">{count} staff</span>
                      )}
                    </div>
                    <small>{org?.name ?? "Organization"}</small>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel stack">
            <div className="admin-context-selects">
              <Select
                label="Organization"
                value={activeAssignOrgId}
                onChange={(event) => setAssignOrgId(event.target.value)}
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </Select>
              <Select
                label="Branch"
                value={activeAssignBranchId}
                disabled={orgBranches.length === 0}
                onChange={(event) => setAssignBranchId(event.target.value)}
              >
                {orgBranches.length === 0 ? (
                  <option value="">No branches</option>
                ) : (
                  orgBranches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))
                )}
              </Select>
            </div>

            {!activeBranch ? (
              <EmptyState
                title="No branch selected"
                description="Select an organization with at least one branch."
              />
            ) : (
              <div className="assign-layout">
                <div className="stack">
                  <h3>Assigned staff at {activeBranch.name}</h3>
                  {currentAssignments.length ? (
                    <ul className="assigned-list">
                      {currentAssignments.map((sa) => {
                        const user = users.find((u) => u.id === sa.userId);
                        if (!user) return null;
                        return (
                          <li key={sa.id} className="between assigned-row">
                            <div className="staff-name">
                              <span className="initials" aria-hidden>
                                {initialsOf(user.name)}
                              </span>
                              <div>
                                <strong>{user.name}</strong>
                                <small className="table-sub">
                                  {user.email}
                                </small>
                              </div>
                            </div>
                            <div className="row">
                              <RoleBadge role={user.role} />
                              <Button
                                variant="ghost"
                                className="cancel-action"
                                aria-label={`Unassign ${user.name}`}
                                onClick={() =>
                                  setUnassignTarget({
                                    id: sa.id,
                                    userName: user.name,
                                    branchName: activeBranch.name,
                                  })
                                }
                              >
                                Unassign
                              </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <EmptyState
                      title="No staff assigned yet"
                      description="Assign an eligible organization member so this branch can manage its live queue."
                    />
                  )}
                </div>

                <form
                  className="assign-box stack"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!activeSelectedUserId) return;
                    const result = store.assignStaffToBranch(
                      activeBranch.id,
                      activeSelectedUserId,
                    );
                    if ("error" in result) notify(result.error, "error");
                    else
                      notify(
                        result.persistent
                          ? "Staff member assigned"
                          : "Staff member assigned for this session only",
                      );
                  }}
                >
                  <h3>Assign staff member</h3>
                  {eligibleStaff.length ? (
                    <>
                      <Select
                        label="Eligible organization staff"
                        value={activeSelectedUserId}
                        onChange={(event) =>
                          setSelectedUserId(event.target.value)
                        }
                      >
                        {eligibleStaff.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.role})
                          </option>
                        ))}
                      </Select>
                      <Button type="submit">
                        <UserPlus aria-hidden />
                        Assign to branch
                      </Button>
                    </>
                  ) : (
                    <EmptyState
                      title="No unassigned staff available"
                      description="All staff members in this organization are already assigned here, or none belong to this organization yet."
                      action={
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setTab("users");
                            openCreateUser("STAFF");
                            setOrganizationId(activeAssignOrgId);
                          }}
                        >
                          <Plus aria-hidden />
                          Create staff user
                        </Button>
                      }
                    />
                  )}
                </form>
              </div>
            )}
          </section>
        </div>
      )}

      <Modal
        open={userModal !== null}
        title={userModal === "edit" ? "Edit user" : "Add user"}
        onClose={() => setUserModal(null)}
      >
        <form
          className="stack"
          noValidate
          onSubmit={submitUser}
          onInput={(event) => {
            const target = event.target;
            if (!(
              target instanceof HTMLInputElement ||
              target instanceof HTMLSelectElement
            ))
              return;
            if (!formErrors[target.name]) return;
            const next = { ...formErrors };
            delete next[target.name];
            setFormErrors(next);
          }}
        >
          <Input
            label="Full name"
            name="name"
            required
            placeholder="e.g. Camille Santos"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={formErrors.name}
          />
          <Input
            label="Email address"
            name="email"
            type="email"
            required
            placeholder="camille@pila.example"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={formErrors.email}
          />
          <Select
            label="Account role"
            name="role"
            value={role}
            onChange={(event) => {
              const nextRole = event.target.value as AccountRole;
              setRole(nextRole);
              if (nextRole === "ADMIN") setOrgRole("ADMIN");
              else if (nextRole === "STAFF") setOrgRole("STAFF");
            }}
            error={formErrors.role}
          >
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
            <option value="CUSTOMER">Customer</option>
          </Select>
          {role !== "CUSTOMER" && (
            <div className="two-col">
              <Select
                label="Primary organization"
                name="organizationId"
                hint={
                  editingUser
                    ? "Other memberships and branch assignments stay in place."
                    : undefined
                }
                required
                value={organizationId}
                onChange={(event) => {
                  const orgId = event.target.value;
                  setOrganizationId(orgId);
                  const membership = memberships.find(
                    (m) =>
                      m.userId === editingUser?.id &&
                      m.organizationId === orgId,
                  );
                  setOrgRole(
                    membership?.role ?? (role === "ADMIN" ? "ADMIN" : "STAFF"),
                  );
                }}
                error={formErrors.organizationId}
              >
                <option value="">Choose an organization</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </Select>
              <Select
                label="Organization access"
                name="orgRole"
                value={orgRole}
                onChange={(event) => setOrgRole(event.target.value as OrgRole)}
              >
                <option value="STAFF">Staff</option>
                <option value="ADMIN">Org admin</option>
              </Select>
            </div>
          )}
          <div className="flow-actions">
            <Button variant="secondary" onClick={() => setUserModal(null)}>
              Cancel
            </Button>
            <Button type="submit">
              {userModal === "edit" ? "Save user" : "Create user"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Remove user account?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.name} (${deleteTarget.email})?`
            : ""
        }
        detail="Organization memberships and branch staff assignments for this user will also be cleared."
        confirmLabel="Remove user"
        cancelLabel="Keep user"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const res = store.deleteUser(deleteTarget.id);
          const removed = deleteTarget.name;
          setDeleteTarget(null);
          if ("error" in res) notify(res.error, "error");
          else notify(`${removed} removed`);
        }}
      />

      <ConfirmDialog
        open={unassignTarget !== null}
        title="Unassign staff member?"
        description={
          unassignTarget
            ? `Remove ${unassignTarget.userName} from ${unassignTarget.branchName}?`
            : ""
        }
        confirmLabel="Unassign"
        cancelLabel="Keep assigned"
        onCancel={() => setUnassignTarget(null)}
        onConfirm={() => {
          if (!unassignTarget) return;
          const res = store.unassignStaffFromBranch(unassignTarget.id);
          setUnassignTarget(null);
          if ("error" in res) notify(res.error, "error");
          else notify("Staff assignment removed");
        }}
      />
    </div>
  );
}
