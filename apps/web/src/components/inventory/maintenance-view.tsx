"use client";

import {
  MAINTENANCE_STATUSES,
  Permission,
  type BranchDetail,
  type EquipmentSummary,
  type MaintenanceDetail,
} from "@rental/shared";
import { Plus, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { SectionCard } from "@/components/common/section-card";
import {
  NewMaintenanceDialog,
  type MaintenanceTarget,
} from "@/components/inventory/maintenance-dialogs";
import { MaintenanceTable } from "@/components/inventory/maintenance-table";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { maintenanceStatusLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";

interface DamagedUnit {
  unitId: string;
  equipmentId: string;
  assetNumber: string;
  equipmentName: string;
  branchName: string;
}

export function MaintenanceView() {
  const { tenant } = useSession();
  const records = useApi<MaintenanceDetail[]>("/maintenance", { cached: true });
  const damaged = useApi<DamagedUnit[]>("/maintenance/damaged-units", { cached: true });
  const equipment = useApi<EquipmentSummary[]>("/equipment", { cached: true });
  const branches = useApi<BranchDetail[]>("/branches", { cached: true });
  const [status, setStatus] = useState("");
  const [creating, setCreating] = useState<MaintenanceTarget | null>(null);

  const canManage = tenant?.permissions.includes(Permission.MAINTENANCE_MANAGE);
  const ready = records.data && equipment.data && branches.data;
  const reload = () => {
    void records.reload();
    void damaged.reload();
    void equipment.reload();
  };

  return (
    <PageContainer>
      <PageHeader
        title="Maintenance"
        description="Equipment that is out for repair or servicing."
        actions={
          canManage &&
          ready && (
            <Button onClick={() => setCreating({})}>
              <Plus />
              New record
            </Button>
          )
        }
      />

      {!ready ? (
        <LoadState error={records.error ?? equipment.error ?? branches.error} onRetry={reload} />
      ) : (
        <>
          {Boolean(damaged.data?.length) && (
            <SectionCard title="Needs attention" description="Damaged units not yet in maintenance">
              <ul className="divide-y">
                {damaged.data!.map((unit) => (
                  <li
                    key={unit.unitId}
                    className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <TriangleAlert aria-hidden className="text-muted-foreground size-4" />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-bold">{unit.assetNumber}</span> · {unit.equipmentName} ·{" "}
                      {unit.branchName}
                    </span>
                    {canManage && (
                      <Button variant="outline" size="sm" onClick={() => setCreating(unit)}>
                        Send to maintenance
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}

          <div className="panel min-w-0">
            <div className="border-b p-4">
              <div className="sm:w-52">
                <NativeSelect
                  aria-label="Filter by status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="">All statuses</option>
                  {MAINTENANCE_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {maintenanceStatusLabels[value]}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <MaintenanceTable
              records={records.data!.filter((record) => !status || record.status === status)}
              onChanged={reload}
            />
          </div>
        </>
      )}

      {creating && ready && (
        <NewMaintenanceDialog
          target={creating}
          equipment={equipment.data!.filter((item) => item.isActive)}
          branches={branches.data!}
          onClose={() => setCreating(null)}
          onSaved={reload}
        />
      )}
    </PageContainer>
  );
}
