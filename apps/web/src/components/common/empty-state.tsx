import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  size?: "default" | "compact";
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  size = "default",
  className,
}: EmptyStateProps) {
  const compact = size === "compact";

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "px-4 py-6" : "px-6 py-20",
        className,
      )}
    >
      <span
        className={cn(
          "bg-primary-soft text-primary-soft-foreground grid place-items-center rounded-xl",
          compact ? "mb-3 size-10" : "mb-5 size-14",
        )}
      >
        <Icon className={compact ? "size-5" : "size-7"} />
      </span>
      <p className={compact ? "text-sm font-medium" : "type-section"}>{title}</p>
      <p className={cn("text-muted-foreground mt-1 max-w-sm", compact ? "text-xs" : "text-sm")}>
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
