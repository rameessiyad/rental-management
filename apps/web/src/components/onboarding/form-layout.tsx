import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A titled group of fields: two columns where the form is wide enough, one otherwise. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="type-overline text-muted-foreground after:bg-border flex w-full items-center gap-3 after:h-px after:flex-1">
        {title}
      </legend>
      <div className="mt-4 grid items-start gap-x-4 gap-y-5 @lg:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/**
 * The footer of every step. The primary action is last in the markup: rightmost on wide
 * screens, on top when stacked.
 */
export function StepActions({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse gap-3 border-t pt-6 sm:flex-row sm:items-center sm:justify-between",
        "[&>:last-child]:sm:ml-auto [&>:last-child]:sm:min-w-48",
        className,
      )}
    >
      {children}
    </div>
  );
}
