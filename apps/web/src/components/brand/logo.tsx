import { APP_NAME } from "@rental/shared";
import { cn } from "@/lib/utils";

/** Two offset blocks: one item going out, one coming back. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "bg-signal text-signal-foreground grid size-9 shrink-0 place-items-center rounded-md",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-[68%]" fill="currentColor" aria-hidden="true">
        <path d="M3 4h13v7H3zM8 13h13v7H8z" />
      </svg>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-heading text-xl font-extrabold tracking-[-0.04em]">{APP_NAME}</span>
    </span>
  );
}
