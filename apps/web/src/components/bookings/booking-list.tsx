"use client";

import { BOOKING_STATUSES, Permission, type BookingPage, type BranchDetail } from "@rental/shared";
import { CalendarCheck, Plus, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { BookingStatusBadge } from "@/components/bookings/booking-status";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { TablePagination } from "@/components/common/table-pagination";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { bookingStatusLabels, formatDateTime } from "@/lib/bookings";
import { formatDate } from "@/lib/intl";
import { formatMoney } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";
import { useDebounced } from "@/lib/use-debounced";

const PAGE_SIZE = 20;

/** Midnight in the browser's time zone, `days` after the date typed. */
const midnight = (value: string, days = 0) => {
  if (!value) return "";
  const date = new Date(`${value}T00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

export function BookingList() {
  const { tenant } = useSession();
  const currency = useCurrency();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    status: "",
    branchId: "",
    from: "",
    to: "",
    sort: "newest",
  });
  const [page, setPage] = useState(1);
  const term = useDebounced(search.trim());
  const branches = useApi<BranchDetail[]>("/branches", { cached: true });

  const query = new URLSearchParams(
    Object.entries({
      ...filters,
      from: midnight(filters.from),
      to: midnight(filters.to, 1),
      search: term,
      page: String(page),
      pageSize: String(PAGE_SIZE),
    }).filter(([, value]) => value),
  );
  const { data, error, reload } = useApi<BookingPage>(`/bookings?${query}`, { cached: true });
  const canManage = tenant?.permissions.includes(Permission.BOOKING_MANAGE);
  const filtered = Boolean(
    term || filters.status || filters.branchId || filters.from || filters.to,
  );

  const setFilter = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  };

  const addButton = canManage && (
    <Button asChild>
      <Link href={"/bookings/new" as Route}>
        <Plus />
        New booking
      </Link>
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader
        title="Bookings"
        description="Equipment set aside for customers, across your branches."
        actions={addButton}
      />

      {!data ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : data.total === 0 && !filtered ? (
        <div className="panel">
          <EmptyState
            icon={CalendarCheck}
            title="No bookings yet"
            description="A booking reserves equipment for a customer over a period."
            action={addButton || undefined}
          />
        </div>
      ) : (
        <div className="panel min-w-0 pb-4">
          <div className="grid gap-3 border-b p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="relative sm:col-span-2 lg:col-span-3 xl:col-span-6">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label="Search bookings"
                placeholder="Search by booking number, customer, phone or email"
                className="pl-9"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <NativeSelect
              aria-label="Filter by status"
              value={filters.status}
              onChange={(event) => setFilter("status", event.target.value)}
            >
              <option value="">All statuses</option>
              {BOOKING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {bookingStatusLabels[status]}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Filter by branch"
              value={filters.branchId}
              onChange={(event) => setFilter("branchId", event.target.value)}
            >
              <option value="">All branches</option>
              {branches.data?.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </NativeSelect>
            {(["from", "to"] as const).map((key) => (
              <label key={key} className="flex items-center gap-2 text-sm font-semibold">
                <span className="w-10 capitalize">{key}</span>
                <Input
                  type="date"
                  value={filters[key]}
                  onChange={(event) => setFilter(key, event.target.value)}
                />
              </label>
            ))}
            <NativeSelect
              aria-label="Sort by"
              value={filters.sort}
              onChange={(event) => setFilter("sort", event.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="start">Start date</option>
              <option value="amount">Highest amount</option>
            </NativeSelect>
          </div>

          {data.items.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No bookings match"
              description="Try a different search or filter."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Booking</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Rental period</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead className="text-right">Items</TableHead>
                  <TableHead className="text-right">Estimate</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell>
                      <Link
                        href={`/bookings/${booking.id}` as Route}
                        className="font-bold hover:underline"
                      >
                        {booking.number}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {booking.customerName}
                      {booking.customerPhone && (
                        <span className="text-muted-foreground block text-xs">
                          {booking.customerPhone}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap">
                      {formatDateTime(booking.startAt)}
                      <span className="block">→ {formatDateTime(booking.endAt)}</span>
                    </TableCell>
                    <TableCell>{booking.branchName}</TableCell>
                    <TableCell className="text-right tabular-nums">{booking.totalItems}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(booking.totalAmount, currency)}
                    </TableCell>
                    <TableCell>
                      <BookingStatusBadge booking={booking} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(booking.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="px-4 pt-4">
            <TablePagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}
    </PageContainer>
  );
}
