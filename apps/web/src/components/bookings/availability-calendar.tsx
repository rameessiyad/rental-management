"use client";

import type { BranchDetail, CalendarData, EquipmentSummary } from "@rental/shared";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { BookingStatusBadge } from "@/components/bookings/booking-status";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { SectionCard } from "@/components/common/section-card";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime, formatPeriod, toDateInput } from "@/lib/bookings";
import { formatDate } from "@/lib/intl";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

type View = "month" | "week" | "day";

/** [from, to) in the browser's time zone. Weeks start on Monday. */
function rangeOf(view: View, anchor: string) {
  const from = new Date(`${anchor}T00:00`);
  if (view === "month") from.setDate(1);
  if (view === "week") from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
  const to = new Date(from);
  if (view === "month") to.setMonth(to.getMonth() + 1);
  else to.setDate(to.getDate() + (view === "week" ? 7 : 1));
  return { from, to };
}

function move(view: View, anchor: string, by: number) {
  const date = new Date(`${anchor}T00:00`);
  if (view === "month") date.setMonth(date.getMonth() + by, 1);
  else date.setDate(date.getDate() + by * (view === "week" ? 7 : 1));
  return toDateInput(date);
}

const states = {
  available: ["Available", "bg-success-soft text-success-soft-foreground"],
  partial: ["Partly booked", "bg-warning-soft text-warning-soft-foreground"],
  full: ["Fully booked", "bg-destructive-soft text-destructive-soft-foreground"],
} as const;

const stateOf = ({ available, capacity }: CalendarData["periods"][number]) =>
  available === 0 ? "full" : available < capacity ? "partial" : "available";

