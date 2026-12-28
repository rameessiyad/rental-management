"use client";

import type { Dashboard } from "@rental/shared";
import { SectionCard } from "@/components/common/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Months = NonNullable<Dashboard["orders"]>["months"];

const label = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

export function RentalsChart({ months, error }: { months?: Months; error: string | null }) {
  const max = Math.max(1, ...(months ?? []).map((month) => month.count));

  return (
    <SectionCard
      title="Rental orders by month"
      description="Orders whose rental period falls in each month"
    >
      {error ? (
        <p className="text-muted-foreground text-sm">{error}</p>
      ) : !months ? (
        <Skeleton className="h-44" />
      ) : (
        <ul className="flex h-44 items-stretch gap-3">
          {months.map((month, index) => (
            <li key={month.month} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="text-xs font-bold tabular-nums">{month.count}</span>
              <span
                aria-hidden
                className="border-chart-grid flex w-full flex-1 items-end justify-center border-b"
              >
                <span
                  className={cn(
                    "w-full max-w-10 rounded-t-sm",
                    index === months.length - 1 ? "bg-signal" : "bg-chart-mark",
                  )}
                  style={{ height: `${(month.count / max) * 100}%` }}
                />
              </span>
              <span className="text-muted-foreground truncate text-xs">{label(month.month)}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
