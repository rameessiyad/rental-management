import { APP_NAME } from "@rental/shared";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-lg shadow-xs",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" aria-hidden="true">
        <path
          d="M7 19V5h6a4.25 4.25 0 0 1 0 8.5H7m6.25 0L18 19"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[1.0625rem] font-semibold tracking-tight">{APP_NAME}</span>
    </span>
  );
}
