import { useLayoutEffect, useId, useRef, type ReactNode } from "react";
import { CircleCheck, CircleX, TicketCheck, X, SearchX } from "lucide-react";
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
    <div className="toast">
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
