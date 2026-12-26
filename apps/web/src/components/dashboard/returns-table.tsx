import { CalendarClock, Clock, TriangleAlert } from "lucide-react";
import { SectionCard } from "@/components/common/section-card";
import { StatusBadge } from "@/components/common/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { upcomingReturns } from "@/lib/sample-data/dashboard";

const statuses = {
  overdue: { label: "Overdue", tone: "danger", icon: TriangleAlert },
  today: { label: "Due today", tone: "warning", icon: Clock },
  upcoming: { label: "Upcoming", tone: "info", icon: CalendarClock },
} as const;

export function ReturnsTable({ returns }: { returns: typeof upcomingReturns }) {
  return (
    <SectionCard title="Returns to follow up" description="Sample data, ordered by due date">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Equipment</TableHead>
            <TableHead className="hidden md:table-cell">Customer</TableHead>
            <TableHead className="hidden xl:table-cell">Branch</TableHead>
            <TableHead className="hidden sm:table-cell">Due</TableHead>
            <TableHead className="text-right">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {returns.map((item) => {
            const status = statuses[item.status];
            return (
              <TableRow key={item.id}>
                <TableCell className="whitespace-normal">
                  <span className="block font-medium">{item.equipment}</span>
                  <span className="text-muted-foreground font-mono text-xs">{item.id}</span>
                </TableCell>
                <TableCell className="hidden md:table-cell">{item.customer}</TableCell>
                <TableCell className="text-muted-foreground hidden xl:table-cell">
                  {item.branch}
                </TableCell>
                <TableCell className="text-muted-foreground hidden sm:table-cell">
                  {item.due}
                </TableCell>
                <TableCell className="text-right">
                  <StatusBadge tone={status.tone} icon={status.icon}>
                    {status.label}
                  </StatusBadge>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </SectionCard>
  );
}
