import { SectionCard } from "@/components/common/section-card";

interface Category {
  name: string;
  rented: number;
  total: number;
}

export function CategoryUtilization({ categories }: { categories: Category[] }) {
  return (
    <SectionCard title="Fleet on rent" description="Share of each category currently out">
      <ul className="space-y-4">
        {categories.map(({ name, rented, total }) => {
          const percent = Math.round((rented / total) * 100);
          return (
            <li key={name}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium">{name}</span>
                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                  {rented} of {total} · <span className="text-foreground">{percent}%</span>
                </span>
              </div>
              <div
                role="meter"
                aria-label={`${name} on rent`}
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="bg-primary-soft h-2 overflow-hidden rounded-full"
              >
                <div className="bg-chart-1 h-full rounded-full" style={{ width: `${percent}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
