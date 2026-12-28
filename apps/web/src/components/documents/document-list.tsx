"use client";

import {
  ORDER_STATUSES,
  Permission,
  QUOTATION_STATUSES,
  type BranchDetail,
  type DocumentPage,
} from "@rental/shared";
import { ClipboardList, FileText, Plus, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { TablePagination } from "@/components/common/table-pagination";
import { DocumentStatusBadge } from "@/components/documents/document-status";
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
import { formatPeriod } from "@/lib/bookings";
import { documentKinds, documentStatusLabels, type DocumentKind } from "@/lib/documents";
import { formatDate } from "@/lib/intl";
import { formatMoney } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";
import { useDebounced } from "@/lib/use-debounced";

export function DocumentList({ kind }: { kind: DocumentKind }) {
  const { tenant } = useSession();
  const currency = useCurrency();
  const meta = documentKinds[kind];
  const quoting = kind === "quotation";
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
    Object.entries({ ...filters, search: term, page: String(page) }).filter(([, value]) => value),
  );
  const { data, error, reload } = useApi<DocumentPage>(`${meta.path}?${query}`, { cached: true });
  const filtered = Boolean(
    term || filters.status || filters.branchId || filters.from || filters.to,
  );

  const setFilter = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  };

  const addButton = quoting && tenant?.permissions.includes(Permission.QUOTATION_MANAGE) && (
    <Button asChild>
      <Link href={"/quotations/new" as Route}>
        <Plus />
        New quotation
      </Link>
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader
        title={meta.many}
        description={
          quoting
            ? "Priced offers to customers. A quotation holds no stock."
            : "Agreed rentals, each backed by a confirmed booking."
        }
        actions={addButton}
      />

      {!data ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : data.total === 0 && !filtered ? (
        <div className="panel">
          <EmptyState
            icon={quoting ? FileText : ClipboardList}
            title={`No ${meta.many.toLowerCase()} yet`}
            description={
              quoting
                ? "Quote a booking, or start from scratch."
                : "Convert an accepted quotation, or create one from a booking."
            }
            action={addButton || undefined}
          />
        </div>
      ) : (
        <div className="panel min-w-0 pb-4">
          <div className="grid gap-3 border-b p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <div className="relative sm:col-span-2 lg:col-span-3 xl:col-span-5">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label={`Search ${meta.many.toLowerCase()}`}
                placeholder="Search by number or customer"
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
              {(quoting ? QUOTATION_STATUSES : ORDER_STATUSES).map((status) => (
                <option key={status} value={status}>
                  {documentStatusLabels[status]}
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
              <option value="date">{quoting ? "Quotation date" : "Rental start"}</option>
              <option value="amount">Highest amount</option>
            </NativeSelect>
          </div>

          {data.items.length === 0 ? (
            <EmptyState
              icon={Search}
              title={`No ${meta.many.toLowerCase()} match`}
              description="Try a different search or filter."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Number</TableHead>
                  <TableHead>Customer</TableHead>
                  {quoting ? (
                    <>
                      <TableHead>Date</TableHead>
                      <TableHead>Valid until</TableHead>
                    </>
                  ) : (
                    <TableHead>Rental period</TableHead>
                  )}
                  <TableHead>Branch</TableHead>
                  <TableHead className="text-right">Total</TableHead>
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
                    <TableCell>{row.customerName}</TableCell>
                    {quoting ? (
                      <>
                        <TableCell>{row.quotationDate && formatDate(row.quotationDate)}</TableCell>
                        <TableCell>{row.validUntil && formatDate(row.validUntil)}</TableCell>
                      </>
                    ) : (
                      <TableCell className="text-xs">
                        {formatPeriod(row.startAt, row.endAt)}
                      </TableCell>
                    )}
                    <TableCell>{row.branchName}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(row.grandTotal, currency)}
                    </TableCell>
                    <TableCell>
                      <DocumentStatusBadge status={row.status} />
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
