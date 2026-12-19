import { useEffect, useState, type FormEvent } from "react";
import { MapPin, Pencil, Plus, Settings2, Trash2 } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Input,
  Modal,
  Pagination,
  SearchBar,
  Select,
} from "../components";
import type { AdminBranch } from "./types";
import type { AdminStore } from "./useAdminStore";

const PAGE_SIZE = 6;

export function BranchManager({
  store,
  initialOrgId,
  notify,
  onConfigureBranch,
}: {
  store: AdminStore;
  initialOrgId?: string;
  notify: (message: string, tone?: "success" | "error") => void;
  onConfigureBranch: (branch: AdminBranch) => void;
}) {
  const [orgFilter, setOrgFilter] = useState(initialOrgId ?? "");
  const [cityFilter, setCityFilter] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const [modalMode, setModalMode] = useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = useState<AdminBranch | null>(null);
  const [organizationId, setOrganizationId] = useState(
    initialOrgId ?? store.data.organizations[0]?.id ?? "",
  );
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [nextQueueNumber, setNextQueueNumber] = useState("1");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<AdminBranch | null>(null);

  useEffect(() => {
    if (initialOrgId !== undefined) {
      setOrgFilter(initialOrgId);
      setPage(1);
    }
  }, [initialOrgId]);

  const {
    organizations,
    branches,
    operatingHours,
    branchServices,
    staffAssignments,
  } = store.data;

  const cities = Array.from(
    new Set(branches.map((b) => b.city.trim()).filter(Boolean)),
  ).sort();

  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = branches.filter((branch) => {
    if (orgFilter && branch.organizationId !== orgFilter) return false;
    if (cityFilter && branch.city !== cityFilter) return false;
    if (!terms.length) return true;
    const org = organizations.find((o) => o.id === branch.organizationId);
    const text = [
      branch.name,
      branch.address,
      branch.city,
      branch.contactNumber,
      org?.name ?? "",
    ]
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
    setOrganizationId(orgFilter || organizations[0]?.id || "");
    setName("");
    setAddress("");
    setCity("");
    setContactNumber("");
    setNextQueueNumber("1");
    setFormErrors({});
  }

  function openEdit(branch: AdminBranch) {
    setModalMode("edit");
    setEditing(branch);
    setOrganizationId(branch.organizationId);
    setName(branch.name);
    setAddress(branch.address);
    setCity(branch.city);
    setContactNumber(branch.contactNumber);
    setNextQueueNumber(String(branch.nextQueueNumber));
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
    const payload = {
      organizationId,
      name,
      address,
      city,
      contactNumber,
      nextQueueNumber: Number(nextQueueNumber),
    };
    const result =
      modalMode === "edit" && editing
        ? store.updateBranch(editing.id, payload)
        : store.createBranch(payload);
    if ("error" in result) {
      const key = result.field ?? "name";
      setFormErrors({ [key]: result.error });
      const el = form.elements.namedItem(key);
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
        el.focus();
      }
      return;
    }
    const label = modalMode === "edit" ? "Branch updated" : "Branch added";
    closeModal();
    notify(result.persistent ? label : `${label} for this session only`);
  }

  function clearFilters() {
    setOrgFilter("");
    setCityFilter("");
    setQuery("");
    setPage(1);
  }

  const deleteStats = deleteTarget
    ? {
        hours: operatingHours.filter((h) => h.branchId === deleteTarget.id)
          .length,
        services: branchServices.filter((s) => s.branchId === deleteTarget.id)
          .length,
        staff: staffAssignments.filter((sa) => sa.branchId === deleteTarget.id)
          .length,
      }
    : null;

  return (
    <div className="stack">
      <section className="panel stack">
        <div className="admin-toolbar">
          <div className="admin-toolbar-filters three">
            <SearchBar
              label="Search branches"
              placeholder="Search branch, address or contact"
              value={query}
              onChange={(value) => {
                setQuery(value);
                setPage(1);
              }}
            />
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
            <Select
              label="City"
              value={cityFilter}
              onChange={(event) => {
                setCityFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>
          <Button onClick={openCreate} disabled={organizations.length === 0}>
            <Plus aria-hidden />
            Add branch
          </Button>
        </div>

        <div className="between admin-count-bar">
          <small role="status">
            Showing {filtered.length} of {branches.length}{" "}
            {branches.length === 1 ? "branch" : "branches"}
          </small>
          {(query.trim() || orgFilter || cityFilter) && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>

        <DataTable
          caption="Branches list"
          rows={rows}
          rowKey={(branch) => branch.id}
          empty={
            branches.length === 0 ? (
              <EmptyState
                title="No branches yet"
                description="Add a branch under an organization to start configuring services and hours."
                illustration={<MapPin aria-hidden />}
                action={
                  organizations.length > 0 && (
                    <Button onClick={openCreate}>
                      <Plus aria-hidden />
                      Add branch
                    </Button>
                  )
                }
              />
            ) : (
              <EmptyState
                title="No matching branches"
                description="Try another search query, organization, or city."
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
              key: "branch",
              title: "Branch",
              render: (branch) => (
                <div>
                  <strong>{branch.name}</strong>
                  <small className="table-sub">{branch.address}</small>
                </div>
              ),
            },
            {
              key: "organization",
              title: "Organization",
              render: (branch) =>
                organizations.find((o) => o.id === branch.organizationId)
                  ?.name ?? "—",
            },
            {
              key: "city",
              title: "City",
              render: (branch) => branch.city,
            },
            {
              key: "contact",
              title: "Contact",
              render: (branch) => branch.contactNumber || "—",
            },
            {
              key: "queue",
              title: "Next ticket #",
              render: (branch) => (
                <span className="metric-num">#{branch.nextQueueNumber}</span>
              ),
            },
            {
              key: "actions",
              title: "Actions",
              render: (branch) => {
                const orgName =
                  organizations.find((o) => o.id === branch.organizationId)
                    ?.name ?? "Org";
                return (
                  <div className="table-actions">
                    <Button
                      variant="ghost"
                      aria-label={`Setup ${branch.name} (${orgName})`}
                      onClick={() => onConfigureBranch(branch)}
                    >
                      <Settings2 aria-hidden />
                      Setup
                    </Button>
                    <Button
                      variant="ghost"
                      aria-label={`Edit ${branch.name} (${orgName})`}
                      onClick={() => openEdit(branch)}
                    >
                      <Pencil aria-hidden />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      className="cancel-action"
                      aria-label={`Delete ${branch.name} (${orgName})`}
                      onClick={() => setDeleteTarget(branch)}
                    >
                      <Trash2 aria-hidden />
                      Delete
                    </Button>
                  </div>
                );
              },
            },
          ]}
        />

        <Pagination page={currentPage} pages={totalPages} onChange={setPage} />
      </section>

      <Modal
        open={modalMode !== null}
        title={modalMode === "edit" ? "Edit branch" : "Add branch"}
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
              target instanceof HTMLSelectElement
            ))
              return;
            if (!formErrors[target.name]) return;
            const next = { ...formErrors };
            delete next[target.name];
            setFormErrors(next);
          }}
        >
          <Select
            label="Organization"
            name="organizationId"
            hint={
              editing && editing.organizationId !== organizationId
                ? "Moving this branch removes its service settings and staff assignments."
                : undefined
            }
            required
            value={organizationId}
            onChange={(event) => setOrganizationId(event.target.value)}
            error={formErrors.organizationId}
          >
            <option value="">Choose an organization</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </Select>
          <Input
            label="Branch name"
            name="name"
            required
            placeholder="e.g. Ortigas Branch"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={formErrors.name}
          />
          <div className="two-col">
            <Input
              label="City"
              name="city"
              required
              placeholder="e.g. Pasig"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              error={formErrors.city}
            />
            <Input
              label="Next queue number"
              name="nextQueueNumber"
              type="number"
              min={1}
              required
              value={nextQueueNumber}
              onChange={(event) => setNextQueueNumber(event.target.value)}
              error={formErrors.nextQueueNumber}
            />
          </div>
          <Input
            label="Street address"
            name="address"
            required
            placeholder="e.g. Emerald Avenue, Ortigas Center"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            error={formErrors.address}
          />
          <Input
            label="Contact number"
            name="contactNumber"
            type="tel"
            placeholder="+63 2 8555 0100"
            value={contactNumber}
            onChange={(event) => setContactNumber(event.target.value)}
            error={formErrors.contactNumber}
          />
          <div className="flow-actions">
            <Button variant="secondary" onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit">
              {modalMode === "edit" ? "Save changes" : "Create branch"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete branch?"
        description={
          deleteTarget ? `Remove ${deleteTarget.name} permanently?` : ""
        }
        detail={
          deleteStats
            ? `This removes ${deleteStats.services} branch service configuration(s), ${deleteStats.hours} operating hour rule(s), and ${deleteStats.staff} staff assignment(s).`
            : undefined
        }
        confirmLabel="Delete branch"
        cancelLabel="Keep branch"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const result = store.deleteBranch(deleteTarget.id);
          const removed = deleteTarget.name;
          setDeleteTarget(null);
          if ("error" in result) notify(result.error, "error");
          else
            notify(
              result.persistent
                ? `${removed} deleted`
                : `${removed} deleted for this session only`,
            );
        }}
      />
    </div>
  );
}
