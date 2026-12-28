"use client";

import {
  Permission,
  type BookingPage,
  type DocumentPage,
  type IncidentPage,
  type InventoryOverview,
  type MovementPage,
  type OrderStatus,
} from "@rental/shared";
import { Boxes, CalendarCheck, ClipboardCheck, PackageOpen, Plus, Truck } from "lucide-react";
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
import { useCurrency } from "@/lib/use-currency";
import { cn } from "@/lib/utils";

const useOrders = (status: OrderStatus) =>
  useApi<DocumentPage<OrderStatus>>(`/rental-orders?status=${status}&pageSize=100`);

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
  const currency = useCurrency();
  // Fixed for the life of the page, so requests do not change on every render.
  const [now] = useState(() => new Date().toISOString());

  const stock = useApi<InventoryOverview>("/inventory/overview?status=active");
  const partlyOut = useOrders("PARTIALLY_DISPATCHED");
  const out = useOrders("DISPATCHED");
  const partlyBack = useOrders("PARTIALLY_RETURNED");
  const confirmed = useOrders("CONFIRMED");
  const ready = useOrders("READY_FOR_DISPATCH");
  const upcoming = useApi<BookingPage>(
    `/bookings?status=CONFIRMED&from=${encodeURIComponent(now)}&sort=start&pageSize=5`,
  );
  const pending = useApi<BookingPage>("/bookings?status=PENDING&pageSize=1");
  const sent = useApi<DocumentPage>("/quotations?status=SENT&pageSize=1");
  const uninspected = useApi<MovementPage<string>>("/returns?status=RECEIVED&pageSize=1");
  const missing = useApi<IncidentPage>("/missing-equipment?pageSize=100");
  const recent = useApi<DocumentPage<OrderStatus>>("/rental-orders?sort=newest&pageSize=5");
  const dispatches = useApi<MovementPage<string>>("/dispatches?pageSize=5");
  const returns = useApi<MovementPage<string>>("/returns?pageSize=5");

  const onHire = [partlyOut, out, partlyBack];
  const activeRentals = onHire.every((list) => list.data)
    ? onHire.flatMap((list) => list.data!.items)
    : undefined;
  const overdue = activeRentals?.filter((order) => order.endAt < now).length;
  const toDispatch =
    confirmed.data && ready.data ? confirmed.data.total + ready.data.total : undefined;

  const summary = stock.data?.summary;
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

  const categories = stock.data
    ? [
        ...stock.data.items
          .reduce((map, item) => {
            const entry = map.get(item.categoryName) ?? { total: 0, rented: 0 };
            map.set(item.categoryName, {
              total: entry.total + item.total,
              rented: entry.rented + item.rented,
            });
            return map;
          }, new Map<string, { total: number; rented: number }>())
          .entries(),
      ]
        .map(([name, value]) => ({ name, ...value }))
        .filter((category) => category.total > 0)
        .sort((a, b) => b.rented / b.total - a.rented / a.total)
        .slice(0, 6)
    : undefined;

  const openMissing = missing.data?.items.filter((row) => row.resolution === "OPEN").length;
  const attention = [
    { label: "Rentals past their return date", value: overdue, href: "/rental-orders" },
    { label: "Returns awaiting inspection", value: uninspected.data?.total, href: "/returns" },
    { label: "Orders waiting for dispatch", value: toDispatch, href: "/rental-orders" },
    { label: "Missing equipment unresolved", value: openMissing, href: "/damage" },
    { label: "Pending bookings", value: pending.data?.total, href: "/bookings" },
    { label: "Quotations awaiting a reply", value: sent.data?.total, href: "/quotations" },
    { label: "Equipment low on stock", value: summary?.lowStock, href: "/stock" },
  ];
  const attentionError = [uninspected, missing, pending, sent, stock].find(
    (list) => list.error,
  )?.error;
  const attentionReady = attention.every((entry) => entry.value !== undefined);

  const activity =
    dispatches.data && returns.data
      ? [
          ...dispatches.data.items.map((row) => ({
            ...row,
            href: `/dispatches/${row.id}`,
            icon: Truck,
            verb: "Dispatched",
          })),
          ...returns.data.items.map((row) => ({
            ...row,
            href: `/returns/${row.id}`,
            icon: PackageOpen,
            verb: "Returned",
          })),
        ]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 5)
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
          value={activeRentals?.length}
          note={overdue ? `${overdue} past the return date` : "Orders with equipment out"}
          href="/rental-orders"
          icon={ClipboardCheck}
        />
        <StatCard
          label="Upcoming bookings"
          value={upcoming.data?.total}
          note="Confirmed, current or ahead"
          href="/bookings"
          icon={CalendarCheck}
        />
        <StatCard
          label="Units available"
          value={summary?.available}
          note={summary ? `of ${summary.total} held in stock` : "Across all branches"}
          href="/stock"
          icon={Boxes}
        />
        <StatCard
          label="Awaiting inspection"
          value={uninspected.data?.total}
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
          {stock.error ? (
            <p className="text-muted-foreground text-sm">{stock.error}</p>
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
          <WidgetList
            rows={attentionReady ? attention.filter((entry) => entry.value! > 0) : undefined}
            error={attentionError}
            empty="Nothing is waiting on you."
          >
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
          <WidgetList rows={upcoming.data?.items} error={upcoming.error} empty="No bookings ahead.">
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
          <WidgetList rows={recent.data?.items} error={recent.error} empty="No rental orders yet.">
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

        <RentalsChart />

        <SectionCard title="Recent activity" description="Latest hand-overs and returns">
          <WidgetList
            rows={activity}
            error={dispatches.error ?? returns.error}
            empty="Nothing dispatched or returned yet."
          >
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
