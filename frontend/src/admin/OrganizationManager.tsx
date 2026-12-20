import { useState, type FormEvent } from "react";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Input,
  Modal,
  OrganizationMark,
  Pagination,
  SearchBar,
  Select,
  Textarea,
} from "../components";
import { orgCategories } from "./seed";
import type { AdminOrganization } from "./types";
import type { AdminStore } from "./useAdminStore";

const PAGE_SIZE = 6;

export function OrganizationManager({
  store,
  notify,
  onViewBranches,
}: {
  store: AdminStore;
  notify: (message: string, tone?: "success" | "error") => void;
  onViewBranches: (organizationId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(1);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminOrganization | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(orgCategories[0]);
  const [description, setDescription] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<AdminOrganization | null>(
    null,
  );

  const { organizations, branches, services, memberships } = store.data;
  const availableCategories = Array.from(
    new Set([...orgCategories, ...organizations.map((o) => o.category)]),
  ).sort();

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = organizations.filter((org) => {
    if (categoryFilter && org.category !== categoryFilter) return false;
    if (!terms.length) return true;
    const text = [org.name, org.category, org.description]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function openCreate() {
    setModalMode("create");
    setEditing(null);
    setName("");
    setCategory(orgCategories[0]);
    setDescription("");
    setFormErrors({});
  }

  function openEdit(org: AdminOrganization) {
    setModalMode("edit");
    setEditing(org);
    setName(org.name);
    setCategory(org.category);
    setDescription(org.description);
    setFormErrors({});
  }

  function closeModal() {
    setModalMode(null);
    setEditing(null);
    setFormErrors({});
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result =
      modalMode === "edit" && editing
        ? store.updateOrganization(editing.id, { name, category, description })
        : store.createOrganization({ name, category, description });
    if ("error" in result) {
      const key = result.field ?? "name";
      setFormErrors({ [key]: result.error });
      const el = form.elements.namedItem(key);
      if (
        el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement
      ) {
        el.focus();
      }
      return;
    }
    const label =
      modalMode === "edit" ? "Organization updated" : "Organization added";
    closeModal();
    notify(result.persistent ? label : `${label} for this session only`);
  }

  function clearFilters() {
    setQuery("");
    setCategoryFilter("");
    setPage(1);
  }

  const deleteStats = deleteTarget
    ? {
        branches: branches.filter((b) => b.organizationId === deleteTarget.id)
          .length,
        services: services.filter((s) => s.organizationId === deleteTarget.id)
          .length,
        members: memberships.filter((m) => m.organizationId === deleteTarget.id)
          .length,
      }
    : null;

  return (
    <div className="stack">
      <section className="panel stack">
        <div className="admin-toolbar">
          <div className="admin-toolbar-filters">
            <SearchBar
              label="Search organizations"
              placeholder="Search name, category or description"
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPage(1);
              }}
            />
            <Select
              label="Category"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>
          <Button onClick={openCreate}>
            <Plus aria-hidden />
            Add organization
          </Button>
        </div>

        <div className="between admin-count-bar">
          <small role="status">
            Showing {filtered.length} of {organizations.length}{" "}
            {organizations.length === 1 ? "organization" : "organizations"}
          </small>
          {(query.trim() || categoryFilter) && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          caption="Organizations directory"
          rows={rows}
          rowKey={(org) => org.id}
          empty={
            organizations.length === 0 ? (
              <EmptyState
                title="No organizations yet"
                description="Create an organization before adding branches, services, or staff."
                illustration={<Building2 aria-hidden />}
                action={
                  <Button onClick={openCreate}>
                    <Plus aria-hidden />
                    Add organization
                  </Button>
                }
              />
            ) : (
              <EmptyState
                title="No matching organizations"
                description="Try another search phrase or category."
                action={
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                }
              />
            )
          }
          columns={[
            {
              key: "name",
              title: "Organization",
              render: (org) => (
                <div className="org-table-cell">
                  <OrganizationMark id={org.id} />
                  <div>
                    <strong>{org.name}</strong>
                    <small className="table-sub">
                      {org.description || "No description"}
                    </small>
                  </div>
                </div>
              ),
            },
            {
              key: "category",
              title: "Category",
              render: (org) => org.category,
            },
            {
              key: "branches",
              title: "Branches",
              render: (org) => {
                const count = branches.filter(
                  (b) => b.organizationId === org.id,
                ).length;
                return (
                  <Button
                    variant="ghost"
                    aria-label={`View branches for ${org.name}`}
                    onClick={() => onViewBranches(org.id)}
                  >
                    {count} {count === 1 ? "branch" : "branches"}
                  </Button>
                );
              },
            },
            {
              key: "services",
              title: "Services",
              render: (org) => {
                const count = services.filter(
                  (s) => s.organizationId === org.id,
                ).length;
                return `${count} ${count === 1 ? "service" : "services"}`;
              },
            },
            {
              key: "staff",
              title: "Members",
              render: (org) => {
                const count = memberships.filter(
                  (m) => m.organizationId === org.id,
                ).length;
                return `${count}`;
              },
            },
            {
              key: "actions",
              title: "Actions",
              render: (org) => (
                <div className="table-actions">
                  <Button
                    variant="ghost"
                    aria-label={`Edit ${org.name}`}
                    onClick={() => openEdit(org)}
                  >
                    <Pencil aria-hidden />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="cancel-action"
                    aria-label={`Delete ${org.name}`}
                    onClick={() => setDeleteTarget(org)}
                  >
                    <Trash2 aria-hidden />
                    Delete
                  </Button>
                </div>
              ),
            },
          ]}
        />

        <Pagination page={currentPage} pages={totalPages} onChange={setPage} />
      </section>

      <Modal
        open={modalMode !== null}
        title={modalMode === "edit" ? "Edit organization" : "Add organization"}
        onClose={closeModal}
      >
        <form
          className="stack"
          noValidate
          onSubmit={submitForm}
          onInput={(event) => {
            const target = event.target;
            if (!(
              target instanceof HTMLInputElement ||
              target instanceof HTMLSelectElement ||
              target instanceof HTMLTextAreaElement
            ))
              return;
            if (!formErrors[target.name]) return;
            const next = { ...formErrors };
            delete next[target.name];
            setFormErrors(next);
          }}
        >
          <Input
            label="Organization name"
            name="name"
            required
            placeholder="e.g. Metro Care Clinic"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={formErrors.name}
          />
          <Select
            label="Category"
            name="category"
            required
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            error={formErrors.category}
          >
            <option value="">Choose a category</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>
          <Textarea
            label="Description"
            name="description"
            placeholder="Short summary of services and appointment flow"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            error={formErrors.description}
          />
          <div className="flow-actions">
            <Button variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit">
              {modalMode === "edit" ? "Save changes" : "Create organization"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete organization?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.name} from the organization directory? This cannot be undone.`
            : ""
        }
        detail={
          deleteStats
            ? `Cascade impact: ${deleteStats.branches} branch(es), ${deleteStats.services} service(s), and ${deleteStats.members} membership(s) will also be deleted.`
            : undefined
        }
        confirmLabel="Delete organization"
        cancelLabel="Keep organization"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const result = store.deleteOrganization(deleteTarget.id);
          const removedName = deleteTarget.name;
          setDeleteTarget(null);
          if ("error" in result) {
            notify(result.error, "error");
          } else {
            notify(
              result.persistent
                ? `${removedName} deleted`
                : `${removedName} deleted for this session only`,
            );
          }
        }}
      />
    </div>
  );
}
