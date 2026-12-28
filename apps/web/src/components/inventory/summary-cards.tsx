import type { ReactNode } from "react";

export function SummaryCards({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
      {items.map(([label, value]) => (
        <div key={label} className="panel p-4">
          <dt className="type-overline text-muted-foreground">{label}</dt>
          <dd className="type-figure mt-2 text-2xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
