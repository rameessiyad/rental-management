"use client";

import {
  Permission,
  TRACKING_TYPES,
  type CategorySummary,
  type EquipmentSummary,
} from "@rental/shared";
import { Boxes, Eye, Pencil, Plus, Power, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { TablePagination } from "@/components/common/table-pagination";
import { ActiveBadge, LowStockBadge } from "@/components/inventory/badges";
import { EquipmentImage } from "@/components/inventory/equipment-image";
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
import { api } from "@/lib/api-client";
import { trackingLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";

const PAGE_SIZE = 20;

const sorts: Record<string, [string, (a: EquipmentSummary, b: EquipmentSummary) => number]> = {
  name: ["Name A–Z", (a, b) => a.name.localeCompare(b.name)],
  code: ["Code", (a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })],
  most: ["Most quantity", (a, b) => b.total - a.total],
  least: ["Least quantity", (a, b) => a.total - b.total],
};

export function EquipmentList() {
  const { tenant } = useSession();
  const router = useRouter();
  const equipment = useApi<EquipmentSummary[]>("/equipment", { cached: true });
  const categories = useApi<CategorySummary[]>("/equipment-categories", { cached: true });
  const [filters, setFilters] = useState({
    search: "",
    category: "",
    tracking: "",
    status: "",
    sort: "name",
  });
  const [page, setPage] = useState(1);

  const canManage = tenant?.permissions.includes(Permission.EQUIPMENT_MANAGE);
  const set = (change: Partial<typeof filters>) => {
    setFilters({ ...filters, ...change });
    setPage(1);
  };

  const term = filters.search.trim().toLowerCase();
  const visible = (equipment.data ?? [])
    .filter(
      (item) =>
        `${item.name} ${item.code}`.toLowerCase().includes(term) &&
        (!filters.category || item.categoryId === filters.category) &&
        (!filters.tracking || item.trackingType === filters.tracking) &&
        (!filters.status || item.isActive === (filters.status === "active")),
    )
    .sort(sorts[filters.sort]![1]);
  const current = Math.min(page, Math.max(1, Math.ceil(visible.length / PAGE_SIZE)));

  async function setActive(item: EquipmentSummary) {
    const result = await api("PATCH", `/equipment/${item.id}/status`, {
      isActive: !item.isActive,
    });
    if (result.success)
      toast.success(`${item.name} ${item.isActive ? "deactivated" : "activated"}`);
    else toast.error(result.error.message);
    await equipment.reload();
  }

  const select = (
    key: "category" | "tracking" | "status",
    label: string,
    options: [string, string][],
  ) => (
    <NativeSelect
      aria-label={`Filter by ${key}`}
      value={filters[key]}
      onChange={(event) => set({ [key]: event.target.value })}
    >
      <option value="">{label}</option>
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </NativeSelect>
  );

  const addButton = canManage && (
    <Button asChild>
      <Link href={"/equipment/new" as Route}>
        <Plus />
        Add equipment
      </Link>
    </Button>
  );

  return (
    <PageContainer>
      <PageHeader
        title="Equipment"
        description="Everything you rent out, and how much of it is free."
        actions={addButton}
      />

      {!equipment.data ? (
        <LoadState error={equipment.error} onRetry={() => void equipment.reload()} />
      ) : equipment.data.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Boxes}
            title="No equipment yet"
            description="Add a category first, then the equipment in it."
            action={addButton || undefined}
          />
        </div>
      ) : (
        <div className="panel min-w-0 pb-4">
          <div className="grid gap-3 border-b p-4 sm:grid-cols-2 xl:grid-cols-[1fr_repeat(4,11rem)]">
            <div className="relative sm:col-span-2 xl:col-span-1">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label="Search equipment"
                placeholder="Search by name or code"
                className="pl-9"
                value={filters.search}
                onChange={(event) => set({ search: event.target.value })}
              />
            </div>
            {select(
              "category",
              "All categories",
              (categories.data ?? []).map((category) => [category.id, category.name]),
            )}
            {select(
              "tracking",
              "All tracking types",
              TRACKING_TYPES.map((type) => [type, trackingLabels[type]]),
            )}
            {select("status", "All statuses", [
              ["active", "Active"],
              ["inactive", "Inactive"],
            ])}
            <NativeSelect
              aria-label="Sort by"
              value={filters.sort}
              onChange={(event) => set({ sort: event.target.value })}
            >
              {Object.entries(sorts).map(([value, [label]]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Equipment</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Tracking</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead className="text-right">Rented</TableHead>
                <TableHead className="text-right">Maintenance</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <span className="flex items-center gap-3">
                      <EquipmentImage src={item.imageUrl} />
                      <Link
                        href={`/equipment/${item.id}` as Route}
                        className="font-bold hover:underline"
                      >
                        {item.name}
                      </Link>
                      {item.lowStock && <LowStockBadge />}
                    </span>
                  </TableCell>
                  <TableCell>{item.code}</TableCell>
                  <TableCell>{item.categoryName}</TableCell>
                  <TableCell>{trackingLabels[item.trackingType]}</TableCell>
                  <TableCell className="text-right tabular-nums">{item.total}</TableCell>
                  <TableCell className="text-right font-bold tabular-nums">
                    {item.available}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{item.rented}</TableCell>
                  <TableCell className="text-right tabular-nums">{item.maintenance}</TableCell>
                  <TableCell>
                    <ActiveBadge active={item.isActive} />
                  </TableCell>
                  <TableCell className="text-right">
                    <RowMenu label={item.name}>
                      <DropdownMenuItem
                        onSelect={() => router.push(`/equipment/${item.id}` as Route)}
                      >
                        <Eye />
                        View details
                      </DropdownMenuItem>
                      {canManage && (
                        <>
                          <DropdownMenuItem
                            onSelect={() => router.push(`/equipment/${item.id}/edit` as Route)}
                          >
                            <Pencil />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => void setActive(item)}>
                            <Power />
                            {item.isActive ? "Deactivate" : "Activate"}
                          </DropdownMenuItem>
                        </>
                      )}
                    </RowMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="px-4 pt-4">
            <TablePagination
              page={current}
              pageSize={PAGE_SIZE}
              total={visible.length}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}
    </PageContainer>
  );
}
