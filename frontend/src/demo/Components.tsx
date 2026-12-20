import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Building2,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  MousePointer2,
  FileText,
  Inbox,
  ListOrdered,
  MessageSquare,
  Plus,
  RectangleEllipsis,
  Table2,
  Ticket,
  Trash2,
} from "lucide-react";
import {
  Button,
  DatePicker,
  EmptyState,
  Input,
  Modal,
  Pagination,
  SearchBar,
  Select,
  Skeleton,
  StatusBadge,
} from "../components/ui";
import {
  BookingCard,
  BranchCard,
  QueueTable,
  TimeSlotPicker,
  type Organization,
  type QueueEntry,
} from "../components/booking";
import { Panel } from "./Foundations";
import { OrganizationGrid } from "./Dashboard";
import { exampleBooking, organizations, queue, slots } from "./fixtures";
import { PiliPose } from "./PiliPose";

export const groups = [
  { label: "Buttons & feedback", href: "#components", icon: <MousePointer2 /> },
  { label: "Forms & pickers", href: "#forms", icon: <RectangleEllipsis /> },
  { label: "Booking cards", href: "#bookings", icon: <Ticket /> },
  { label: "Tables & lists", href: "#tables", icon: <Table2 /> },
];
type Notify = (message: string) => void;

function Actions({ notify }: { notify: Notify }) {
  const [dialog, setDialog] = useState<"booking" | "cancel" | null>(null);
  const [pending, setPending] = useState(false);
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function save() {
    setPending(true);
    timer.current = window.setTimeout(() => {
      setPending(false);
      notify("Sample saved");
    }, 1200);
  }
  return (
    <>
      <Panel title="Buttons" icon={<MousePointer2 />}>
        <div className="row">
          <Button onClick={() => setDialog("booking")}>
            <Plus />
            New booking
          </Button>
          <Button variant="accent" onClick={() => notify("Time selected")}>
            Select time
          </Button>
          <Button variant="secondary" onClick={() => setDialog("booking")}>
            Details
          </Button>
          <Button variant="ghost" onClick={() => notify("Draft cleared")}>
            Clear
          </Button>
          <Button variant="danger" onClick={() => setDialog("cancel")}>
            <Trash2 />
            Cancel booking
          </Button>
        </div>
        <div className="row">
          <Button pending={pending} onClick={save}>
            Save changes
          </Button>
          <Button disabled>Unavailable</Button>
          <small>Try saving to preview the loading state.</small>
        </div>
      </Panel>
      <Panel title="Statuses" icon={<Check />}>
        <div className="row">
          <StatusBadge status="Booked" />
          <StatusBadge status="Done" />
          <StatusBadge status="Cancelled" />
        </div>
      </Panel>
      <Panel title="Dialog & toast" icon={<MessageSquare />}>
        <div className="row">
          <Button onClick={() => setDialog("booking")}>Open dialog</Button>
          <Button
            variant="secondary"
            onClick={() => notify("Your booking was updated")}
          >
            <Bell />
            Show toast
          </Button>
        </div>
      </Panel>
      <Modal
        open={!!dialog}
        title={dialog === "cancel" ? "Cancel this booking?" : "Booking preview"}
        onClose={() => setDialog(null)}
      >
        <div className="detail-art">
          <PiliPose pose={dialog === "cancel" ? "waiting" : "done"} />
        </div>
        <h3>
          {exampleBooking.organization} · {exampleBooking.branch}
        </h3>
        <p>
          {exampleBooking.date} · {exampleBooking.time}
        </p>
        <small>This example does not change any bookings.</small>
        <div className="row">
          <Button variant="secondary" onClick={() => setDialog(null)}>
            Go back
          </Button>
          <Button
            variant={dialog === "cancel" ? "danger" : "primary"}
            onClick={() => {
              setDialog(null);
              notify(
                dialog === "cancel"
                  ? "Sample cancellation confirmed"
                  : "Sample booking confirmed",
              );
            }}
          >
            Confirm
          </Button>
        </div>
      </Modal>
    </>
  );
}

