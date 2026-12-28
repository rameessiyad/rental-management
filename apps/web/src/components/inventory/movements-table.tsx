import type { MovementDetail } from "@rental/shared";
import { History } from "lucide-react";
import { EmptyState } from "@/components/common/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/intl";
import { movementLabels } from "@/lib/inventory";

export function MovementsTable({ movements }: { movements: MovementDetail[] }) {
  if (movements.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No stock movements"
        description="Adjustments appear here as they are made."
      />
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Branch</TableHead>
          <TableHead>Type</TableHead>
          <TableHead className="text-right">Change</TableHead>
          <TableHead className="text-right">Balance</TableHead>
          <TableHead>Reason</TableHead>
          <TableHead>By</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {movements.map((movement) => (
          <TableRow key={movement.id}>
            <TableCell>{formatDate(movement.createdAt)}</TableCell>
            <TableCell>{movement.branchName}</TableCell>
            <TableCell>{movementLabels[movement.type]}</TableCell>
            <TableCell className="text-right font-bold tabular-nums">
              {movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}
            </TableCell>
            <TableCell className="text-right tabular-nums">{movement.balanceAfter}</TableCell>
            <TableCell className="max-w-72 whitespace-normal">
              {movement.reason}
              {movement.notes && (
                <span className="text-muted-foreground block text-xs">{movement.notes}</span>
              )}
            </TableCell>
            <TableCell>{movement.createdBy}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
