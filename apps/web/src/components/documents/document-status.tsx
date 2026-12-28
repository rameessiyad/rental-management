import type { OrderStatus, QuotationStatus } from "@rental/shared";
import {
  ArrowRightLeft,
  Ban,
  CircleCheck,
  CircleCheckBig,
  CircleDashed,
  CircleX,
  PackageCheck,
  Send,
  TimerOff,
  Truck,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { documentStatusLabels } from "@/lib/documents";

const styles: Record<QuotationStatus | OrderStatus, [StatusTone, LucideIcon]> = {
  DRAFT: ["neutral", CircleDashed],
  SENT: ["info", Send],
  ACCEPTED: ["success", CircleCheck],
  REJECTED: ["danger", CircleX],
  EXPIRED: ["warning", TimerOff],
  CONVERTED: ["success", ArrowRightLeft],
  CONFIRMED: ["success", CircleCheck],
  READY_FOR_DISPATCH: ["info", PackageCheck],
  PARTIALLY_DISPATCHED: ["warning", Truck],
  DISPATCHED: ["info", Truck],
  PARTIALLY_RETURNED: ["warning", Undo2],
  COMPLETED: ["info", CircleCheckBig],
  CANCELLED: ["danger", Ban],
};

export function DocumentStatusBadge({ status }: { status: QuotationStatus | OrderStatus }) {
  const [tone, icon] = styles[status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {documentStatusLabels[status]}
    </StatusBadge>
  );
}
