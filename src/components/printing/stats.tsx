/** A few measurements in a tinted box. */
export function Stats({
  items,
}: {
  items: { label: string; value: string; detail?: string; bad?: boolean }[];
}) {
  return (
    <dl className="grid gap-3 rounded-2xl bg-accent-soft p-4 min-[460px]:grid-cols-2">
      {items.map(({ label, value, detail, bad }) => (
        <div key={label}>
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd
            className={`text-xl font-semibold tracking-tight tabular-nums ${bad ? "text-destructive" : ""}`}
          >
            {value}
          </dd>
          {detail ? <dd className="text-xs text-muted-foreground">{detail}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
