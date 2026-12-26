import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface OptionCardProps {
  name: string;
  value: string;
  checked: boolean;
  onSelect: (value: string) => void;
  children: ReactNode;
  className?: string;
}

/** A radio button drawn as a selectable card. */
export function OptionCard({
  name,
  value,
  checked,
  onSelect,
  children,
  className,
}: OptionCardProps) {
  return (
    <label
      className={cn(
        "bg-card hover:bg-accent has-focus-visible:outline-ring flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
        checked && "border-indicator ring-indicator ring-1",
        className,
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onSelect(value)}
        className="sr-only"
      />
      {children}
    </label>
  );
}
