"use client";

import { Permission, type MaintenanceDetail, type MaintenanceStatus } from "@rental/shared";
import { CircleCheck, CircleX, Eye, Pencil, Play, Wrench } from "lucide-react";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { EmptyState } from "@/components/common/empty-state";
import { MaintenanceStatusBadge } from "@/components/inventory/badges";
import {
  EditMaintenanceDialog,
  MaintenanceViewDialog,
  StatusDialog,
} from "@/components/inventory/maintenance-dialogs";
import { RowMenu } from "@/components/inventory/row-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/intl";
import { maintenanceTypeLabels } from "@/lib/inventory";
import { useCurrency } from "@/lib/use-currency";

type Open =
  | { kind: "view" | "edit"; record: MaintenanceDetail }
  | { kind: "status"; record: MaintenanceDetail; status: Exclude<MaintenanceStatus, "PENDING"> };

export function MaintenanceTable({
  records,
  onChanged,
}: {
  records: MaintenanceDetail[];
  onChanged: () => void;
}) {
  const { tenant } = useSession();
  const currency = useCurrency();
  const [open, setOpen] = useState<Open | null>(null);
  const canManage = tenant?.permissions.includes(Permission.MAINTENANCE_MANAGE);

  if (records.length === 0) {
    return (
      <EmptyState
        icon={Wrench}
        title="No maintenance records"
        description="Repairs and servicing appear here."
      />
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Equipment</TableHead>
            <TableHead>Unit / quantity</TableHead>
            <TableHead>Branch</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Reported</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((record) => {
            const active = record.status === "PENDING" || record.status === "IN_PROGRESS";
            const move = (status: Exclude<MaintenanceStatus, "PENDING">) =>
              setOpen({ kind: "status", record, status });
            return (
              <TableRow key={record.id}>
                <TableCell className="font-bold">{record.equipmentName}</TableCell>
                <TableCell>{record.assetNumber ?? record.quantity}</TableCell>
                <TableCell>{record.branchName}</TableCell>
                <TableCell>{maintenanceTypeLabels[record.type]}</TableCell>
                <TableCell>{formatDate(record.reportedDate)}</TableCell>
                <TableCell>
                  <MaintenanceStatusBadge status={record.status} />
                </TableCell>
                <TableCell className="text-right">
                  <RowMenu label={record.equipmentName}>
                    <DropdownMenuItem onSelect={() => setOpen({ kind: "view", record })}>
                      <Eye />
                      View details
                    </DropdownMenuItem>
                    {canManage && (
                      <DropdownMenuItem onSelect={() => setOpen({ kind: "edit", record })}>
                        <Pencil />
                        Edit / add notes
                      </DropdownMenuItem>
                    )}
                    {canManage && active && (
                      <>
                        {record.status === "PENDING" && (
                          <DropdownMenuItem onSelect={() => move("IN_PROGRESS")}>
                            <Play />
                            Start work
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => move("COMPLETED")}>
                          <CircleCheck />
                          Mark completed
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => move("CANCELLED")}>
                          <CircleX />
                          Cancel record
                        </DropdownMenuItem>
                      </>
                    )}
                  </RowMenu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {open?.kind === "view" && (
        <MaintenanceViewDialog
          record={open.record}
          currency={currency}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === "edit" && (
        <EditMaintenanceDialog
          record={open.record}
          onClose={() => setOpen(null)}
          onSaved={onChanged}
        />
      )}
      {open?.kind === "status" && (
        <StatusDialog
          record={open.record}
          status={open.status}
          onClose={() => setOpen(null)}
          onSaved={onChanged}
        />
      )}
    </>
  );
}
