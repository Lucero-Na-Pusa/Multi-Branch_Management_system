import { useEffect, useState, type FormEvent } from "react";
import {
  Bell,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RotateCcw,
  Save,
  UserRound,
} from "lucide-react";
import { Button, ConfirmDialog, Input, RoleBadge, Switch } from "../components";
import {
  initialsOf,
  type ProfileController,
  type ProfileRole,
} from "./useProfile";
import "../styles/profile.css";

const roleMap = {
  customer: "CUSTOMER",
  staff: "STAFF",
  admin: "ADMIN",
} as const;

export type ProfileContextItem = {
  label: string;
  value: string;
};

function PasswordField({
  label,
  name,
  placeholder,
  value,
  onChange,
  error,
  visible,
  onToggle,
}: {
  label: string;
  name: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <Input
      label={label}
      name={name}
      type={visible ? "text" : "password"}
      placeholder={placeholder}
      autoComplete="new-password"
      required
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error}
      endControl={
        <Button
          variant="ghost"
          onClick={onToggle}
          aria-label={
            visible
              ? `Hide ${label.toLowerCase()}`
              : `Show ${label.toLowerCase()}`
          }
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      }
    />
  );
}

export function ProfileSettings({
  role,
  profileState,
  dark,
  toggleTheme,
  notify,
  contextItems = [],
}: {
  role: ProfileRole;
  profileState: ProfileController;
  dark: boolean;
  toggleTheme: () => void;
  notify: (message: string, tone?: "success" | "error") => void;
  contextItems?: ProfileContextItem[];
}) {
  const { profile, isModified, saveDetails, updatePreferences, resetProfile } =
    profileState;

  const [fullName, setFullName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [detailErrors, setDetailErrors] = useState<Record<string, string>>({});

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>(
    {},
  );
  const [passwordChecked, setPasswordChecked] = useState(false);

  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setFullName(profile.name);
    setEmail(profile.email);
    setPhone(profile.phone);
  }, [profile.name, profile.email, profile.phone]);

  function handleDetailsSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const result = saveDetails({ name: fullName, email, phone });
    if ("error" in result) {
      setDetailErrors({ [result.field]: result.error });
      const field = form.elements.namedItem(result.field);
      if (field instanceof HTMLInputElement) field.focus();
      return;
    }
    setDetailErrors({});
    notify(
      result.persistent
        ? "Profile updated"
        : "Profile updated for this session only",
    );
  }

  function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const issues: Record<string, string> = {};
    if (!currentPassword) {
      issues.currentPassword = "Enter your current password.";
    }
    if (!newPassword || newPassword.length < 8) {
      issues.newPassword = "Use at least 8 characters.";
    } else if (newPassword === currentPassword) {
      issues.newPassword =
        "Choose a new password that differs from your current one.";
    }
    if (!confirmPassword || confirmPassword !== newPassword) {
      issues.confirmPassword = "Enter the same new password again.";
    }
    setPasswordErrors(issues);
    const first = Object.keys(issues)[0];
    if (first) {
      setPasswordChecked(false);
      const field = form.elements.namedItem(first);
      if (field instanceof HTMLInputElement) field.focus();
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setPasswordChecked(true);
    notify("Password requirements verified");
  }

  function togglePreference(
    key: keyof typeof profile.preferences,
    checked: boolean,
  ) {
    const persistent = updatePreferences({ [key]: checked });
    notify(
      persistent
        ? "Preferences saved"
        : "Preferences updated for this session only",
    );
  }

  return (
    <div className="profile-page stack">
      <section className="profile-hero" aria-label="Account summary">
        <div className="profile-identity">
          <span className="initials profile-avatar" aria-hidden="true">
            {initialsOf(profile.name)}
          </span>
          <div className="stack">
            <div className="row">
              <h2>{profile.name}</h2>
              <RoleBadge role={roleMap[role]} />
            </div>
            <p>{profile.email}</p>
            <small>Member since {profile.memberSince}</small>
          </div>
        </div>
        {contextItems.length > 0 && (
          <dl className="profile-context">
            {contextItems.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <div className="profile-grid">
        <section
          className="panel stack"
          aria-labelledby="profile-details-title"
        >
          <div className="between">
            <h2 id="profile-details-title" className="row">
              <UserRound aria-hidden />
              Personal details
            </h2>
          </div>
          <form
            className="stack"
            noValidate
            onSubmit={handleDetailsSubmit}
            onInput={(event) => {
              if (!(event.target instanceof HTMLInputElement)) return;
              const name = event.target.name;
              if (!detailErrors[name]) return;
              const next = { ...detailErrors };
              delete next[name];
              setDetailErrors(next);
            }}
          >
            <Input
              label="Full name"
              name="fullName"
              required
              placeholder="Your full name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              error={detailErrors.fullName}
            />
            <Input
              label="Email address"
              name="email"
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={detailErrors.email}
            />
            <Input
              label="Phone number"
              name="phone"
              type="tel"
              placeholder="+63 917 555 0100"
              hint="Use a sample number. This preview doesn’t send texts."
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              error={detailErrors.phone}
            />
            <div className="row profile-form-actions">
              <Button type="submit">
                <Save aria-hidden />
                Save changes
              </Button>
            </div>
          </form>
        </section>

        <section
          className="panel stack"
          aria-labelledby="profile-security-title"
        >
          <div className="between">
            <h2 id="profile-security-title" className="row">
              <KeyRound aria-hidden />
              Password & security
            </h2>
          </div>
          <form
            className="stack"
            noValidate
            autoComplete="off"
            onSubmit={handlePasswordSubmit}
            onInput={(event) => {
              if (!(event.target instanceof HTMLInputElement)) return;
              const name = event.target.name;
              setPasswordChecked(false);
              if (!passwordErrors[name] && name !== "newPassword") return;
              const next = { ...passwordErrors };
              delete next[name];
              if (name === "newPassword") delete next.confirmPassword;
              setPasswordErrors(next);
            }}
          >
            <PasswordField
              label="Current password"
              name="currentPassword"
              placeholder="Enter current password"
              value={currentPassword}
              onChange={setCurrentPassword}
              error={passwordErrors.currentPassword}
              visible={showCurrent}
              onToggle={() => setShowCurrent((prev) => !prev)}
            />
            <PasswordField
              label="New password"
              name="newPassword"
              placeholder="At least 8 characters"
              value={newPassword}
              onChange={setNewPassword}
              error={passwordErrors.newPassword}
              visible={showNew}
              onToggle={() => setShowNew((prev) => !prev)}
            />
            <PasswordField
              label="Confirm new password"
              name="confirmPassword"
              placeholder="Repeat new password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              error={passwordErrors.confirmPassword}
              visible={showConfirm}
              onToggle={() => setShowConfirm((prev) => !prev)}
            />
            {passwordChecked ? (
              <p className="profile-security-status" role="status">
                Password checks passed. Preview mode clears credentials and does
                not store passwords.
              </p>
            ) : (
              <small>
                Preview mode validates rules locally and never saves passwords
                in browser storage.
              </small>
            )}
            <div className="row profile-form-actions">
              <Button type="submit" variant="secondary">
                Update password
              </Button>
            </div>
          </form>
        </section>
      </div>

      <div className="profile-grid">
        <section
          className="panel stack"
          aria-labelledby="profile-preferences-title"
        >
          <h2 id="profile-preferences-title" className="row">
            <Bell aria-hidden />
            Notifications & display
          </h2>
          <div className="profile-switches">
            <Switch
              label="Booking confirmations"
              description="Show instant updates when appointments are booked or modified."
              checked={profile.preferences.bookingConfirmations}
              onChange={(checked) =>
                togglePreference("bookingConfirmations", checked)
              }
            />
            <Switch
              label="Queue turn reminders"
              description="Notify when your number or next customer moves close to serving."
              checked={profile.preferences.queueReminders}
              onChange={(checked) =>
                togglePreference("queueReminders", checked)
              }
            />
            {role !== "customer" && (
              <Switch
                label="Branch & staff alerts"
                description="Highlight staffing gaps and operating hour changes."
                checked={profile.preferences.branchAlerts}
                onChange={(checked) =>
                  togglePreference("branchAlerts", checked)
                }
              />
            )}
            <Switch
              label="Dark mode"
              description="Switch between the light and dark Pila color themes."
              checked={dark}
              onChange={() => toggleTheme()}
            />
          </div>
        </section>

        <section
          className="panel stack"
          aria-labelledby="profile-session-title"
        >
          <h2 id="profile-session-title" className="row">
            <LogOut aria-hidden />
            Account actions
          </h2>
          <p className="profile-muted">
            Sign out to switch between Customer, Staff, and Admin previews, or
            restore default profile details for this role.
          </p>
          <div className="row profile-actions-bar">
            <Button variant="secondary" onClick={() => setConfirmSignOut(true)}>
              <LogOut aria-hidden />
              Sign out
            </Button>
            {isModified && (
              <Button variant="ghost" onClick={() => setConfirmReset(true)}>
                <RotateCcw aria-hidden />
                Reset profile defaults
              </Button>
            )}
          </div>
          <small>
            Profile changes and notification preferences apply only in this
            browser until connected to the backend API.
          </small>
        </section>
      </div>

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out of Pila?"
        description="You will return to the sign-in page where you can choose another role preview."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        variant="primary"
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          location.assign("auth.html");
        }}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset profile details?"
        description="Restore the default sample name, contact details, and notification preferences for this role."
        confirmLabel="Reset profile"
        cancelLabel="Keep changes"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          if (resetProfile()) notify("Profile reset to defaults");
          else notify("Unable to reset browser storage", "error");
        }}
      />
    </div>
  );
}
