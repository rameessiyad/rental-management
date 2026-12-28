"use client";

import {
  Permission,
  TRACKING_TYPES,
  type BranchDetail,
  type CategorySummary,
  type EquipmentSummary,
  type InventoryOverview,
} from "@rental/shared";
import { PackageOpen, SlidersHorizontal } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { AdjustmentDialog } from "@/components/inventory/adjustment-dialog";
import { LowStockBadge } from "@/components/inventory/badges";
import { BranchTable } from "@/components/inventory/branch-table";
import { SummaryCards } from "@/components/inventory/summary-cards";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { trackingLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";

const noFilters = {
  branchId: "",
  categoryId: "",
  equipmentId: "",
  trackingType: "",
  status: "",
};

export function StockView() {
  const { tenant } = useSession();
  const [filters, setFilters] = useState(noFilters);
  const [adjusting, setAdjusting] = useState(false);
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value),
  ).toString();
  const overview = useApi<InventoryOverview>(`/inventory/overview${query ? `?${query}` : ""}`, {
    cached: true,
  });
  const equipment = useApi<EquipmentSummary[]>("/equipment", { cached: true });
  const categories = useApi<CategorySummary[]>("/equipment-categories", { cached: true });
  const branches = useApi<BranchDetail[]>("/branches", { cached: true });

  const data = overview.data;
  const canAdjust = tenant?.permissions.includes(Permission.INVENTORY_ADJUST);
  const bulk = (equipment.data ?? []).filter((item) => item.trackingType === "BULK");

  const select = (key: keyof typeof noFilters, label: string, options: [string, string][]) => (
    <NativeSelect
      aria-label={label}
      value={filters[key]}
      onChange={(event) => setFilters({ ...filters, [key]: event.target.value })}
    >
      <option value="">{label}</option>
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </NativeSelect>
  );

  return (
    <PageContainer>
      <PageHeader
        title="Stock overview"
        description="What you hold across your branches."
        actions={
          canAdjust &&
          bulk.length > 0 &&
          branches.data && (
            <Button onClick={() => setAdjusting(true)}>
              <SlidersHorizontal />
              Adjust stock
            </Button>
          )
        }
      />

      {!data || !equipment.data ? (
        <LoadState
          error={overview.error ?? equipment.error}
          onRetry={() => {
            void overview.reload();
            void equipment.reload();
          }}
        />
      ) : equipment.data.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={PackageOpen}
            title="No inventory yet"
            description="Figures appear here once you add equipment."
            action={
              <Button asChild variant="outline">
                <Link href={"/equipment" as Route}>Go to equipment</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {select(
              "branchId",
              "All branches",
              (branches.data ?? []).map((branch) => [branch.id, branch.name]),
            )}
            {select(
              "categoryId",
              "All categories",
              (categories.data ?? []).map((category) => [category.id, category.name]),
            )}
            {select(
              "equipmentId",
              "All equipment",
              equipment.data.map((item) => [item.id, item.name]),
            )}
            {select(
              "trackingType",
              "All tracking types",
              TRACKING_TYPES.map((type) => [type, trackingLabels[type]]),
            )}
            {select("status", "All statuses", [
              ["active", "Active"],
              ["inactive", "Inactive"],
            ])}
          </div>

          <SummaryCards
            items={[
              ["Equipment types", data.summary.types],
              ["Total quantity", data.summary.total],
              ["Available", data.summary.available],
              ["Rented", data.summary.rented],
              ["Maintenance", data.summary.maintenance],
              ["Low stock items", data.summary.lowStock],
            ]}
          />

          <div className="panel min-w-0">
            <h2 className="type-section border-b px-5 py-4">By branch</h2>
            <BranchTable branches={data.branches} />
          </div>

          {TRACKING_TYPES.map((type) => {
            const items = data.items.filter((item) => item.trackingType === type);
            if (items.length === 0) return null;
            return (
              <div key={type} className="panel min-w-0">
                <h2 className="type-section border-b px-5 py-4">
                  {type === "SERIALIZED" ? "Serialized equipment" : "Bulk quantity inventory"}
                </h2>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Equipment</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Available</TableHead>
                      <TableHead className="text-right">Rented</TableHead>
                      <TableHead className="text-right">Maintenance</TableHead>
                      <TableHead className="text-right">Minimum</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-bold">
                          <span className="flex items-center gap-2">
                            <Link
                              href={`/equipment/${item.id}` as Route}
                              className="hover:underline"
                            >
                              {item.name}
                            </Link>
                            {item.lowStock && <LowStockBadge />}
                          </span>
                        </TableCell>
                        <TableCell>{item.categoryName}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.total}</TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {item.available}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{item.rented}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.maintenance}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {item.minStockLevel ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            );
          })}
          {data.items.length === 0 && (
            <div className="panel">
              <EmptyState
                icon={PackageOpen}
                title="Nothing matches these filters"
                description="Try a wider selection."
                action={
                  <Button variant="outline" onClick={() => setFilters(noFilters)}>
                    Clear filters
                  </Button>
                }
              />
            </div>
          )}
        </>
      )}

      {adjusting && branches.data && (
        <AdjustmentDialog
          equipment={bulk}
          branches={branches.data}
          onClose={() => setAdjusting(false)}
          onSaved={() => {
            void overview.reload();
            void equipment.reload();
          }}
        />
      )}
    </PageContainer>
  );
}
