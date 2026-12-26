import { passwordRequirements } from "@rental/shared";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function PasswordChecklist({ value }: { value: string }) {
  const met = passwordRequirements.map((requirement) => requirement.test(value));
  const score = met.filter(Boolean).length;

  return (
    <div className="space-y-2">
      <div aria-hidden className="flex gap-1">
        {passwordRequirements.map((requirement, index) => (
          <span
            key={requirement.label}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              index >= score && "bg-border",
              index < score && (score === met.length ? "bg-success" : "bg-warning"),
            )}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {passwordRequirements.map((requirement, index) => (
          <li
            key={requirement.label}
            className={cn(
              "flex items-center gap-1",
              met[index] ? "text-success-soft-foreground font-bold" : "text-muted-foreground",
            )}
          >
            <Check aria-hidden className={cn("size-3.5", !met[index] && "opacity-30")} />
            {requirement.label}
            <span className="sr-only">{met[index] ? "(met)" : "(not met)"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
