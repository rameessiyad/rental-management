"use client";

import {
  Permission,
  type BranchDetail,
  type EquipmentSummary,
  type MaintenanceDetail,
  type MovementDetail,
  type UnitDetail,
} from "@rental/shared";
import { Pencil, Plus, SlidersHorizontal, Wrench } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { DetailList } from "@/components/common/detail-list";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { AdjustmentDialog } from "@/components/inventory/adjustment-dialog";
import { ActiveBadge, LowStockBadge } from "@/components/inventory/badges";
import { BranchTable } from "@/components/inventory/branch-table";
import { EquipmentImage } from "@/components/inventory/equipment-image";
import {
  NewMaintenanceDialog,
  type MaintenanceTarget,
} from "@/components/inventory/maintenance-dialogs";
import { MaintenanceTable } from "@/components/inventory/maintenance-table";
import { MovementsTable } from "@/components/inventory/movements-table";
import { SummaryCards } from "@/components/inventory/summary-cards";
import { UnitDialog } from "@/components/inventory/unit-dialog";
import { UnitsTable } from "@/components/inventory/units-table";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMoney, periodLabels, trackingLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";

export function EquipmentDetail({ id }: { id: string }) {
  const { tenant } = useSession();
  const currency = useCurrency();
  const equipment = useApi<EquipmentSummary>(`/equipment/${id}`);
  const branches = useApi<BranchDetail[]>("/branches");
  const units = useApi<UnitDetail[]>(`/equipment/${id}/units`);
  const movements = useApi<MovementDetail[]>(`/inventory/movements?equipmentId=${id}`);
  const maintenance = useApi<MaintenanceDetail[]>(`/maintenance?equipmentId=${id}`);
  const [adjusting, setAdjusting] = useState(false);
  const [addingUnit, setAddingUnit] = useState(false);
  const [maintaining, setMaintaining] = useState<MaintenanceTarget | null>(null);

  const item = equipment.data;
  const can = (permission: Permission) => Boolean(tenant?.permissions.includes(permission));
  const reload = () => {
    void equipment.reload();
    void units.reload();
    void movements.reload();
    void maintenance.reload();
  };

  if (!item || !branches.data || !units.data || !movements.data || !maintenance.data) {
    return (
      <PageContainer>
        <PageHeader title="Equipment" />
        <LoadState
          error={
            equipment.error ?? branches.error ?? units.error ?? movements.error ?? maintenance.error
          }
          onRetry={() => {
            reload();
            void branches.reload();
          }}
        />
      </PageContainer>
    );
  }

  const serialized = item.trackingType === "SERIALIZED";
  const money = (amount: string | null) => formatMoney(amount, currency);

  return (
    <PageContainer>
      <div className="flex items-start gap-4">
        <EquipmentImage src={item.imageUrl} className="size-20 rounded-xl sm:size-24" />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={item.name}
            description={`${item.code} · ${item.categoryName}`}
            actions={
              can(Permission.EQUIPMENT_MANAGE) && (
                <Button asChild variant="outline">
                  <Link href={`/equipment/${id}/edit` as Route}>
                    <Pencil />
                    Edit
                  </Link>
                </Button>
              )
            }
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <ActiveBadge active={item.isActive} />
            {item.lowStock && <LowStockBadge />}
          </div>
        </div>
      </div>

      <SummaryCards
        items={[
          [`Total (${item.unitOfMeasure})`, item.total],
          ["Available", item.available],
          ["Rented", item.rented],
          ["Maintenance", item.maintenance],
        ]}
      />

      <Tabs defaultValue="overview">
        <TabsList className="max-w-full overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="stock">{serialized ? "Units" : "Stock"}</TabsTrigger>
          {!serialized && <TabsTrigger value="history">Stock history</TabsTrigger>}
          <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <SectionCard title="Details">
              <DetailList
                items={[
                  ["Brand", item.brand],
                  ["Model", item.model],
                  ["Manufacturer", item.manufacturer],
                  ["Tracking type", trackingLabels[item.trackingType]],
                  ["Minimum stock level", item.minStockLevel],
                  ["Description", item.description],
                ]}
              />
            </SectionCard>
            <SectionCard title="Rental and value">
              <DetailList
                items={[
                  ["Default rate", money(item.rentalRate)],
                  ["Rate period", item.ratePeriod && periodLabels[item.ratePeriod]],
                  ["Security deposit", money(item.securityDeposit)],
                  ["Replacement value", money(item.replacementValue)],
                  ["Purchase cost", money(item.purchaseCost)],
                ]}
              />
            </SectionCard>
          </div>
          <div className="panel min-w-0">
            <h2 className="type-section border-b px-5 py-4">By branch</h2>
            <BranchTable branches={item.branches} />
          </div>
        </TabsContent>

        <TabsContent value="stock">
          <div className="panel min-w-0">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
              <h2 className="type-section">{serialized ? "Units" : "Stock by branch"}</h2>
              {serialized
                ? can(Permission.EQUIPMENT_MANAGE) && (
                    <Button size="sm" onClick={() => setAddingUnit(true)}>
                      <Plus />
                      Add unit
                    </Button>
                  )
                : can(Permission.INVENTORY_ADJUST) && (
                    <Button size="sm" onClick={() => setAdjusting(true)}>
                      <SlidersHorizontal />
                      Adjust stock
                    </Button>
                  )}
            </div>
            {serialized ? (
              <UnitsTable
                equipmentId={id}
                units={units.data}
                branches={branches.data}
                currency={currency}
                onMaintain={(unitId) => setMaintaining({ equipmentId: id, unitId })}
                onChanged={reload}
              />
            ) : (
              <BranchTable branches={item.branches} />
            )}
          </div>
        </TabsContent>

        {!serialized && (
          <TabsContent value="history">
            <div className="panel min-w-0">
              <MovementsTable movements={movements.data} />
            </div>
          </TabsContent>
        )}

        <TabsContent value="maintenance">
          <div className="panel min-w-0">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
              <h2 className="type-section">Maintenance history</h2>
              {can(Permission.MAINTENANCE_MANAGE) && item.isActive && (
                <Button size="sm" onClick={() => setMaintaining({ equipmentId: id })}>
                  <Wrench />
                  New record
                </Button>
              )}
            </div>
            <MaintenanceTable records={maintenance.data} onChanged={reload} />
          </div>
        </TabsContent>
      </Tabs>

      {adjusting && (
        <AdjustmentDialog
          equipment={[item]}
          branches={branches.data}
          onClose={() => setAdjusting(false)}
          onSaved={reload}
        />
      )}
      {addingUnit && (
        <UnitDialog
          equipmentId={id}
          unit={null}
          branches={branches.data}
          onClose={() => setAddingUnit(false)}
          onSaved={reload}
        />
      )}
      {maintaining && (
        <NewMaintenanceDialog
          target={maintaining}
          equipment={[item]}
          branches={branches.data}
          onClose={() => setMaintaining(null)}
          onSaved={reload}
        />
      )}
    </PageContainer>
  );
}
