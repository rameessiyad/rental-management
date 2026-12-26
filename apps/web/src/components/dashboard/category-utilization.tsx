import { SectionCard } from "@/components/common/section-card";
import { cn } from "@/lib/utils";

interface Category {
  name: string;
  rented: number;
  total: number;
}

const BLOCKS = 20;

export function CategoryUtilization({ categories }: { categories: Category[] }) {
  return (
    <SectionCard title="Fleet on rent" description="Share of each category currently out">
      <ul className="divide-y">
        {categories.map(({ name, rented, total }) => {
          const percent = Math.round((rented / total) * 100);
          const filled = Math.round((rented / total) * BLOCKS);
          return (
            <li key={name} className="py-3.5 first:pt-0 last:pb-0">
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{name}</p>
                  <p className="text-muted-foreground text-xs tabular-nums">
                    {rented} of {total}
                  </p>
                </div>
                <p className="type-figure text-2xl">{percent}%</p>
              </div>
              {/* A gauge of 5% blocks; the exact value is in the text above. */}
              <div
                role="meter"
                aria-label={`${name} on rent`}
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-2 flex gap-[3px]"
              >
                {Array.from({ length: BLOCKS }, (_, index) => (
                  <span
                    key={index}
                    className={cn(
                      "h-2.5 flex-1",
                      index < filled ? "bg-fleet-rented" : "bg-secondary",
                    )}
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
