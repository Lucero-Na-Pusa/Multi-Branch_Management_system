import { type Action } from "./liveApi";
import { Pending } from "./liveSummary";
export type Notice = {
  id: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
};
export function Inbox({
  items,
  error,
  retry,
  act,
}: {
  items?: Notice[];
  error?: string;
  retry: () => void;
  act: Action;
}) {
  if (!items)
    return <Pending name="notifications" error={error} retry={retry} />;
  const unread = items.filter((n) => !n.readAt).map((n) => n.id);
  return (
    <section className="panel stack">
      <div className="between">
        <h2>Recent notifications</h2>
        {!!unread.length && (
          <button
            className="quiet"
            onClick={() => act("/notices/read", { ids: unread })}
          >
            Mark all as read
          </button>
        )}
      </div>
      {!items.length && (
        <p>No notifications yet. Choose what to receive in Account.</p>
      )}
      {items.map((n) => (
        <article
          className={"stack notice-item" + (n.readAt ? " read" : "")}
          key={n.id}
        >
          <div className="between">
            <h3>{n.title}</h3>
            {!n.readAt && <strong>Unread</strong>}
          </div>
          <p>{n.message}</p>
          <small>
            {new Date(n.createdAt).toLocaleString("en-PH", {
              timeZone: "Asia/Manila",
              dateStyle: "medium",
              timeStyle: "short",
            })}{" "}
            Manila
          </small>
        </article>
      ))}
    </section>
  );
}
export type Rules = {
  id: string;
  name: string;
  closedDates: string[];
  cancelMinutes: number;
  graceMinutes: number;
};
export function Operations({
  branch: b,
  path,
  act,
}: {
  branch: Rules;
  path: string;
  act: Action;
}) {
  const save = (body: object) => act(path, { ...body, branchId: b.id });
  return (
    <>
      <form
        className="stack org-action"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void save({
            kind: "deadlines",
            cancelMinutes: Number(form.get("cancel")),
            graceMinutes: Number(form.get("grace")),
          });
        }}
      >
        <h3>Appointment deadlines</h3>
        <p>
          Changes apply to existing bookings. Check-in closes by midnight in
          Manila.
        </p>
        <div className="row">
          <label>
            Cancel before start (minutes)
            <input
              type="number"
              min={0}
              max={10080}
              required
              name="cancel"
              defaultValue={b.cancelMinutes}
            />
          </label>
          <label>
            Check-in grace (minutes)
            <input
              type="number"
              required
              name="grace"
              min={0}
              max={1440}
              defaultValue={b.graceMinutes}
            />
          </label>
          <button>Save deadlines</button>
        </div>
      </form>
      <div className="stack org-action">
        <h3>Holidays and closures</h3>
        <p>
          Close a day to new appointments. Resolve any active bookings first.
        </p>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            void save({
              kind: "closure",
              date: new FormData(e.currentTarget).get("date"),
              closed: true,
            });
          }}
        >
          <label>
            Closed date · Manila
            <input
              name="date"
              required
              type="date"
              min={new Date(Date.now() + 28800000).toISOString().slice(0, 10)}
            />
          </label>
          <button>Close date</button>
        </form>
        {b.closedDates.map((date) => (
          <div key={date} className="between">
            <time dateTime={date}>{date}</time>
            <button
              className="quiet"
              onClick={() => save({ kind: "closure", date, closed: false })}
            >
              Reopen {date}
            </button>
          </div>
        ))}
      </div>
      <form
        className="stack org-action"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            confirm(
              "Notify subscribers with confirmed visits at " + b.name + "?",
            )
          )
            void save({
              kind: "announcement",
              message: new FormData(e.currentTarget).get("message"),
            });
        }}
      >
        <h3>Branch announcement</h3>
        <p>
          Sent to customers with confirmed visits here who enabled branch
          alerts.
        </p>
        <label>
          Message
          <textarea required maxLength={500} name="message" rows={3} />
        </label>
        <div>
          <button>Send announcement</button>
        </div>
      </form>
    </>
  );
}
