import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface KpiCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  change: string;
  note: string;
}

export function KpiCard({ label, value, icon: Icon, change, note }: KpiCardProps) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent>
        <div className="flex items-start justify-between gap-3">
          <p className="text-muted-foreground text-sm font-medium">{label}</p>
          <span className="bg-primary-soft text-primary-soft-foreground grid size-9 place-items-center rounded-lg">
            <Icon className="size-[1.125rem]" />
          </span>
        </div>
        <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
        <p className="text-muted-foreground mt-1 text-xs">
          <span className="text-foreground font-semibold">{change}</span> {note}
        </p>
      </CardContent>
    </Card>
  );
}
