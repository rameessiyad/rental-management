"use client";

import {
  CUSTOMER_TYPES,
  Permission,
  type CustomerPage,
  type CustomerSummary,
} from "@rental/shared";
import { Eye, Pencil, Plus, Power, Search, Users } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { TablePagination } from "@/components/common/table-pagination";
import { setCustomerActive } from "@/components/customers/customer-actions";
import { ActiveBadge } from "@/components/inventory/badges";
import { RowMenu } from "@/components/inventory/row-menu";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { customerTypeLabels } from "@/lib/customers";
import { useApi } from "@/lib/use-api";
import { useDebounced } from "@/lib/use-debounced";

const PAGE_SIZE = 20;

export function CustomerList() {
  const { tenant } = useSession();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ type: "", status: "", sort: "name" });
  const [page, setPage] = useState(1);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const term = useDebounced(search.trim());
  const query = new URLSearchParams(
    Object.entries({
      ...filters,
      search: term,
      page: String(page),
      pageSize: String(PAGE_SIZE),
    }).filter(([, value]) => value),
  );
  const { data, error, reload } = useApi<CustomerPage>(`/customers?${query}`, { cached: true });
  const canManage = tenant?.permissions.includes(Permission.CUSTOMER_MANAGE);
  const filtered = Boolean(term || filters.type || filters.status);

  const setFilter = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
  };

  async function toggle(customer: CustomerSummary) {
    await setCustomerActive(customer, !customer.isActive);
    await reload();
  }

  const addButton = canManage && (
    <Button asChild>
      <Link href={"/customers/new" as Route}>
        <Plus />
        Add customer
      </Link>
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader
        title="Customers"
        description="The people, businesses and organisations who rent from you."
        actions={addButton}
      />

      {!data ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : data.total === 0 && !filtered ? (
        <div className="panel">
          <EmptyState
            icon={Users}
            title="No customers yet"
            description="Customers you add are shared by all your branches."
            action={addButton || undefined}
          />
        </div>
      ) : (
        <div className="panel min-w-0 pb-4">
          <div className="grid gap-3 border-b p-4 sm:grid-cols-3 lg:grid-cols-[1fr_repeat(3,11rem)]">
            <div className="relative sm:col-span-3 lg:col-span-1">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label="Search customers"
                placeholder="Search by name, code, phone or email"
                className="pl-9"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <NativeSelect
              aria-label="Filter by type"
              value={filters.type}
              onChange={(event) => setFilter("type", event.target.value)}
            >
              <option value="">All types</option>
              {CUSTOMER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {customerTypeLabels[type]}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Filter by status"
              value={filters.status}
              onChange={(event) => setFilter("status", event.target.value)}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </NativeSelect>
            <NativeSelect
              aria-label="Sort by"
              value={filters.sort}
              onChange={(event) => setFilter("sort", event.target.value)}
            >
              <option value="name">Name A–Z</option>
              <option value="code">Customer code</option>
              <option value="newest">Newest first</option>
            </NativeSelect>
          </div>

          {data.items.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No customers match"
              description="Try a different search or filter."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="hidden 2xl:table-cell">Email</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell>
                      <Link
                        href={`/customers/${customer.id}` as Route}
                        className="font-bold hover:underline"
                      >
                        {customer.name}
                      </Link>
                      {customer.contactPerson && (
                        <span className="text-muted-foreground block text-xs">
                          {customer.contactPerson}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{customer.code}</TableCell>
                    <TableCell>{customerTypeLabels[customer.type]}</TableCell>
                    <TableCell>{customer.phone ?? "—"}</TableCell>
                    <TableCell className="hidden 2xl:table-cell">{customer.email ?? "—"}</TableCell>
                    <TableCell>{customer.city ?? "—"}</TableCell>
                    <TableCell>
                      <ActiveBadge active={customer.isActive} />
                    </TableCell>
                    <TableCell className="text-right">
                      <RowMenu label={customer.name}>
                        <DropdownMenuItem
                          onSelect={() => router.push(`/customers/${customer.id}` as Route)}
                        >
                          <Eye />
                          View details
                        </DropdownMenuItem>
                        {canManage && (
                          <>
                            <DropdownMenuItem
                              onSelect={() =>
                                router.push(`/customers/${customer.id}/edit` as Route)
                              }
                            >
                              <Pencil />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() =>
                                customer.isActive
                                  ? setConfirmation({
                                      title: `Deactivate ${customer.name}?`,
                                      description:
                                        "They will not be offered for new rentals. Their record is kept.",
                                      action: "Deactivate",
                                      run: () => toggle(customer),
                                    })
                                  : void toggle(customer)
                              }
                            >
                              <Power />
                              {customer.isActive ? "Deactivate" : "Activate"}
                            </DropdownMenuItem>
                          </>
                        )}
                      </RowMenu>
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
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </PageContainer>
  );
}
