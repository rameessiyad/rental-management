"use client";

import { Permission, type Dashboard } from "@rental/shared";
import { Boxes, CalendarCheck, ClipboardCheck, PackageOpen, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { BookingStatusBadge } from "@/components/bookings/booking-status";
import { SectionCard } from "@/components/common/section-card";
import { ApiStatus } from "@/components/dashboard/api-status";
import { RentalsChart } from "@/components/dashboard/rentals-chart";
import { StatCard, ViewAll, WidgetList, WidgetRow } from "@/components/dashboard/widgets";
import { DocumentStatusBadge } from "@/components/documents/document-status";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/bookings";
import { formatDate } from "@/lib/intl";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

function money(amount: string, currency: string | null | undefined) {
  if (!currency) return amount;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

export function DashboardView() {
  const { tenant } = useSession();
  // Fixed for the life of the page, so the date does not move between renders.
  const [now] = useState(() => new Date().toISOString());
  const { data, error } = useApi<Dashboard>("/dashboard", { cached: true });
  const currency = data?.currency;
  const summary = data?.stock;

  /** A part is loading (undefined), or shown, or not for this role (a dash of nothing). */
  const unavailable = (part: unknown) =>
    error ?? (data && part === null ? "Your role cannot see this." : null);

  const idle = summary
    ? Math.max(0, summary.total - summary.available - summary.rented - summary.maintenance)
    : 0;
  const segments = summary
    ? [
        { label: "Available", value: summary.available, style: "bg-fleet-available" },
        { label: "On rent", value: summary.rented, style: "bg-fleet-rented" },
        { label: "In maintenance", value: summary.maintenance, style: "stripes text-fleet-idle" },
        { label: "Unavailable", value: idle, style: "bg-input" },
      ].filter((segment, index) => index < 3 || segment.value > 0)
    : [];

  const categories = summary?.categories
    .toSorted((a, b) => b.rented / b.total - a.rented / a.total)
    .slice(0, 6);

  const attention = data
    ? [
        {
          label: "Rentals past their return date",
          value: data.orders?.overdue,
          href: "/rental-orders",
        },
        {
          label: "Returns awaiting inspection",
          value: data.returns?.uninspected,
          href: "/returns",
        },
        {
          label: "Orders waiting for dispatch",
          value: data.orders?.toDispatch,
          href: "/rental-orders",
        },
        {
          label: "Missing equipment unresolved",
          value: data.returns?.openMissing,
          href: "/damage",
        },
        { label: "Pending bookings", value: data.bookings?.pending, href: "/bookings" },
        {
          label: "Quotations awaiting a reply",
          value: data.quotationsSent ?? undefined,
          href: "/quotations",
        },
        { label: "Equipment low on stock", value: data.stock?.lowStock, href: "/stock" },
      ].filter((entry) => !!entry.value)
    : undefined;

  const activity =
    data?.dispatches || data?.returns
      ? [
          ...(data.dispatches ?? []).map((row) => ({
            ...row,
            href: `/dispatches/${row.id}`,
            verb: "Dispatched",
          })),
          ...(data.returns?.recent ?? []).map((row) => ({
            ...row,
            href: `/returns/${row.id}`,
            verb: "Returned",
          })),
        ]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 5)
      : data
        ? []
        : undefined;

  return (
    <PageContainer>
      <PageHeader
        title="Today on the yard"
        description={`${tenant?.name ?? "Your company"} · ${formatDate(now)}`}
        actions={
          <>
            <ApiStatus />
            {tenant?.permissions.includes(Permission.BOOKING_MANAGE) && (
              <Button asChild>
                <Link href={"/bookings/new" as Route}>
                  <Plus />
                  New booking
                </Link>
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Active rentals"
          value={data ? (data.orders?.active ?? 0) : undefined}
          note={
            data?.orders?.overdue
              ? `${data.orders.overdue} past the return date`
              : "Orders with equipment out"
          }
          href="/rental-orders"
          icon={ClipboardCheck}
        />
        <StatCard
          label="Upcoming bookings"
          value={data ? (data.bookings?.upcomingTotal ?? 0) : undefined}
          note="Confirmed, current or ahead"
          href="/bookings"
          icon={CalendarCheck}
        />
        <StatCard
          label="Units available"
          value={data ? (summary?.available ?? 0) : undefined}
          note={summary ? `of ${summary.total} held in stock` : "Across all branches"}
          href="/stock"
          icon={Boxes}
        />
        <StatCard
          label="Awaiting inspection"
          value={data ? (data.returns?.uninspected ?? 0) : undefined}
          note="Returns received but not checked"
          href="/returns"
          icon={PackageOpen}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <SectionCard
          title="Equipment availability"
          description="Where every unit is right now"
          action={<ViewAll href="/stock" />}
        >
          {unavailable(summary) ? (
            <p className="text-muted-foreground text-sm">{unavailable(summary)}</p>
          ) : !summary ? (
            <Skeleton className="h-28" />
          ) : summary.total === 0 ? (
            <p className="text-muted-foreground py-4 text-center text-sm">
              Add equipment to see availability here.
            </p>
          ) : (
            <>
              <div aria-hidden className="flex h-8 gap-0.5 overflow-hidden rounded-md">
                {segments.map((segment) => (
                  <span
                    key={segment.label}
                    className={segment.style}
                    style={{ flexGrow: segment.value }}
                  />
                ))}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
                {segments.map((segment) => (
                  <div key={segment.label} className="border-l pl-3">
                    <dt className="text-muted-foreground flex items-center gap-2 text-xs font-semibold">
                      <span aria-hidden className={cn("size-2.5 rounded-sm", segment.style)} />
                      {segment.label}
                    </dt>
                    <dd className="type-figure mt-1.5 text-2xl">{segment.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {categories && categories.length > 0 && (
            <div className="mt-6 border-t pt-4">
              <h3 className="text-muted-foreground mb-3 text-xs font-semibold">
                On rent by category
              </h3>
              <ul className="grid gap-x-8 gap-y-3 md:grid-cols-2">
                {categories.map(({ name, rented, total }) => (
                  <li key={name}>
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="truncate font-medium">{name}</span>
                      <span className="text-muted-foreground shrink-0 tabular-nums">
                        {rented} of {total}
                      </span>
                    </div>
                    <div aria-hidden className="bg-secondary mt-1.5 h-1.5 rounded-full">
                      <div
                        className="bg-fleet-rented h-full rounded-full"
                        style={{ width: `${(rented / total) * 100}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Needs attention" description="Open items across the company">
          <WidgetList rows={attention} error={error} empty="Nothing is waiting on you.">
            {(entry) => (
              <WidgetRow
                key={entry.label}
                href={entry.href}
                title={entry.label}
                detail="Open list"
                aside={<span className="type-figure text-xl">{entry.value}</span>}
              />
            )}
          </WidgetList>
        </SectionCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Current and upcoming bookings" action={<ViewAll href="/bookings" />}>
          <WidgetList
            rows={data?.bookings?.upcoming}
            error={unavailable(data?.bookings)}
            empty="No bookings ahead."
          >
            {(row) => (
              <WidgetRow
                key={row.id}
                href={`/bookings/${row.id}`}
                title={row.customerName}
                detail={`${row.number} · starts ${formatDateTime(row.startAt)}`}
                aside={<BookingStatusBadge booking={row} />}
              />
            )}
          </WidgetList>
        </SectionCard>

        <SectionCard title="Recent rental orders" action={<ViewAll href="/rental-orders" />}>
          <WidgetList
            rows={data?.orders?.recent}
            error={unavailable(data?.orders)}
            empty="No rental orders yet."
          >
            {(row) => (
              <WidgetRow
                key={row.id}
                href={`/rental-orders/${row.id}`}
                title={row.customerName}
                detail={`${row.number} · ${money(row.grandTotal, currency)}`}
                aside={<DocumentStatusBadge status={row.status} />}
              />
            )}
          </WidgetList>
        </SectionCard>

        <RentalsChart months={data?.orders?.months} error={unavailable(data?.orders)} />

        <SectionCard title="Recent activity" description="Latest hand-overs and returns">
          <WidgetList rows={activity} error={error} empty="Nothing dispatched or returned yet.">
            {(row) => (
              <WidgetRow
                key={row.id}
                href={row.href}
                title={`${row.verb} · ${row.customerName}`}
                detail={`${row.number} for ${row.orderNumber} · ${row.totalItems} item(s)`}
                aside={
                  <span className="text-muted-foreground text-xs">{formatDate(row.date)}</span>
                }
              />
            )}
          </WidgetList>
        </SectionCard>
      </div>
    </PageContainer>
  );
}
