import { useLayoutEffect, useId, useRef, type ReactNode } from "react";
import {
  BriefcaseBusiness,
  CircleAlert,
  CircleCheck,
  CirclePause,
  CircleX,
  RotateCw,
  SearchX,
  ShieldCheck,
  TicketCheck,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "./controls";

const icons = { Booked: TicketCheck, Done: CircleCheck, Cancelled: CircleX };
export type Status = keyof typeof icons;
export function StatusBadge({ status }: { status: Status }) {
  const Icon = icons[status];
  return (
    <span className="badge" data-status={status}>
      <Icon aria-hidden />
      {status}
    </span>
  );
}

const roleMeta = {
  ADMIN: { label: "Admin", icon: ShieldCheck },
  STAFF: { label: "Staff", icon: BriefcaseBusiness },
  CUSTOMER: { label: "Customer", icon: UserRound },
} as const;

export function RoleBadge({ role }: { role: keyof typeof roleMeta }) {
  const { label, icon: Icon } = roleMeta[role];
  return (
    <span className="badge role-badge" data-role={role}>
      <Icon aria-hidden />
      {label}
    </span>
  );
}

export function ActiveBadge({
  active,
  activeLabel = "Active",
  inactiveLabel = "Paused",
}: {
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  const Icon = active ? CircleCheck : CirclePause;
  return (
    <span className="badge active-badge" data-active={active}>
      <Icon aria-hidden />
      {active ? activeLabel : inactiveLabel}
    </span>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!open) return;
    dialog.showModal();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = oldOverflow;
    };
  }, [open]);
  useLayoutEffect(() => {
    if (open) {
      ref.current?.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [open, title]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="modal"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-body stack">
        <div className="between">
          <h2 ref={heading} tabIndex={-1} id={titleId}>
            {title}
          </h2>
          <Button aria-label="Close dialog" variant="ghost" onClick={onClose}>
            <X />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function EmptyState({
  title,
  description,
  action,
  illustration = <SearchX aria-hidden />,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  illustration?: ReactNode;
}) {
  return (
    <div className="empty">
      {illustration}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
export function Skeleton({
  rows = 3,
  label = "Loading",
}: {
  rows?: number;
  label?: string;
}) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} />
      ))}
    </div>
  );
}

export function LoadingState({
  label = "Loading content",
  variant = "table",
}: {
  label?: string;
  variant?: "stats" | "table" | "cards" | "form";
}) {
  return (
    <div
      className={"loading-state loading-" + variant}
      role="status"
      aria-busy="true"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
      {variant === "stats" ? (
        <>
          <div className="loading-kpi-grid">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="skeleton loading-box">
                <span />
                <span />
              </div>
            ))}
          </div>
          <div className="skeleton loading-box">
            <span />
            <span />
            <span />
          </div>
        </>
      ) : variant === "cards" ? (
        <div className="loading-card-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton loading-box">
              <span />
              <span />
              <span />
            </div>
          ))}
        </div>
      ) : variant === "form" ? (
        <div className="skeleton loading-box">
          <span />
          <span />
          <span />
          <span />
        </div>
      ) : (
        <div className="skeleton loading-box">
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = "Try again",
  compact = false,
}: {
  title: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={compact ? "error-state compact" : "error-state"}
      role="alert"
    >
      <CircleAlert aria-hidden />
      <div className="stack">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          <RotateCw aria-hidden />
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  detail,
  confirmLabel,
  cancelLabel = "Cancel",
  variant = "danger",
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  detail?: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p>{description}</p>
      {detail && <p className="confirm-detail">{detail}</p>}
      <div className="flow-actions">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          {cancelLabel}
        </Button>
        <Button variant={variant} pending={pending} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function Toast({
  message,
  onDismiss,
  tone = "success",
}: {
  message: string;
  onDismiss: () => void;
  tone?: "success" | "error";
}) {
  const Icon = tone === "success" ? CircleCheck : CircleX;
  return (
    <div className="toast" data-tone={tone}>
      <Icon aria-hidden />
      <span role={tone === "error" ? "alert" : "status"}>{message}</span>
      <Button
        aria-label="Dismiss notification"
        variant="ghost"
        onClick={onDismiss}
      >
        <X />
      </Button>
    </div>
  );
}