function Forms({ notify }: { notify: Notify }) {
  const [name, setName] = useState("");
  const [reference, setReference] = useState("A-02");
  const [touched, setTouched] = useState(false);
  const [branch, setBranch] = useState("");
  const [date, setDate] = useState("2026-12-21");
  const [time, setTime] = useState("");
  return (
    <>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (!name.trim()) {
            e.currentTarget.querySelector("input")?.focus();
            return;
          }
          notify("Sample form submitted");
        }}
      >
        <Panel title="Fields" icon={<FileText />}>
          <div className="two-col">
            <Input
              label="Customer name"
              required
              placeholder="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouched(true)}
              error={touched && !name.trim() ? "Enter your name." : undefined}
            />
            <Select
              label="Branch"
              required
              value={branch}
              onChange={(e) => {
                setBranch(e.target.value);
                setTime("");
              }}
            >
              <option value="">Choose a branch</option>
              {organizations[0].branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <DatePicker
              label="Appointment date"
              value={date}
              required
              min="2026-12-21"
              onChange={(e) => {
                setDate(e.target.value);
                setTime("");
              }}
            />
            <Input
              label="Queue number"
              disabled
              placeholder="Assigned after booking"
            />
          </div>
        </Panel>
        <Panel title="Time slots" icon={<Clock3 />}>
          <TimeSlotPicker value={time} slots={slots} onChange={setTime} />
          <div className="row">
            <Button type="submit" disabled={!time}>
              Test form
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setTouched(false);
                setName("");
                setBranch("");
                setDate("2026-12-21");
                setTime("");
              }}
            >
              Reset
            </Button>
          </div>
        </Panel>
      </form>
      <Panel title="Validation" icon={<CircleAlert />}>
        <Input
          label="Booking reference"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          hint="Reference format accepted."
          error={
            /^[a-z]-[0-9]{3}$/i.test(reference)
              ? undefined
              : "Enter a letter, a dash and three digits, such as A-024."
          }
        />
      </Panel>
    </>
  );
}

function Cards() {
  const [org, setOrg] = useState<Organization>(organizations[0]);
  const [branch, setBranch] = useState(org.branches[0]);
  return (
    <>
      <Panel title="Organizations" icon={<Building2 />}>
        <OrganizationGrid
          items={organizations.slice(0, 3)}
          onSelect={(item) => {
            setOrg(item);
            setBranch(item.branches[0]);
          }}
        />
      </Panel>
      <Panel title={org.name + " branches"} icon={<CalendarDays />}>
        <div className="two-col">
          {org.branches.map((b) => (
            <BranchCard
              key={b.id}
              branch={b}
              selected={branch === b}
              onSelect={setBranch}
            />
          ))}
        </div>
      </Panel>
      <BookingCard
        booking={{
          ...exampleBooking,
          branch: branch.name,
          organization: org.name,
        }}
      />
    </>
  );
}
function Tables() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [item, setItem] = useState<QueueEntry>();
  const filtered = queue.filter((r) =>
    [r.id, r.customer, r.status].some((s) =>
      s.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <>
      <Panel icon={<ListOrdered />} title="Queue table">
        <SearchBar
          label="Search queue"
          placeholder="Name, ticket or status"
          value={query}
          onChange={(q) => {
            setQuery(q);
            setPage(1);
          }}
        />
        <QueueTable
          items={filtered.slice((page - 1) * 3, page * 3)}
          onView={setItem}
        />
        <Pagination
          page={page}
          pages={Math.ceil(filtered.length / 3)}
          onChange={setPage}
        />
      </Panel>
      <div className="two-col">
        <Panel title="Empty state" icon={<Inbox />}>
          <EmptyState
            title="No bookings yet"
            description="Your next appointment will appear here."
            action={
              <a className="btn secondary" href="#dashboard">
                Browse organizations
              </a>
            }
          />
        </Panel>
        <Panel title="Loading state" icon={<Clock3 />}>
          <Skeleton rows={4} />
        </Panel>
      </div>
      <Modal
        open={!!item}
        onClose={() => setItem(undefined)}
        title={"Ticket " + (item?.id ?? "")}
      >
        {item && (
          <>
            <div className="between">
              <h3>{item.customer}</h3>
              <StatusBadge status={item.status} />
            </div>
            <p>
              {exampleBooking.branch} · {item.time}
            </p>
          </>
        )}
      </Modal>
    </>
  );
}
export function Components({
  group,
  notify,
}: {
  group: (typeof groups)[number];
  notify: Notify;
}) {
  return (
    <div className="stack components">
      <h1>{group.label}</h1>
      {group.href === "#components" ? (
        <Actions notify={notify} />
      ) : group.href === "#forms" ? (
        <Forms notify={notify} />
      ) : group.href === "#bookings" ? (
        <Cards />
      ) : (
        <Tables />
      )}
    </div>
  );
}
