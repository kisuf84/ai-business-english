export default function LoadingState({
  message = "Loading...",
  detail,
}: {
  message?: string;
  detail?: string;
}) {
  return (
    <div
      className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--glass)] p-6 backdrop-blur"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-[var(--ink)]">{message}</p>
      </div>
      {detail ? <p className="mt-3 text-sm text-[var(--ink-muted)]">{detail}</p> : null}
      <div className="mt-5 grid gap-3">
        <span className="h-3 w-2/3 rounded-full bg-[var(--glass-strong)]" />
        <span className="h-3 w-full rounded-full bg-[var(--glass)]" />
        <span className="h-3 w-4/5 rounded-full bg-[var(--glass)]" />
      </div>
    </div>
  );
}
