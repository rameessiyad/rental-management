"use client";

import {
  Permission,
  UNIT_TRANSITIONS,
  type BranchDetail,
  type UnitDetail,
  type UnitStatus,
} from "@rental/shared";
import { Pencil, ScanBarcode, Wrench } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { UnitStatusBadge } from "@/components/inventory/badges";
import { RowMenu } from "@/components/inventory/row-menu";
import { UnitDialog } from "@/components/inventory/unit-dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/intl";
import { formatMoney, unitStatusLabels } from "@/lib/inventory";

interface UnitsTableProps {
  equipmentId: string;
  units: UnitDetail[];
  branches: BranchDetail[];
  currency: string | null | undefined;
  onMaintain: (unitId: string) => void;
  onChanged: () => void;
}

export function UnitsTable({
  equipmentId,
  units,
  branches,
  currency,
  onMaintain,
  onChanged,
}: UnitsTableProps) {
  const { tenant } = useSession();
  const [editing, setEditing] = useState<UnitDetail | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const canManage = tenant?.permissions.includes(Permission.EQUIPMENT_MANAGE);
  const canMaintain = tenant?.permissions.includes(Permission.MAINTENANCE_MANAGE);

  async function setStatus(unit: UnitDetail, status: UnitStatus) {
    const result = await api("PATCH", `/equipment-units/${unit.id}/status`, { status });
    if (result.success) toast.success(`${unit.assetNumber} is now ${unitStatusLabels[status]}`);
    else toast.error(result.error.message);
    onChanged();
  }

  if (units.length === 0) {
    return (
      <EmptyState icon={ScanBarcode} title="No units yet" description="Add the physical units." />
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Asset number</TableHead>
            <TableHead>Serial number</TableHead>
            <TableHead>Branch</TableHead>
            <TableHead>Purchased</TableHead>
            <TableHead>Cost</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Notes</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {units.map((unit) => (
            <TableRow key={unit.id}>
              <TableCell className="font-bold">{unit.assetNumber}</TableCell>
              <TableCell>{unit.serialNumber ?? "—"}</TableCell>
              <TableCell>{unit.branchName}</TableCell>
              <TableCell>{unit.purchaseDate ? formatDate(unit.purchaseDate) : "—"}</TableCell>
              <TableCell>{formatMoney(unit.purchaseCost, currency) ?? "—"}</TableCell>
              <TableCell>
                <UnitStatusBadge status={unit.status} />
              </TableCell>
              <TableCell className="max-w-56 truncate" title={unit.notes ?? undefined}>
                {unit.notes ?? "—"}
              </TableCell>
              <TableCell className="text-right">
                {(canManage || canMaintain) && (
                  <RowMenu label={unit.assetNumber}>
                    {canManage && (
                      <DropdownMenuItem onSelect={() => setEditing(unit)}>
                        <Pencil />
                        Edit
                      </DropdownMenuItem>
                    )}
                    {canMaintain && (unit.status === "AVAILABLE" || unit.status === "DAMAGED") && (
                      <DropdownMenuItem onSelect={() => onMaintain(unit.id)}>
                        <Wrench />
                        Send to maintenance
                      </DropdownMenuItem>
                    )}
                    {canManage &&
                      UNIT_TRANSITIONS[unit.status].map((status) => (
                        <DropdownMenuItem
                          key={status}
                          onSelect={() =>
                            status === "RETIRED"
                              ? setConfirmation({
                                  title: `Retire ${unit.assetNumber}?`,
                                  description: "A retired unit cannot be brought back.",
                                  action: "Retire",
                                  run: () => setStatus(unit, status),
                                })
                              : void setStatus(unit, status)
                          }
                        >
                          Mark {unitStatusLabels[status].toLowerCase()}
                        </DropdownMenuItem>
                      ))}
                  </RowMenu>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {editing && (
        <UnitDialog
          equipmentId={equipmentId}
          unit={editing}
          branches={branches}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </>
  );
}
