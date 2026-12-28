import type { ReactNode } from "react";

/** Read-only label and value pairs. */
export function DetailList({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="type-overline text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-sm font-semibold break-words">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
