"use client";

import { CalendarClock, Clock, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { TablePagination } from "@/components/common/table-pagination";
import { StatusBadge } from "@/components/common/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ReturnStatus, upcomingReturns } from "@/lib/sample-data/dashboard";

type Returns = typeof upcomingReturns;

const statuses = {
  overdue: { label: "Overdue", tone: "danger", icon: TriangleAlert },
  today: { label: "Due today", tone: "warning", icon: Clock },
  upcoming: { label: "Upcoming", tone: "info", icon: CalendarClock },
} as const;

const filters: { value: ReturnStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "overdue", label: statuses.overdue.label },
  { value: "today", label: statuses.today.label },
  { value: "upcoming", label: statuses.upcoming.label },
];

const PAGE_SIZE = 4;

function Rows({ returns }: { returns: Returns }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Equipment</TableHead>
          <TableHead className="hidden md:table-cell">Customer</TableHead>
          <TableHead className="hidden 2xl:table-cell">Branch</TableHead>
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
                <span className="block font-bold">{item.equipment}</span>
                <span className="text-muted-foreground text-xs tracking-wide tabular-nums">
                  {item.id}
                </span>
              </TableCell>
              <TableCell className="hidden md:table-cell">{item.customer}</TableCell>
              <TableCell className="text-muted-foreground hidden 2xl:table-cell">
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
  );
}

function PagedRows({ returns }: { returns: Returns }) {
  const [page, setPage] = useState(1);
  const start = (page - 1) * PAGE_SIZE;

  return (
    <div className="space-y-4">
      <Rows returns={returns.slice(start, start + PAGE_SIZE)} />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={returns.length}
        onPageChange={setPage}
      />
    </div>
  );
}

export function ReturnsTable({ returns }: { returns: Returns }) {
  const matching = (value: ReturnStatus | "all") =>
    value === "all" ? returns : returns.filter((item) => item.status === value);

  return (
    <SectionCard
      id="returns"
      title="Return schedule"
      description="Sample data, ordered by due date"
    >
      <Tabs defaultValue="all" className="gap-4">
        <div className="overflow-x-auto border-b">
          <TabsList
            variant="line"
            aria-label="Filter returns"
            className="max-sm:w-full max-sm:gap-0"
          >
            {filters.map(({ value, label }) => (
              <TabsTrigger key={value} value={value} className="px-1 sm:px-3">
                {label}
                <span className="bg-secondary text-foreground rounded-sm px-1.5 text-xs tabular-nums max-sm:hidden">
                  {matching(value).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {filters.map(({ value }) => (
          <TabsContent key={value} value={value}>
            <PagedRows returns={matching(value)} />
          </TabsContent>
        ))}
      </Tabs>
    </SectionCard>
  );
}
