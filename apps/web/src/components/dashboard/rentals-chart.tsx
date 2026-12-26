"use client";

import { ChartColumn, Table2 } from "lucide-react";
import { useState } from "react";
import { SectionCard } from "@/components/common/section-card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface Point {
  month: string;
  value: number;
}

const TICK_STEP = 100;

const RANGES = [
  { value: "12", label: "Last 12 months" },
  { value: "6", label: "Last 6 months" },
];

function ColumnChart({ data }: { data: Point[] }) {
  const max = Math.ceil(Math.max(...data.map((point) => point.value)) / TICK_STEP) * TICK_STEP;
  const ticks = Array.from({ length: max / TICK_STEP + 1 }, (_, index) => index * TICK_STEP);

  return (
    <div className="flex gap-3 pt-5">
      <div aria-hidden className="text-muted-foreground relative h-60 w-7 text-xs tabular-nums">
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute right-0 translate-y-1/2 leading-none"
            style={{ bottom: `${(tick / max) * 100}%` }}
          >
            {tick}
          </span>
        ))}
      </div>

      <div className="min-w-0 flex-1">
        <div className="relative h-60">
          {ticks.map((tick) => (
            <div
              key={tick}
              aria-hidden
              className="border-chart-grid absolute inset-x-0 border-t"
              style={{ bottom: `${(tick / max) * 100}%` }}
            />
          ))}
          <ul className="absolute inset-0 flex items-end">
            {data.map((point, index) => (
              <li
                key={point.month}
                tabIndex={0}
                aria-label={`${point.month}: ${point.value} rentals`}
                className="group relative flex h-full flex-1 items-end justify-center outline-none"
              >
                <div
                  className={cn(
                    "group-focus-visible:ring-ring relative w-[72%] max-w-12 transition-opacity group-hover:opacity-75 group-focus-visible:ring-2",
                    // The current month is the one emphasised column.
                    index === data.length - 1
                      ? "bg-signal border-signal-foreground dark:border-signal border-2 border-b-0"
                      : "bg-chart-mark",
                  )}
                  style={{ height: `${(point.value / max) * 100}%` }}
                >
                  {/* Only the latest month is labelled directly. */}
                  {index === data.length - 1 && (
                    <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-extrabold group-hover:invisible group-focus-visible:invisible">
                      {point.value}
                    </span>
                  )}
                  <span
                    role="presentation"
                    className={cn(
                      "bg-foreground text-background pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-md px-2.5 py-1.5 text-xs whitespace-nowrap opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                      index < 2
                        ? "left-0"
                        : index > data.length - 3
                          ? "right-0"
                          : "left-1/2 -translate-x-1/2",
                    )}
                  >
                    <strong className="font-semibold">{point.value}</strong>{" "}
                    <span className="opacity-75">rentals · {point.month}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden className="text-muted-foreground mt-2 flex text-xs">
          {data.map((point, index) => (
            <span
              key={point.month}
              // Every other label is hidden on narrow screens to avoid collisions.
              className={cn("flex-1 text-center", index % 2 === 0 && "max-sm:invisible")}
            >
              {point.month}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function DataTable({ data }: { data: Point[] }) {
  return (
    <div className="max-h-[17.5rem] overflow-y-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Month</TableHead>
            <TableHead className="text-right">Rentals</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((point) => (
            <TableRow key={point.month}>
              <TableCell>{point.month}</TableCell>
              <TableCell className="text-right tabular-nums">{point.value}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function RentalsChart({ data, className }: { data: Point[]; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  const [range, setRange] = useState("12");
  const visible = data.slice(-Number(range));
  const Icon = asTable ? ChartColumn : Table2;

  return (
    <SectionCard
      title="Active rentals by month"
      description="Sample data"
      className={className}
      action={
        <div className="flex items-center gap-2">
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger size="sm" aria-label="Chart range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              {RANGES.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => setAsTable((value) => !value)}>
            <Icon />
            {asTable ? "Chart" : "Table"}
          </Button>
        </div>
      }
    >
      {asTable ? <DataTable data={visible} /> : <ColumnChart data={visible} />}
    </SectionCard>
  );
}
