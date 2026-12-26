import { ArrowDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { fleet as fleetData, pendingReturns } from "@/lib/sample-data/dashboard";
import { cn } from "@/lib/utils";

// Maintenance is striped as well as coloured, so the three parts never rely on hue.
const segmentStyles = {
  rented: "bg-fleet-rented",
  available: "bg-fleet-available",
  idle: "stripes text-fleet-idle",
};

interface FleetOverviewProps {
  fleet: typeof fleetData;
  returns: typeof pendingReturns;
}

export function FleetOverview({ fleet, returns }: FleetOverviewProps) {
  return (
    <section aria-label="Fleet status" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="panel p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="type-overline text-muted-foreground">Total Equipment</p>
            <p className="type-figure type-display mt-2">{fleet.total.toLocaleString("en-US")}</p>
          </div>
          <p className="text-muted-foreground text-sm">
            <span className="text-foreground font-bold">+{fleet.addedThisMonth}</span> added this
            month
          </p>
        </div>

        <div aria-hidden className="mt-6 flex h-9 gap-0.5">
          {fleet.segments.map((segment) => (
            <span
              key={segment.key}
              className={cn("rounded-sm", segmentStyles[segment.key])}
              style={{ flexGrow: segment.value }}
            />
          ))}
        </div>

        <dl className="mt-5 grid gap-5 sm:grid-cols-3">
          {fleet.segments.map((segment) => (
            <div key={segment.key} className="border-l pl-4">
              <dt className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden className={cn("size-3 rounded-sm", segmentStyles[segment.key])} />
                {segment.label}
              </dt>
              <dd>
                <span className="type-figure mt-2 block text-3xl">{segment.value}</span>
                <span className="text-muted-foreground mt-1 block text-xs">{segment.note}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="bg-signal text-signal-foreground flex flex-col overflow-hidden rounded-xl [--ring:var(--signal-foreground)]">
        <div aria-hidden className="stripes h-3" />
        <div className="flex flex-1 flex-col justify-between gap-6 p-5 sm:p-7">
          <p className="type-overline">Pending Returns</p>
          <div>
            <p className="type-figure text-8xl">{returns.total}</p>
            <p className="mt-2 text-sm font-semibold">{returns.overdue} past due date</p>
          </div>
          <Button
            asChild
            variant="link"
            className="text-signal-foreground h-auto justify-start p-0 hover:decoration-current"
          >
            <a href="#returns">
              View return schedule
              <ArrowDownRight />
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}