export function AvailabilityCalendar() {
  const branches = useApi<BranchDetail[]>("/branches");
  const equipment = useApi<EquipmentSummary[]>("/equipment");
  const [chosenBranch, setBranch] = useState("");
  const [equipmentId, setEquipment] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("month");
  const [anchor, setAnchor] = useState(() => toDateInput(new Date()));
  const [selected, setSelected] = useState<string | null>(null);

  const branchId = chosenBranch || branches.data?.find((b) => b.isDefault)?.id || "";
  const term = search.trim().toLowerCase();
  const matches = (equipment.data ?? []).filter((item) =>
    `${item.name} ${item.code} ${item.categoryName}`.toLowerCase().includes(term),
  );
  const { from, to } = rangeOf(view, anchor);
  const query = new URLSearchParams({
    branchId,
    equipmentId,
    from: from.toISOString(),
    to: to.toISOString(),
    step: view === "day" ? "hour" : "day",
  });
  const ready = Boolean(branchId && equipmentId);
  const calendar = useApi<CalendarData>(ready ? `/availability/calendar?${query}` : null);
  // Not the previous selection's figures while the new ones load.
  const data =
    calendar.data?.equipment.id === equipmentId &&
    calendar.data.periods[0]?.startAt === from.toISOString()
      ? calendar.data
      : null;

  const period = data?.periods.find((p) => p.startAt === selected);
  const shown = period ?? { startAt: from.toISOString(), endAt: to.toISOString() };
  const bookings = data?.bookings.filter((b) => b.startAt < shown.endAt && shown.startAt < b.endAt);
  const maintenance = data?.maintenance.filter(
    (m) =>
      m.from <= toDateInput(new Date(new Date(shown.endAt).getTime() - 1)) &&
      (!m.to || m.to >= toDateInput(new Date(shown.startAt))),
  );

  const title =
    view === "month"
      ? new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(from)
      : view === "week"
        ? `Week of ${formatDate(from.toISOString())}`
        : formatDate(from.toISOString());

  return (
    <PageContainer>
      <PageHeader
        title="Availability"
        description="What is free, what is booked and what is being repaired."
      />

      <div className="panel grid gap-3 p-4 md:grid-cols-3">
        <NativeSelect
          aria-label="Branch"
          value={branchId}
          onChange={(event) => {
            setBranch(event.target.value);
            setSelected(null);
          }}
        >
          <option value="">Select a branch</option>
          {branches.data?.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </NativeSelect>
        <Input
          type="search"
          aria-label="Search equipment"
          placeholder="Search equipment"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <NativeSelect
          aria-label="Equipment"
          value={equipmentId}
          onChange={(event) => {
            setEquipment(event.target.value);
            setSelected(null);
          }}
        >
          <option value="">Select equipment ({matches.length})</option>
          {(equipment.data ?? [])
            .filter((item) => item.id === equipmentId || matches.includes(item))
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.code})
              </option>
            ))}
        </NativeSelect>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Previous"
            onClick={() => setAnchor(move(view, anchor, -1))}
          >
            <ChevronLeft />
          </Button>
          <h2 className="type-section min-w-44 text-center">{title}</h2>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Next"
            onClick={() => setAnchor(move(view, anchor, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            aria-label="Go to date"
            className="w-40"
            value={anchor}
            onChange={(event) => event.target.value && setAnchor(event.target.value)}
          />
          {(["month", "week", "day"] as const).map((option) => (
            <Button
              key={option}
              size="sm"
              variant={view === option ? "primary" : "outline"}
              aria-pressed={view === option}
              className="capitalize"
              onClick={() => {
                setView(option);
                setSelected(null);
              }}
            >
              {option}
            </Button>
          ))}
        </div>
      </div>

      {!ready ? (
        <div className="panel">
          <EmptyState
            icon={CalendarDays}
            title="Choose equipment"
            description="Pick a branch and an item to see its availability."
          />
        </div>
      ) : !data ? (
        <LoadState error={calendar.error} onRetry={() => void calendar.reload()} />
      ) : (
        <>
          <div
            className={cn(
              "grid gap-1",
              view === "day" ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-7",
            )}
          >
            {view !== "day" &&
              ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <p key={day} className="type-overline text-muted-foreground text-center">
                  {day}
                </p>
              ))}
            {view === "month" &&
              Array.from({ length: (from.getDay() + 6) % 7 }, (_, i) => <span key={i} />)}
            {data.periods.map((item) => {
              const [label, tone] = states[stateOf(item)];
              const start = new Date(item.startAt);
              const name =
                view === "day"
                  ? `${String(start.getHours()).padStart(2, "0")}:00`
                  : String(start.getDate());
              return (
                <button
                  key={item.startAt}
                  type="button"
                  aria-pressed={selected === item.startAt}
                  aria-label={`${formatDateTime(item.startAt)}: ${label}, ${item.available} of ${item.capacity} free`}
                  className={cn(
                    "focus-visible:outline-ring min-h-16 rounded-md border p-1.5 text-left focus-visible:outline-2 sm:min-h-20",
                    tone,
                    selected === item.startAt && "ring-ring ring-2",
                  )}
                  onClick={() => setSelected(selected === item.startAt ? null : item.startAt)}
                >
                  <span className="block text-xs font-bold">{name}</span>
                  <span className="block text-sm font-bold tabular-nums">
                    {item.available}/{item.capacity}
                  </span>
                  <span className="hidden text-[0.7rem] leading-tight sm:block">{label}</span>
                </button>
              );
            })}
          </div>

          <SectionCard
            title={period ? formatPeriod(period.startAt, period.endAt) : `All of ${title}`}
            description={
              period
                ? `${period.available} of ${period.capacity} free for the whole of this period`
                : "Select a date or hour to narrow this down."
            }
          >
            {!bookings?.length && !maintenance?.length ? (
              <p className="text-muted-foreground text-sm">No bookings or maintenance.</p>
            ) : (
              <ul className="space-y-2">
                {bookings?.map((booking) => (
                  <li key={booking.id}>
                    <Link
                      href={`/bookings/${booking.id}` as Route}
                      className="hover:bg-accent flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                    >
                      <span>
                        <span className="font-bold">
                          {booking.number} · {booking.customerName}
                        </span>
                        <span className="text-muted-foreground block text-xs">
                          {formatPeriod(booking.startAt, booking.endAt)} · {booking.quantity} booked
                        </span>
                      </span>
                      <BookingStatusBadge
                        booking={{ status: booking.status, holdExpiresAt: null }}
                      />
                    </Link>
                  </li>
                ))}
                {maintenance?.map((record) => (
                  <li key={record.id} className="rounded-md border border-dashed p-3 text-sm">
                    <span className="font-bold">Maintenance · {record.quantity}</span>
                    <span className="text-muted-foreground block text-xs">
                      {formatDate(record.from)} →{" "}
                      {record.to ? formatDate(record.to) : "no return date"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </>
      )}
    </PageContainer>
  );
}
