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
          "bg-signal text-signal-foreground grid place-items-center rounded-xl",
          compact ? "mb-3 size-10" : "mb-6 size-16",
        )}
      >
        <Icon className={compact ? "size-5" : "size-8"} strokeWidth={1.75} />
      </span>
      <p className={compact ? "text-sm font-bold" : "type-section text-xl"}>{title}</p>
      <p className={cn("text-muted-foreground max-w-md", compact ? "mt-1 text-xs" : "mt-3")}>
        {description}
      </p>
      {action && <div className="mt-7">{action}</div>}
    </div>
  );
}
