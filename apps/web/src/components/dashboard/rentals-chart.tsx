"use client";

import type { DocumentPage } from "@rental/shared";
import { SectionCard } from "@/components/common/section-card";
import { Skeleton } from "@/components/ui/skeleton";
import { toDateInput } from "@/lib/bookings";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

/** The first and last day of the month `back` months before this one. */
function monthRange(back: number) {
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const last = new Date(now.getFullYear(), now.getMonth() - back + 1, 0);
  return {
    label: new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit" }).format(first),
    query: `from=${toDateInput(first)}&to=${toDateInput(last)}&pageSize=1`,
  };
}

/** Only the total of the list is needed, so one record is asked for. */
function useMonth(back: number) {
  const { label, query } = monthRange(back);
  const { data, error } = useApi<DocumentPage>(`/rental-orders?${query}`);
  return { label, value: data?.total, error };
}

export function RentalsChart() {
  // A fixed number of calls, as hooks require.
  const months = [useMonth(5), useMonth(4), useMonth(3), useMonth(2), useMonth(1), useMonth(0)];
  const failure = months.find((month) => month.error)?.error;
  const loading = months.some((month) => month.value === undefined);
  const max = Math.max(1, ...months.map((month) => month.value ?? 0));

  return (
    <SectionCard
      title="Rental orders by month"
      description="Orders whose rental period falls in each month"
    >
      {failure ? (
        <p className="text-muted-foreground text-sm">{failure}</p>
      ) : loading ? (
        <Skeleton className="h-44" />
      ) : (
        <ul className="flex h-44 items-stretch gap-3">
          {months.map((month, index) => (
            <li key={month.label} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span className="text-xs font-bold tabular-nums">{month.value}</span>
              <span
                aria-hidden
                className="border-chart-grid flex w-full flex-1 items-end justify-center border-b"
              >
                <span
                  className={cn(
                    "w-full max-w-10 rounded-t-sm",
                    index === months.length - 1 ? "bg-signal" : "bg-chart-mark",
                  )}
                  style={{ height: `${((month.value ?? 0) / max) * 100}%` }}
                />
              </span>
              <span className="text-muted-foreground truncate text-xs">{month.label}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
