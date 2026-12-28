import type { BookingSummary } from "@rental/shared";
import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleCheckBig,
  Clock,
  TimerOff,
  type LucideIcon,
} from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { bookingStatusLabels } from "@/lib/bookings";

const styles: Record<BookingSummary["status"], [StatusTone, LucideIcon]> = {
  DRAFT: ["neutral", CircleDashed],
  PENDING: ["warning", Clock],
  CONFIRMED: ["success", CircleCheck],
  CANCELLED: ["danger", Ban],
  COMPLETED: ["info", CircleCheckBig],
};

export function BookingStatusBadge({
  booking,
}: {
  booking: Pick<BookingSummary, "status" | "holdExpiresAt">;
}) {
  const lapsed =
    booking.status === "PENDING" &&
    !!booking.holdExpiresAt &&
    new Date(booking.holdExpiresAt) <= new Date();
  const [tone, icon] = lapsed ? (["danger", TimerOff] as const) : styles[booking.status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {lapsed ? "Hold expired" : bookingStatusLabels[booking.status]}
    </StatusBadge>
  );
}
