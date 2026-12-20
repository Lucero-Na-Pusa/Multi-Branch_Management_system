import { useState, type FormEvent } from "react";
import { Clock3, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import {
  ActiveBadge,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Input,
  Modal,
  SearchBar,
  Select,
  Switch,
  Textarea,
} from "../components";
import {
  WEEKDAYS,
  WEEKDAY_LABELS,
  type BranchServiceItem,
  type OperatingHour,
  type OrgService,
  type Weekday,
} from "./types";
import type { AdminStore } from "./useAdminStore";

type Tab = "services" | "hours";

export function ServicesAndHoursManager({
  store,
  initialOrgId,
  initialBranchId,
  notify,
}: {
  store: AdminStore;
  initialOrgId?: string;
  initialBranchId?: string;
  notify: (message: string, tone?: "success" | "error") => void;
}) {
  const { organizations, branches, services, branchServices, operatingHours } =
    store.data;

  const [tab, setTab] = useState<Tab>("services");
  const [orgId, setOrgId] = useState(
    initialOrgId || organizations[0]?.id || "",
  );
  const activeOrgId = organizations.some((o) => o.id === orgId)
    ? orgId
    : (organizations[0]?.id ?? "");
  const orgBranches = branches.filter((b) => b.organizationId === activeOrgId);
  const [branchId, setBranchId] = useState(
    initialBranchId || orgBranches[0]?.id || "",
  );
  const activeBranchId = orgBranches.some((b) => b.id === branchId)
    ? branchId
    : (orgBranches[0]?.id ?? "");

  const activeBranch = orgBranches.find((b) => b.id === activeBranchId);

  // Catalog service modal state
  const [catalogQuery, setCatalogQuery] = useState("");
  const [serviceModal, setServiceModal] = useState<"create" | "edit" | null>(
    null,
  );
  const [editingService, setEditingService] = useState<OrgService | null>(null);
  const [serviceName, setServiceName] = useState("");
  const [serviceDesc, setServiceDesc] = useState("");
  const [serviceErrors, setServiceErrors] = useState<Record<string, string>>(
    {},
  );
  const [deleteServiceTarget, setDeleteServiceTarget] =
    useState<OrgService | null>(null);

  // Branch service pricing/duration modal state
  const [branchServiceModalOpen, setBranchServiceModalOpen] = useState(false);
  const [editingBranchService, setEditingBranchService] =
    useState<BranchServiceItem | null>(null);
  const [bsServiceId, setBsServiceId] = useState("");
  const [bsPrice, setBsPrice] = useState("500");
  const [bsDuration, setBsDuration] = useState("30");
  const [bsActive, setBsActive] = useState(true);
  const [bsErrors, setBsErrors] = useState<Record<string, string>>({});
  const [removeBsTarget, setRemoveBsTarget] =
    useState<BranchServiceItem | null>(null);

  // Operating hours modal state
  const [hourModal, setHourModal] = useState<"create" | "edit" | null>(null);
  const [editingHour, setEditingHour] = useState<OperatingHour | null>(null);
  const [weekday, setWeekday] = useState<Weekday>("MONDAY");
  const [opensAt, setOpensAt] = useState("09:00");
  const [closesAt, setClosesAt] = useState("17:00");
  const [hourErrors, setHourErrors] = useState<Record<string, string>>({});
  const [deleteHourTarget, setDeleteHourTarget] =
    useState<OperatingHour | null>(null);
  const [confirmPreset, setConfirmPreset] = useState(false);

  const orgServices = services.filter((s) => s.organizationId === activeOrgId);
  const filteredCatalog = orgServices.filter((s) => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q)
    );
  });

  const currentBranchServices = activeBranch
    ? branchServices.filter((bs) => bs.branchId === activeBranch.id)
    : [];
  const enabledServiceIds = new Set(
    currentBranchServices.map((bs) => bs.serviceId),
  );
  const unassignedServices = orgServices.filter(
    (s) => !enabledServiceIds.has(s.id),
  );

  const branchHours = activeBranch
    ? operatingHours.filter((oh) => oh.branchId === activeBranch.id)
    : [];

  function openCreateService() {
    setServiceModal("create");
    setEditingService(null);
    setServiceName("");
    setServiceDesc("");
    setServiceErrors({});
  }

  function openEditService(item: OrgService) {
    setServiceModal("edit");
    setEditingService(item);
    setServiceName(item.name);
    setServiceDesc(item.description);
    setServiceErrors({});
  }

  function submitServiceForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result =
      serviceModal === "edit" && editingService
        ? store.updateService(editingService.id, {
            name: serviceName,
            description: serviceDesc,
          })
        : store.createService({
            organizationId: activeOrgId,
            name: serviceName,
            description: serviceDesc,
          });
    if ("error" in result) {
      const key = result.field ?? "name";
      setServiceErrors({ [key]: result.error });
      const el = form.elements.namedItem(key);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        el.focus();
      }
      return;
    }
    const label =
      serviceModal === "edit" ? "Service updated" : "Catalog service created";
    setServiceModal(null);
    setEditingService(null);
    notify(result.persistent ? label : `${label} for this session only`);
  }

  function openAddBranchService(defaultServiceId?: string) {
    setEditingBranchService(null);
    setBsServiceId(defaultServiceId ?? unassignedServices[0]?.id ?? "");
    setBsPrice("500");
    setBsDuration("30");
    setBsActive(true);
    setBsErrors({});
    setBranchServiceModalOpen(true);
  }

  function openEditBranchService(item: BranchServiceItem) {
    setEditingBranchService(item);
    setBsServiceId(item.serviceId);
    setBsPrice(String(item.price));
    setBsDuration(String(item.durationMinutes));
    setBsActive(item.isActive);
    setBsErrors({});
    setBranchServiceModalOpen(true);
  }

  function submitBranchService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeBranch) return;
    const form = event.currentTarget;
    const result = store.upsertBranchService({
      branchId: activeBranch.id,
      serviceId: bsServiceId,
      price: bsPrice.trim() ? Number(bsPrice) : NaN,
      durationMinutes: Number(bsDuration),
      isActive: bsActive,
    });
    if ("error" in result) {
      const key = result.field ?? "price";
      setBsErrors({ [key]: result.error });
      const el = form.elements.namedItem(key);
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
        el.focus();
      }
      return;
    }
    setBranchServiceModalOpen(false);
    setEditingBranchService(null);
    notify(
      result.persistent
        ? "Branch service saved"
        : "Branch service saved for this session only",
    );
  }

  function openCreateHour(day: Weekday = "MONDAY") {
    setHourModal("create");
    setEditingHour(null);
    setWeekday(day);
    setOpensAt("09:00");
    setClosesAt("17:00");
    setHourErrors({});
  }

  function openEditHour(period: OperatingHour) {
    setHourModal("edit");
    setEditingHour(period);
    setWeekday(period.weekday);
    setOpensAt(period.opensAt);
    setClosesAt(period.closesAt);
    setHourErrors({});
  }

  function submitHour(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeBranch) return;
    const form = event.currentTarget;
    const result =
      hourModal === "edit" && editingHour
        ? store.updateOperatingHour(editingHour.id, {
            weekday,
            opensAt,
            closesAt,
          })
        : store.addOperatingHour({
            branchId: activeBranch.id,
            weekday,
            opensAt,
            closesAt,
          });
    if ("error" in result) {
      const key = result.field ?? "opensAt";
      setHourErrors({ [key]: result.error });
      const el = form.elements.namedItem(key);
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
        el.focus();
      }
      return;
    }
    const label =
      hourModal === "edit"
        ? "Operating hours updated"
        : "Operating hours added";
    setHourModal(null);
    setEditingHour(null);
    notify(result.persistent ? label : `${label} for this session only`);
  }

  if (organizations.length === 0) {
    return (
      <EmptyState
        title="No organizations available"
        description="Add an organization first before configuring services or operating hours."
      />
    );
  }

  return (
    <div className="stack">
      <section className="panel stack">
        <div className="admin-context-bar">
          <div className="admin-context-selects">
            <Select
              label="Organization"
              value={activeOrgId}
              onChange={(event) => setOrgId(event.target.value)}
            >
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </Select>
            <Select
              label="Branch"
              value={activeBranchId}
              disabled={orgBranches.length === 0}
              onChange={(event) => setBranchId(event.target.value)}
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

          <div
            className="admin-tabs"
            role="tablist"
            aria-label="Configuration sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "services"}
              onClick={() => setTab("services")}
            >
              <Layers aria-hidden />
              Services
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "hours"}
              onClick={() => setTab("hours")}
            >
              <Clock3 aria-hidden />
              Operating hours
            </button>
          </div>
        </div>
      </section>

      {tab === "services" ? (
        <div className="stack">
          <section className="panel stack">
            <div className="between admin-section-head">
              <div>
                <h2>
                  {activeBranch
                    ? `${activeBranch.name} service menu`
                    : "Branch service menu"}
                </h2>
                <small>
                  Configure branch pricing, duration, and active availability.
                </small>
              </div>
              {activeBranch && (
                <Button
                  onClick={() => openAddBranchService()}
                  disabled={unassignedServices.length === 0}
                >
                  <Plus aria-hidden />
                  Enable service
                </Button>
              )}
            </div>

            {!activeBranch ? (
              <EmptyState
                title="No branch selected"
                description="Create a branch for this organization to enable services."
              />
            ) : (
              <DataTable
                caption="Branch services"
                rows={currentBranchServices}
                rowKey={(item) => item.id}
                empty={
                  <EmptyState
                    title="No services enabled at this branch"
                    description={
                      orgServices.length
                        ? "Enable a service from the organization catalog below."
                        : "Add a service to the organization catalog first."
                    }
                    action={
                      unassignedServices.length > 0 && (
                        <Button onClick={() => openAddBranchService()}>
                          <Plus aria-hidden />
                          Enable service
                        </Button>
                      )
                    }
                  />
                }
                columns={[
                  {
                    key: "service",
                    title: "Service",
                    render: (item) => {
                      const srv = orgServices.find(
                        (s) => s.id === item.serviceId,
                      );
                      return (
                        <div>
                          <strong>{srv?.name ?? "Service"}</strong>
                          {srv?.description && (
                            <small className="table-sub">
                              {srv.description}
                            </small>
                          )}
                        </div>
                      );
                    },
                  },
                  {
                    key: "price",
                    title: "Price",
                    render: (item) =>
                      item.price === 0
                        ? "Free"
                        : `₱${item.price.toLocaleString("en-PH", {
                            minimumFractionDigits: item.price % 1 === 0 ? 0 : 2,
                          })}`,
                  },
                  {
                    key: "duration",
                    title: "Duration",
                    render: (item) => `${item.durationMinutes} min`,
                  },
                  {
                    key: "status",
                    title: "Status",
                    render: (item) => <ActiveBadge active={item.isActive} />,
                  },
                  {
                    key: "actions",
                    title: "Actions",
                    render: (item) => {
                      const srvName =
                        orgServices.find((s) => s.id === item.serviceId)
                          ?.name ?? "Service";
                      return (
                        <div className="table-actions">
                          <Button
                            variant="ghost"
                            aria-label={`${
                              item.isActive ? "Pause" : "Activate"
                            } ${srvName}`}
                            onClick={() => {
                              const res = store.toggleBranchService(
                                item.id,
                                !item.isActive,
                              );
                              if ("ok" in res) {
                                notify(
                                  `${srvName} ${
                                    item.isActive ? "paused" : "activated"
                                  }`,
                                );
                              }
                            }}
                          >
                            {item.isActive ? "Pause" : "Activate"}
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label={`Edit ${srvName} pricing`}
                            onClick={() => openEditBranchService(item)}
                          >
                            <Pencil aria-hidden />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            className="cancel-action"
                            aria-label={`Remove ${srvName} from branch`}
                            onClick={() => setRemoveBsTarget(item)}
                          >
                            <Trash2 aria-hidden />
                            Remove
                          </Button>
                        </div>
                      );
                    },
                  },
                ]}
              />
            )}
          </section>

          <section className="panel stack">
            <div className="between admin-section-head">
              <div>
                <h2>Organization service catalog</h2>
                <small>
                  Shared services available to branches in this organization.
                </small>
              </div>
              <Button variant="secondary" onClick={openCreateService}>
                <Plus aria-hidden />
                Add catalog service
              </Button>
            </div>

            <div className="admin-toolbar-filters single">
              <SearchBar
                label="Search catalog services"
                placeholder="Search service name or description"
                value={catalogQuery}
                onChange={setCatalogQuery}
              />
            </div>

            <DataTable
              caption="Organization service catalog"
              rows={filteredCatalog}
              rowKey={(item) => item.id}
              empty={
                orgServices.length === 0 ? (
                  <EmptyState
                    title="No catalog services yet"
                    description="Create a service to offer it across branches."
                    action={
                      <Button onClick={openCreateService}>
                        <Plus aria-hidden />
                        Add catalog service
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    title="No matching services"
                    description="Try a different search keyword."
                    action={
                      <Button
                        variant="secondary"
                        onClick={() => setCatalogQuery("")}
                      >
                        Clear search
                      </Button>
                    }
                  />
                )
              }
              columns={[
                {
                  key: "name",
                  title: "Service",
                  render: (item) => (
                    <div>
                      <strong>{item.name}</strong>
                      <small className="table-sub">
                        {item.description || "No description"}
                      </small>
                    </div>
                  ),
                },
                {
                  key: "branches",
                  title: "Offered at",
                  render: (item) => {
                    const count = branchServices.filter(
                      (bs) => bs.serviceId === item.id,
                    ).length;
                    return `${count} ${count === 1 ? "branch" : "branches"}`;
                  },
                },
                {
                  key: "actions",
                  title: "Actions",
                  render: (item) => (
                    <div className="table-actions">
                      {activeBranch && !enabledServiceIds.has(item.id) && (
                        <Button
                          variant="ghost"
                          onClick={() => openAddBranchService(item.id)}
                        >
                          Enable here
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        aria-label={`Edit catalog service ${item.name}`}
                        onClick={() => openEditService(item)}
                      >
                        <Pencil aria-hidden />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        className="cancel-action"
                        aria-label={`Delete catalog service ${item.name}`}
                        onClick={() => setDeleteServiceTarget(item)}
                      >
                        <Trash2 aria-hidden />
                        Delete
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </section>
        </div>
      ) : (
        <section className="panel stack">
          <div className="between admin-section-head">
            <div>
              <h2>
                {activeBranch
                  ? `${activeBranch.name} operating hours`
                  : "Operating hours"}
              </h2>
              <small>
                Supports split shifts (multiple periods per weekday).
              </small>
            </div>
            {activeBranch && (
              <div className="row">
                <Button
                  variant="secondary"
                  onClick={() => setConfirmPreset(true)}
                >
                  Apply Mon–Fri 09:00–17:00
                </Button>
                <Button onClick={() => openCreateHour("MONDAY")}>
                  <Plus aria-hidden />
                  Add hours
                </Button>
              </div>
            )}
          </div>

          {!activeBranch ? (
            <EmptyState
              title="No branch selected"
              description="Add a branch under this organization to manage its weekly schedule."
            />
          ) : (
            <div
              className="hours-grid"
              role="list"
              aria-label="Weekly schedule"
            >
              {WEEKDAYS.map((day) => {
                const periods = branchHours
                  .filter((oh) => oh.weekday === day)
                  .sort((a, b) => a.opensAt.localeCompare(b.opensAt));
                return (
                  <article key={day} className="hours-day" role="listitem">
                    <div className="between hours-day-head">
                      <strong>{WEEKDAY_LABELS[day]}</strong>
                      <Button
                        variant="ghost"
                        aria-label={`Add ${WEEKDAY_LABELS[day]} hours`}
                        onClick={() => openCreateHour(day)}
                      >
                        <Plus aria-hidden />
                        Add
                      </Button>
                    </div>
                    {periods.length ? (
                      <ul className="hours-periods">
                        {periods.map((period) => (
                          <li key={period.id} className="between period-chip">
                            <span className="metric-num">
                              {period.opensAt} – {period.closesAt}
                            </span>
                            <div className="row">
                              <Button
                                variant="ghost"
                                aria-label={`Edit ${WEEKDAY_LABELS[day]} ${period.opensAt}`}
                                onClick={() => openEditHour(period)}
                              >
                                <Pencil aria-hidden />
                              </Button>
                              <Button
                                variant="ghost"
                                className="cancel-action"
                                aria-label={`Remove ${WEEKDAY_LABELS[day]} ${period.opensAt}`}
                                onClick={() => setDeleteHourTarget(period)}
                              >
                                <Trash2 aria-hidden />
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="hours-closed">Closed</span>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Catalog service modal */}
      <Modal
        open={serviceModal !== null}
        title={
          serviceModal === "edit"
            ? "Edit catalog service"
            : "Add catalog service"
        }
        onClose={() => setServiceModal(null)}
      >
        <form
          className="stack"
          noValidate
          onSubmit={submitServiceForm}
          onInput={(event) => {
            const target = event.target;
            if (!(
              target instanceof HTMLInputElement ||
              target instanceof HTMLTextAreaElement
            ))
              return;
            if (!serviceErrors[target.name]) return;
            const next = { ...serviceErrors };
            delete next[target.name];
            setServiceErrors(next);
          }}
        >
          <Input
            label="Service name"
            name="name"
            required
            placeholder="e.g. Root canal consultation"
            value={serviceName}
            onChange={(event) => setServiceName(event.target.value)}
            error={serviceErrors.name}
          />
          <Textarea
            label="Description"
            name="description"
            placeholder="What is included in this appointment?"
            value={serviceDesc}
            onChange={(event) => setServiceDesc(event.target.value)}
            error={serviceErrors.description}
          />
          <div className="flow-actions">
            <Button variant="secondary" onClick={() => setServiceModal(null)}>
              Cancel
            </Button>
            <Button type="submit">
              {serviceModal === "edit" ? "Save service" : "Create service"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteServiceTarget !== null}
        title="Delete catalog service?"
        description={
          deleteServiceTarget
            ? `Delete ${deleteServiceTarget.name} from the organization catalog?`
            : ""
        }
        detail="This will also remove this service from every branch offering it."
        confirmLabel="Delete service"
        cancelLabel="Keep service"
        onCancel={() => setDeleteServiceTarget(null)}
        onConfirm={() => {
          if (!deleteServiceTarget) return;
          const res = store.deleteService(deleteServiceTarget.id);
          const removed = deleteServiceTarget.name;
          setDeleteServiceTarget(null);
          if ("error" in res) notify(res.error, "error");
          else notify(`${removed} deleted`);
        }}
      />

      {/* Branch service modal */}
      <Modal
        open={branchServiceModalOpen}
        title={
          editingBranchService
            ? "Edit branch service"
            : "Enable service at branch"
        }
        onClose={() => setBranchServiceModalOpen(false)}
      >
        <form
          className="stack"
          noValidate
          onSubmit={submitBranchService}
          onInput={(event) => {
            const target = event.target;
            if (!(
              target instanceof HTMLInputElement ||
              target instanceof HTMLSelectElement
            ))
              return;
            if (!bsErrors[target.name]) return;
            const next = { ...bsErrors };
            delete next[target.name];
            setBsErrors(next);
          }}
        >
          <Select
            label="Service"
            name="serviceId"
            value={bsServiceId}
            disabled={editingBranchService !== null}
            onChange={(event) => setBsServiceId(event.target.value)}
          >
            {editingBranchService
              ? orgServices
                  .filter((s) => s.id === editingBranchService.serviceId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))
              : unassignedServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
          </Select>
          <div className="two-col">
            <Input
              label="Price (PHP)"
              name="price"
              type="number"
              min={0}
              step="0.01"
              required
              value={bsPrice}
              onChange={(event) => setBsPrice(event.target.value)}
              error={bsErrors.price}
            />
            <Input
              label="Duration (minutes)"
              name="durationMinutes"
              type="number"
              min={5}
              max={480}
              required
              value={bsDuration}
              onChange={(event) => setBsDuration(event.target.value)}
              error={bsErrors.durationMinutes}
            />
          </div>
          <Switch
            label="Active for booking"
            description="Paused services are excluded from the active service count."
            checked={bsActive}
            onChange={setBsActive}
          />
          <div className="flow-actions">
            <Button
              variant="secondary"
              onClick={() => setBranchServiceModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save configuration</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={removeBsTarget !== null}
        title="Remove service from branch?"
        description="Customers will no longer see this service when booking at this branch."
        confirmLabel="Remove service"
        cancelLabel="Keep service"
        onCancel={() => setRemoveBsTarget(null)}
        onConfirm={() => {
          if (!removeBsTarget) return;
          const res = store.removeBranchService(removeBsTarget.id);
          setRemoveBsTarget(null);
          if ("error" in res) notify(res.error, "error");
          else notify("Service removed from branch");
        }}
      />

      {/* Operating hours modal */}
      <Modal
        open={hourModal !== null}
        title={
          hourModal === "edit" ? "Edit operating hours" : "Add operating hours"
        }
        onClose={() => setHourModal(null)}
      >
        <form
          className="stack"
          noValidate
          onSubmit={submitHour}
          onInput={(event) => {
            const target = event.target;
            if (!(
              target instanceof HTMLInputElement ||
              target instanceof HTMLSelectElement
            ))
              return;
            if (!hourErrors[target.name]) return;
            const next = { ...hourErrors };
            delete next[target.name];
            setHourErrors(next);
          }}
        >
          <Select
            label="Weekday"
            name="weekday"
            value={weekday}
            onChange={(event) => setWeekday(event.target.value as Weekday)}
          >
            {WEEKDAYS.map((day) => (
              <option key={day} value={day}>
                {WEEKDAY_LABELS[day]}
              </option>
            ))}
          </Select>
          <div className="two-col">
            <Input
              label="Opens at"
              name="opensAt"
              type="time"
              required
              value={opensAt}
              onChange={(event) => setOpensAt(event.target.value)}
              error={hourErrors.opensAt}
            />
            <Input
              label="Closes at"
              name="closesAt"
              type="time"
              required
              value={closesAt}
              onChange={(event) => setClosesAt(event.target.value)}
              error={hourErrors.closesAt}
            />
          </div>
          <small>
            24-hour schedule. Add multiple periods on the same day for lunch or
            mid-day breaks.
          </small>
          <div className="flow-actions">
            <Button variant="secondary" onClick={() => setHourModal(null)}>
              Cancel
            </Button>
            <Button type="submit">
              {hourModal === "edit" ? "Save hours" : "Add period"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteHourTarget !== null}
        title="Remove operating period?"
        description={
          deleteHourTarget
            ? `Remove ${WEEKDAY_LABELS[deleteHourTarget.weekday]} ${deleteHourTarget.opensAt} – ${deleteHourTarget.closesAt}?`
            : ""
        }
        confirmLabel="Remove hours"
        cancelLabel="Keep hours"
        onCancel={() => setDeleteHourTarget(null)}
        onConfirm={() => {
          if (!deleteHourTarget) return;
          const res = store.deleteOperatingHour(deleteHourTarget.id);
          setDeleteHourTarget(null);
          if ("error" in res) notify(res.error, "error");
          else notify("Operating hours removed");
        }}
      />

      <ConfirmDialog
        open={confirmPreset}
        title="Apply Mon–Fri 09:00–17:00?"
        description="This replaces existing Monday through Friday periods at this branch with 09:00 – 17:00 while keeping weekend hours intact."
        confirmLabel="Apply preset"
        cancelLabel="Cancel"
        variant="primary"
        onCancel={() => setConfirmPreset(false)}
        onConfirm={() => {
          setConfirmPreset(false);
          if (!activeBranch) return;
          const res = store.applyWeekdayPreset(
            activeBranch.id,
            "09:00",
            "17:00",
          );
          if ("error" in res) notify(res.error, "error");
          else notify("Weekday hours updated");
        }}
      />
    </div>
  );
}
