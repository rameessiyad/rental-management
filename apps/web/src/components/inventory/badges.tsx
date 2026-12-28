import type { MaintenanceStatus, UnitStatus } from "@rental/shared";
import {
  Ban,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleX,
  Clock,
  Truck,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { maintenanceStatusLabels, unitStatusLabels } from "@/lib/inventory";

const unit: Record<UnitStatus, [StatusTone, LucideIcon]> = {
  AVAILABLE: ["success", CircleCheck],
  RESERVED: ["info", Clock],
  RENTED: ["info", Truck],
  MAINTENANCE: ["warning", Wrench],
  DAMAGED: ["danger", TriangleAlert],
  LOST: ["danger", CircleDashed],
  RETIRED: ["neutral", Ban],
};

const maintenance: Record<MaintenanceStatus, [StatusTone, LucideIcon]> = {
  PENDING: ["warning", Clock],
  IN_PROGRESS: ["info", Wrench],
  COMPLETED: ["success", CircleCheck],
  CANCELLED: ["neutral", CircleX],
};

export function UnitStatusBadge({ status }: { status: UnitStatus }) {
  const [tone, icon] = unit[status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {unitStatusLabels[status]}
    </StatusBadge>
  );
}

export function MaintenanceStatusBadge({ status }: { status: MaintenanceStatus }) {
  const [tone, icon] = maintenance[status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {maintenanceStatusLabels[status]}
    </StatusBadge>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <StatusBadge tone={active ? "success" : "neutral"} icon={active ? CircleCheck : CirclePause}>
      {active ? "Active" : "Inactive"}
    </StatusBadge>
  );
}

export function LowStockBadge() {
  return (
    <StatusBadge tone="warning" icon={TriangleAlert}>
      Low stock
    </StatusBadge>
  );
}
