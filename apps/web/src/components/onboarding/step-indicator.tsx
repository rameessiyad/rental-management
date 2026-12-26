import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function StepIndicator({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol aria-label="Progress" className="mb-8 flex gap-2">
      {steps.map((label, index) => (
        <li key={label} aria-current={index === current ? "step" : undefined} className="flex-1">
          <span
            aria-hidden
            className={cn(
              "block h-1.5 rounded-full transition-colors",
              index <= current ? "bg-signal" : "bg-border",
            )}
          />
          <span
            className={cn(
              "mt-2 flex items-center gap-1 text-xs",
              index === current ? "text-foreground font-bold" : "text-muted-foreground",
            )}
          >
            {index < current && <Check aria-hidden className="size-3.5" />}
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}
