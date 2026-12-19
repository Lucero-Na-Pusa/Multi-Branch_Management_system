export function Summary({ counts }: { counts: Record<string, number> }) {
  return (
    <dl className="summary" aria-live="polite" aria-atomic="true">
      {Object.entries(counts).map(([label, count]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{count}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Pending({
  name,
  error,
  retry,
}: {
  name: string;
  error?: string;
  retry: () => void;
}) {
  return error ? (
    <div className="row">
      <span role="alert">Could not load {name}.</span>
      <button onClick={retry}>Retry {name}</button>
    </div>
  ) : (
    <p role="status">Loading {name}…</p>
  );
}
