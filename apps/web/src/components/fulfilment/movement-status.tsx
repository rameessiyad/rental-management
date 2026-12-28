import type { DispatchStatus, ReturnStatus } from "@rental/shared";
import { CircleCheck, Clock, Truck, type LucideIcon } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";

export const movementStatus: Record<
  DispatchStatus | ReturnStatus,
  [string, StatusTone, LucideIcon]
> = {
  DISPATCHED: ["Dispatched", "info", Truck],
  ACKNOWLEDGED: ["Acknowledged", "success", CircleCheck],
  RECEIVED: ["Awaiting inspection", "warning", Clock],
  INSPECTED: ["Inspected", "success", CircleCheck],
};

export function MovementStatusBadge({ status }: { status: DispatchStatus | ReturnStatus }) {
  const [label, tone, icon] = movementStatus[status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {label}
    </StatusBadge>
  );
}
