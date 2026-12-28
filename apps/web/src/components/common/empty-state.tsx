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
        compact ? "px-4 py-6" : "px-6 py-14",
        className,
      )}
    >
      <span
        className={cn(
          "bg-muted text-foreground grid place-items-center rounded-xl border",
          compact ? "mb-3 size-10" : "mb-4 size-12",
        )}
      >
        <Icon className={"size-5"} strokeWidth={1.75} />
      </span>
      <p className={compact ? "text-sm font-bold" : "type-section"}>{title}</p>
      <p
        className={cn(
          "text-muted-foreground max-w-md",
          compact ? "mt-1 text-xs" : "mt-1.5 text-sm",
        )}
      >
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
