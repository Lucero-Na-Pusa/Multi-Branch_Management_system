import { useEffect, useRef, useState, type FormEvent } from "react";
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
import { organizations } from "../demo/fixtures";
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
  { role: "Admin", email: "admin@pila.example", icon: ShieldCheck, href: null },
] as const;
const samplePassword = "PilaDemo24";
type Result = "registered" | "admin";

function AuthForm({ register }: { register: boolean }) {
  const [result, setResult] = useState<Result>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const title =
    result === "admin"
      ? "Admin preview"
      : result === "registered"
        ? "Registration preview"
        : register
          ? "Create account"
          : "Welcome back";
  useEffect(() => {
    document.title = (register || result ? title : "Log in") + " · Pila";
    heading.current?.focus({ preventScroll: true });
  }, [title, register, result]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const address = email.trim().toLowerCase();
    const account = accounts.find((item) => item.email === address);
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
    } else if (!Object.keys(issues).length) {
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
    setEmail("");
    setPassword("");
    setVisible(false);
    if (register) setResult("registered");
    else if (account?.href) location.assign(account.href);
    else if (account?.role === "Admin") setResult("admin");
  }
  return (
    <div className="auth-panel">
      {result && <BadgeCheck className="auth-check" aria-hidden />}
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {result ? (
        <div className="stack">
          {result === "registered" ? (
            <>
              <p>
                Your details passed validation. This preview uses a sample
                customer and saves no account details.
              </p>
              <a className="btn primary" href="customer.html">
                Open customer preview <ArrowRight aria-hidden />
              </a>
            </>
          ) : (
            <>
              <p>
                Signed in as a demo admin. These sample organizations are
                read-only.
              </p>
              <ul className="auth-organizations">
                {organizations.map((org) => (
                  <li key={org.id} className="between">
                    <strong>{org.name}</strong>
                    <small>
                      {org.branches.length}{" "}
                      {org.branches.length === 1 ? "branch" : "branches"}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              setResult(undefined);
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
            <a href={register ? "#login" : "#register"}>
              {register ? "Log in" : "Create an account"}
            </a>
          </p>
          <form
            noValidate
            autoComplete="off"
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
              autoComplete="new-password"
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
                type="password"
                placeholder="Repeat your password"
                autoComplete="new-password"
                error={errors.confirmation}
              />
            )}
            <Button type="submit">
              {register ? "Create account" : "Log in"}{" "}
              <ArrowRight aria-hidden />
            </Button>
          </form>
          {!register && (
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
          <small className="auth-note">
            Preview only. Use sample details and a made-up password.
          </small>
        </>
      )}
    </div>
  );
}

export function AuthPreview({
  dark,
  toggleTheme,
  register,
}: {
  dark: boolean;
  toggleTheme: () => void;
  register: boolean;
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
        <AuthForm key={register ? "register" : "login"} register={register} />
      </div>
    </main>
  );
}
