"use client";

import {
  DISPATCH_STATUSES,
  RETURN_STATUSES,
  type BranchDetail,
  type MovementPage,
} from "@rental/shared";
import { PackageOpen, Search, Truck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { TablePagination } from "@/components/common/table-pagination";
import { MovementStatusBadge, movementStatus } from "@/components/fulfilment/movement-status";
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
import { formatDateTime } from "@/lib/bookings";
import { useApi } from "@/lib/use-api";
import { useDebounced } from "@/lib/use-debounced";

const kinds = {
  dispatch: {
    title: "Dispatch",
    description: "Equipment handed over to customers.",
    path: "/dispatches",
    icon: Truck,
    statuses: DISPATCH_STATUSES,
    start: "New dispatch",
  },
  return: {
    title: "Returns",
    description: "Equipment received back and inspected.",
    path: "/returns",
    icon: PackageOpen,
    statuses: RETURN_STATUSES,
    start: "Receive return",
  },
};

/** Midnight in the browser's time zone, `days` after the date typed. */
const midnight = (value: string, days = 0) => {
  if (!value) return "";
  const date = new Date(`${value}T00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

export function MovementList({ kind }: { kind: keyof typeof kinds }) {
  const meta = kinds[kind];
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
    }).filter(([, value]) => value),
  );
  const { data, error, reload } = useApi<MovementPage>(`${meta.path}?${query}`, { cached: true });
  const filtered = Boolean(
    term || filters.status || filters.branchId || filters.from || filters.to,
  );
  const setFilter = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  };

  const addButton = (
    <Button asChild>
      <Link href={`${meta.path}/new` as Route}>
        <meta.icon />
        {meta.start}
      </Link>
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader title={meta.title} description={meta.description} actions={addButton} />
      {!data ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : data.total === 0 && !filtered ? (
        <div className="panel">
          <EmptyState
            icon={meta.icon}
            title="Nothing here yet"
            description={
              kind === "dispatch"
                ? "Dispatch equipment from a rental order."
                : "Returns appear once dispatched equipment comes back."
            }
          />
        </div>
      ) : (
        <div className="panel min-w-0 pb-4">
          <div className="grid gap-3 border-b p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <div className="relative sm:col-span-2 lg:col-span-3 xl:col-span-5">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label="Search"
                placeholder="Search by number, rental order or customer"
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
              {meta.statuses.map((status) => (
                <option key={status} value={status}>
                  {movementStatus[status][0]}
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
              <option value="oldest">Oldest first</option>
            </NativeSelect>
          </div>
          {data.items.length === 0 ? (
            <EmptyState icon={Search} title="No matches" description="Try a different filter." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Number</TableHead>
                  <TableHead>Rental order</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Items</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        href={`${meta.path}/${row.id}` as Route}
                        className="font-bold hover:underline"
                      >
                        {row.number}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/rental-orders/${row.orderId}` as Route}
                        className="hover:underline"
                      >
                        {row.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell>{row.customerName}</TableCell>
                    <TableCell>{row.branchName}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatDateTime(row.date)}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.totalItems}</TableCell>
                    <TableCell>
                      <MovementStatusBadge status={row.status} />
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
