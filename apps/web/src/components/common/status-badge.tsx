import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const tones = {
  success: "bg-success-soft text-success-soft-foreground",
  warning: "bg-warning-soft text-warning-soft-foreground",
  danger: "bg-destructive-soft text-destructive-soft-foreground",
  info: "bg-primary-soft text-primary-soft-foreground",
  neutral: "bg-secondary text-secondary-foreground",
};

export type StatusTone = keyof typeof tones;

interface StatusBadgeProps {
  tone: StatusTone;
  icon: LucideIcon;
  children: ReactNode;
}

/** Status is always icon plus text, never colour alone. */
export function StatusBadge({ tone, icon: Icon, children }: StatusBadgeProps) {
  return (
    <Badge variant="outline" className={cn("h-6 border-transparent px-2.5", tones[tone])}>
      <Icon aria-hidden />
      {children}
    </Badge>
  );
}
