import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  success: "bg-success-soft text-success-soft-foreground",
  warning: "bg-warning-soft text-warning-soft-foreground",
  danger: "bg-destructive-soft text-destructive-soft-foreground",
  info: "bg-secondary text-secondary-foreground",
  neutral: "bg-secondary text-secondary-foreground",
};

export type StatusTone = keyof typeof tones;

interface StatusBadgeProps {
  tone: StatusTone;
  icon: LucideIcon;
  children: ReactNode;
}

/** A square status tag. Status is always icon plus text, never colour alone. */
export function StatusBadge({ tone, icon: Icon, children }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md border border-current/15 px-2.5 text-xs font-bold whitespace-nowrap",
        tones[tone],
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {children}
    </span>
  );
}
