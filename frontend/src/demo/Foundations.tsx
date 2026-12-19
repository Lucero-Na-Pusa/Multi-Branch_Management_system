import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  Clock3,
  Copy,
  Eye,
  House,
  MapPin,
  Monitor,
  Palette,
  Ruler,
  RotateCcw,
  Search,
  Shapes,
  TicketCheck,
  Type,
  Users,
} from "lucide-react";
import { Button, Modal, StatusBadge } from "../components/ui";
import places from "../../../docs/identity-v2/places.svg";
import { PiliPose, RunningPili } from "./PiliPose";

type Swatch = { name: string; token: string; ink?: boolean };
const colors: Swatch[] = [
  { name: "Plum", token: "plum-900" },
  { name: "Volt lime", token: "lime-500", ink: true },
  { name: "Lavender", token: "lavender-500", ink: true },
  { name: "Mist", token: "lavender-50", ink: true },
  { name: "Dark olive", token: "olive-900" },
];
const scale = [
  ["display", "Your turn.", "Display", "44"],
  ["title", "My appointments", "Title", "24"],
  ["heading", "Select a branch", "Heading", "18"],
  ["body", "Choose a date and time.", "Body", "16"],
  ["caption", "Updated just now", "Caption", "13"],
];
const icons = {
  House,
  Search,
  Building2,
  MapPin,
  CalendarDays,
  Clock3,
  TicketCheck,
  Users,
  Bell,
  Check,
};
export function Panel({
  icon,
  title,
  action,
  children,
  className = "",
}: {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel stack " + className}>
      <div className="between">
        <h2 className="row">
          {icon}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Foundations({ notify }: { notify: (message: string) => void }) {
  const [palette, setPalette] = useState(false);
  const [manual, setManual] = useState("");
  const [copied, setCopied] = useState("");
  function swatch({ token, name, ink }: Swatch) {
    const hex = getComputedStyle(document.documentElement)
      .getPropertyValue("--" + token)
      .trim()
      .toUpperCase();
    return (
      <button
        type="button"
        key={token}
        className="swatch"
        aria-label={"Copy " + name + " " + hex}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(hex);
            setCopied(hex);
            setManual("");
            if (!palette) notify("Copied " + hex);
          } catch {
            setCopied("");
            setManual(hex);
          }
        }}
      >
        <span
          style={{
            background: hex,
            color: ink ? "var(--olive-900)" : "var(--white)",
          }}
        >
          {copied === hex ? <Check /> : <Copy />}
        </span>
        <strong>{name}</strong>
        <small>{hex}</small>
      </button>
    );
  }
  const fallback = manual && (
    <p role="status">
      Select and copy <code>{manual}</code>
    </p>
  );
  return (
    <div className="foundation">
      <section className="hero">
        <div className="intro">
          <h1>
            Design system <sup>V2</sup>
          </h1>
          <p>Book a time. Know your turn.</p>
          <a className="btn accent" href="#components">
            Explore components <ArrowRight />
          </a>
        </div>
        <svg
          aria-hidden="true"
          className="route-art"
          viewBox="0 0 1160 300"
          preserveAspectRatio="none"
        >
          <path
            d="M380 330C560 300 630 151 685 93S812 23 785 127 851 315 980 186 1108 33 1200 18"
            fill="none"
            stroke="currentColor"
            strokeDasharray="5 7"
          />
          <circle cx="615" cy="180" r="6" />
          <circle cx="615" cy="180" r="12" fill="none" stroke="currentColor" />
        </svg>
        <RunningPili alt="Pili, Pila’s queue ticket mascot, waving and carrying a clock" />
      </section>
      <div className="two-col">
        <Panel
          icon={<Palette />}
          title="Color palette"
          action={
            <Button
              variant="ghost"
              onClick={() => {
                setPalette(true);
                setManual("");
                setCopied("");
              }}
            >
              View scales <ArrowUpRight />
            </Button>
          }
        >
          <div className="swatches">{colors.map(swatch)}</div>
          {!palette && fallback}
          <div className="status-sample stack">
            <h3>Booking status</h3>
            <div className="row">
              <StatusBadge status="Booked" />
              <StatusBadge status="Done" />
              <StatusBadge status="Cancelled" />
            </div>
          </div>
        </Panel>
        <Panel icon={<Type />} title="Typography" className="typography">
          <div className="type-samples">
            {scale.map(([style, copy, label, size]) => (
              <div className="between" key={style}>
                <span className={"sample-" + style}>{copy}</span>
                <small>
                  {label} · {size}
                </small>
              </div>
            ))}
          </div>
          <div className="between type-note">
            <small>Unbounded</small>
            <small>DM Sans</small>
          </div>
        </Panel>
        <Panel icon={<Shapes />} title="Pictograms">
          <img
            src={places}
            className="places"
            alt="Calendar, storefront and map pin"
          />
        </Panel>
        <MascotPanel />
        <Panel icon={<Ruler />} title="Spacing & radius">
          <div className="measures">
            {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((i) => (
              <small key={i}>
                <i style={{ height: "var(--space-" + i + ")" }} />
                {i * 4}
              </small>
            ))}
          </div>
          <div className="radii">
            {["small", "control", "panel", "ticket"].map((size, i) => (
              <span
                key={size}
                style={{ borderRadius: "var(--radius-" + size + ")" }}
              >
                {[8, 12, 18, 24][i]} px
              </span>
            ))}
          </div>
        </Panel>
        <Panel icon={<Monitor />} title="Layout & icons">
          <div className="layout-spec">
            {[
              ["Mobile", "Below 640"],
              ["Tablet", "640 – 1023"],
              ["Desktop", "1024 and up"],
            ].map(([device, range]) => (
              <div key={device}>
                <strong>{device}</strong>
                <small>{range} px</small>
              </div>
            ))}
          </div>
          <div className="icon-row" aria-label="Lucide icons">
            {Object.entries(icons).map(([name, Icon]) => (
              <Icon key={name} />
            ))}
          </div>
        </Panel>
      </div>
      <Modal
        title="Color scales"
        open={palette}
        onClose={() => {
          setPalette(false);
          setManual("");
          setCopied("");
        }}
      >
        <p>Choose a shade to copy its hex value.</p>
        {["plum", "lime", "lavender", "olive"].map((t) => (
          <div key={t} className="scale-group">
            <h3>{t}</h3>
            <div className="swatches">
              {[50, 200, 500, 700, 900].map((n) =>
                swatch({
                  name: String(n),
                  token: t + "-" + n,
                  ink: n < 500 || (n === 500 && t !== "plum"),
                }),
              )}
            </div>
          </div>
        ))}
        <div aria-live="polite">
          {fallback || (copied ? "Copied " + copied : "")}
        </div>
      </Modal>
    </div>
  );
}

function MascotPanel() {
  const [play, setPlay] = useState(0);
  const poses = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPlay((value) => value + 1);
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(poses.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <Panel
      icon={<Eye />}
      title="Meet Pili"
      action={
        <Button
          className="replay-pili"
          variant="ghost"
          onClick={() => setPlay((value) => value + 1)}
        >
          <RotateCcw /> Replay
        </Button>
      }
    >
      <div className={play ? "poses playing" : "poses"} ref={poses}>
        <figure key={"run" + play}>
          <RunningPili />
          <figcaption>On the way</figcaption>
        </figure>
        <figure key={"wait" + play}>
          <PiliPose pose="waiting" />
          <figcaption>Waiting</figcaption>
        </figure>
        <figure key={"done" + play}>
          <PiliPose pose="done" />
          <figcaption>All done</figcaption>
        </figure>
      </div>
    </Panel>
  );
}
