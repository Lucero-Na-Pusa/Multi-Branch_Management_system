import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Eye,
  EyeOff,
  Moon,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { Button, Input } from "../components";
import { RunningPili } from "../demo/PiliPose";
import mark from "../../../docs/identity-v2/pila.svg";
import "../styles/auth.css";

const accounts = [
  {
    role: "Customer",
    email: "customer@pila.example",
    icon: UserRound,
    href: "customer.html",
  },
  {
    role: "Staff",
    email: "staff@pila.example",
    icon: BriefcaseBusiness,
    href: "customer.html#staff",
  },
  {
    role: "Admin",
    email: "admin@pila.example",
    icon: ShieldCheck,
    href: "admin.html",
  },
] as const;
const samplePassword = "PilaDemo24";

type AuthProps = {
  register: boolean;
  live?: {
    submit: (path: string, body: unknown) => Promise<boolean>;
    busy: boolean;
    error: string;
    notice: string;
    switchMode: () => void;
  };
};
function AuthForm({ register, live }: AuthProps) {
  const [registered, setRegistered] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const title = registered
    ? "Registration preview"
    : register
      ? "Create account"
      : "Welcome back";
  useLayoutEffect(() => {
    document.title = (register || registered ? title : "Log in") + " · Pila";
    heading.current?.focus({ preventScroll: true });
  }, [title, register, registered]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const address = email.trim().toLowerCase();
    const account = !live && accounts.find((item) => item.email === address);
    const issues: Record<string, string> = {};
    if (register && !form.fullName.value.trim())
      issues.fullName = "Enter your name.";
    if (!address || !form.email.validity.valid)
      issues.email = "Enter a valid email address.";
    if (!password) issues.password = "Enter your password.";
    if (register) {
      if (account)
        issues.email = "This demo account already exists. Try logging in.";
      if (password && password.length < 8)
        issues.password = "Use at least 8 characters.";
      if (!form.confirmation.value || form.confirmation.value !== password)
        issues.confirmation = "Enter the same password again.";
    } else if (!live && !Object.keys(issues).length) {
      if (!account)
        issues.email =
          "Choose a demo account below to fill in the login details.";
      else if (password !== samplePassword)
        issues.password =
          "Select your demo account again to restore its password.";
    }
    setErrors(issues);
    const first = Object.keys(issues)[0];
    if (first) {
      const field = form.elements.namedItem(first);
      if (field instanceof HTMLInputElement) field.focus();
      return;
    }
    if (live) {
      if (!live.busy)
        void live.submit(register ? "/register" : "/login", {
          email: address,
          password,
          ...(register ? { name: form.fullName.value.trim() } : {}),
        });
      return;
    }
    setEmail("");
    setPassword("");
    setVisible(false);
    setConfirmVisible(false);
    if (register) setRegistered(true);
    else if (account && account.href) location.assign(account.href);
  }
  return (
    <div className="auth-panel">
      {registered && <BadgeCheck className="auth-check" aria-hidden />}
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {registered ? (
        <div className="stack">
          <p>
            Your details passed validation. This preview uses a sample customer
            and saves no account details.
          </p>
          <a className="btn primary" href="customer.html">
            Open customer preview <ArrowRight aria-hidden />
          </a>
          <Button
            variant="secondary"
            onClick={() => {
              setRegistered(false);
              if (register) location.hash = "login";
            }}
          >
            Back to login
          </Button>
        </div>
      ) : (
        <>
          <p>
            {register ? "Already have an account?" : "New to Pila?"}{" "}
            <a
              onClick={
                live
                  ? (e) => {
                      e.preventDefault();
                      live.switchMode();
                    }
                  : undefined
              }
              href={register ? "#login" : "#register"}
            >
              {register ? "Log in" : "Create an account"}
            </a>
          </p>
          <form
            noValidate
            autoComplete={live ? "on" : "off"}
            onSubmit={submit}
            onInput={(event) => {
              if (!(event.target instanceof HTMLInputElement)) return;
              const name = event.target.name;
              const next = { ...errors };
              delete next[name];
              if (name === "password") delete next.confirmation;
              setErrors(next);
            }}
          >
            {register && (
              <Input
                label="Full name"
                name="fullName"
                placeholder="Alex Reyes"
                required
                error={errors.fullName}
              />
            )}
            <Input
              label="Email address"
              name="email"
              type="email"
              placeholder="you@example.com"
              autoCapitalize="none"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />
            <Input
              label="Password"
              name="password"
              type={visible ? "text" : "password"}
              placeholder={
                register ? "At least 8 characters" : "Enter your password"
              }
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              autoComplete={
                live && !register ? "current-password" : "new-password"
              }
              endControl={
                <Button
                  variant="ghost"
                  onClick={() => setVisible(!visible)}
                  aria-label={visible ? "Hide password" : "Show password"}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </Button>
              }
            />
            {register && (
              <Input
                label="Confirm password"
                name="confirmation"
                required
                type={confirmVisible ? "text" : "password"}
                placeholder="Repeat your password"
                autoComplete="new-password"
                error={errors.confirmation}
                endControl={
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmVisible(!confirmVisible)}
                    aria-label={
                      confirmVisible
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                  >
                    {confirmVisible ? <EyeOff /> : <Eye />}
                  </Button>
                }
              />
            )}
            {live?.notice && <p role="status">{live.notice}</p>}
            {live?.error && <p role="alert">{live.error}</p>}
            <Button disabled={live?.busy} type="submit">
              {register ? "Create account" : live ? "Sign in" : "Log in"}{" "}
              <ArrowRight aria-hidden />
            </Button>
          </form>
          {live && !register && (
            <a className="auth-note" href="/app?forgot">
              Forgot password?
            </a>
          )}
          {!live && !register && (
            <div
              className="auth-demos"
              role="group"
              aria-labelledby="demo-heading"
            >
              <span id="demo-heading">Try a demo account</span>
              {accounts.map(({ role, icon: Icon, email: address }) => (
                <Button
                  key={role}
                  variant="secondary"
                  aria-pressed={
                    email === address && password === samplePassword
                  }
                  onClick={() => {
                    setEmail(address);
                    setPassword(samplePassword);
                    setErrors({});
                    setVisible(false);
                  }}
                >
                  <Icon aria-hidden />
                  {role}
                </Button>
              ))}
            </div>
          )}
          {live ? (
            <a className="auth-note" href="/directory">
              Browse branches
            </a>
          ) : (
            <small className="auth-note">
              Preview only. Use sample details and a made-up password.
            </small>
          )}
        </>
      )}
    </div>
  );
}

export function AuthPreview({
  dark,
  toggleTheme,
  register,
  live,
}: AuthProps & {
  dark: boolean;
  toggleTheme: () => void;
}) {
  return (
    <main className="auth-shell">
      <div className="auth-poster">
        <div className="brand">
          <img src={mark + "#reverse"} alt="" />
          Pila
        </div>
        <p>
          Book a time.
          <br />
          Know your <em>turn.</em>
        </p>
        <div className="auth-art">
          <RunningPili />
        </div>
        <div className="auth-stub" aria-hidden="true">
          <span>A–024</span>
          <i />
        </div>
      </div>
      <div className="auth-content">
        <Button
          className="auth-theme"
          variant="secondary"
          aria-label={"Switch to " + (dark ? "light" : "dark") + " mode"}
          onClick={toggleTheme}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
        <AuthForm
          live={live}
          key={register ? "register" : "login"}
          register={register}
        />
      </div>
    </main>
  );
}
