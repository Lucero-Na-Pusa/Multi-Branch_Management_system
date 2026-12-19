import { useId, type ComponentProps, type ReactNode } from "react";
import { ChevronDown, LoaderCircle, Search, X } from "lucide-react";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "accent" | "secondary" | "ghost" | "danger";
  pending?: boolean;
};
export function Button({
  variant = "primary",
  pending,
  children,
  className = "",
  type = "button",
  onClick,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      className={`btn ${variant} ${className}`}
      type={type}
      aria-busy={pending || undefined}
      aria-disabled={pending || props["aria-disabled"]}
      onClick={(event) => {
        if (
          pending ||
          props["aria-disabled"] === true ||
          props["aria-disabled"] === "true"
        ) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      <span className="btn-content">{children}</span>
      {pending && <LoaderCircle className="spin" aria-hidden />}
    </button>
  );
}

type Field = { label: string; error?: string; hint?: string };
function useField({
  id,
  label,
  error,
  hint,
  disabled,
  required,
  "aria-describedby": external,
}: Field & {
  id?: string;
  disabled?: boolean;
  required?: boolean;
  "aria-describedby"?: string;
}) {
  const key = useId();
  const fieldId = id || key;
  const invalid = !disabled && !!error;
  const help = invalid ? error : hint;
  return {
    label: (
      <label htmlFor={fieldId}>
        {label}
        {required && !disabled && <span aria-hidden> *</span>}
      </label>
    ),
    attrs: {
      id: fieldId,
      disabled,
      required,
      "aria-invalid": invalid || undefined,
      "aria-describedby":
        [external, help && fieldId + "-help"].filter(Boolean).join(" ") ||
        undefined,
    },
    message: help && (
      <small
        id={fieldId + "-help"}
        className={invalid ? "invalid-text" : ""}
        role={invalid ? "alert" : undefined}
      >
        {help}
      </small>
    ),
  };
}
type InputProps = Field &
  ComponentProps<"input"> & { prefixIcon?: ReactNode; endControl?: ReactNode };
export function Input({
  label,
  hint,
  error,
  prefixIcon,
  endControl,
  ...props
}: InputProps) {
  const field = useField({ label, hint, error, ...props });
  return (
    <div className="field">
      {field.label}
      <div className="control">
        {prefixIcon}
        <input {...props} {...field.attrs} />
        {endControl}
      </div>
      {field.message}
    </div>
  );
}
export function Select({
  label,
  hint,
  error,
  children,
  ...props
}: Field & ComponentProps<"select">) {
  const field = useField({ label, hint, error, ...props });
  return (
    <div className="field">
      {field.label}
      <div className="control">
        <select {...props} {...field.attrs}>
          {children}
        </select>
        <ChevronDown aria-hidden />
      </div>
      {field.message}
    </div>
  );
}
export function DatePicker(props: Omit<InputProps, "type">) {
  return <Input {...props} type="date" />;
}
type TextareaProps = Field & ComponentProps<"textarea">;
export function Textarea({ label, hint, error, ...props }: TextareaProps) {
  const field = useField({ label, hint, error, ...props });
  return (
    <div className="field">
      {field.label}
      <div className="control">
        <textarea {...props} {...field.attrs} />
      </div>
      {field.message}
    </div>
  );
}
export function Switch({
  label,
  description,
  checked,
  onChange,
  disabled,
  id,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
}) {
  const fallbackId = useId();
  const switchId = id || fallbackId;
  const descId = description ? switchId + "-desc" : undefined;
  return (
    <label className="switch-row" htmlFor={switchId}>
      <span className="switch-copy">
        <strong>{label}</strong>
        {description && <small id={descId}>{description}</small>}
      </span>
      <span className="switch-control">
        <input
          id={switchId}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-describedby={descId}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span aria-hidden="true" />
      </span>
    </label>
  );
}
export function SearchBar({
  value,
  onChange,
  label = "Search",
  placeholder = "Search branches",
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
}) {
  return (
    <Input
      type="search"
      prefixIcon={<Search aria-hidden />}
      value={value}
      label={label}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      endControl={
        value && (
          <Button
            variant="ghost"
            aria-label="Clear search"
            onClick={(event) => {
              event.currentTarget.parentElement
                ?.querySelector("input")
                ?.focus();
              onChange("");
            }}
          >
            <X />
          </Button>
        )
      }
    />
  );
}
