import { CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  error: { icon: CircleAlert, style: "bg-destructive-soft text-destructive-soft-foreground" },
  success: { icon: CircleCheck, style: "bg-success-soft text-success-soft-foreground" },
  info: { icon: Info, style: "bg-secondary text-secondary-foreground" },
};

export function FormAlert({ tone, children }: { tone: keyof typeof tones; children: ReactNode }) {
  const { icon: Icon, style } = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-md p-3 text-sm", style)}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
