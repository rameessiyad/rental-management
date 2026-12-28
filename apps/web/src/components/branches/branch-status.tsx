import { CircleCheck, CirclePause, Star } from "lucide-react";
import { StatusBadge } from "@/components/common/status-badge";

export function BranchStatusBadge({ active }: { active: boolean }) {
  return active ? (
    <StatusBadge tone="success" icon={CircleCheck}>
      Active
    </StatusBadge>
  ) : (
    <StatusBadge tone="neutral" icon={CirclePause}>
      Inactive
    </StatusBadge>
  );
}

export function DefaultBadge() {
  return (
    <StatusBadge tone="info" icon={Star}>
      Default
    </StatusBadge>
  );
}
