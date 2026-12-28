import { ArrowRight, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  note,
  href,
  icon: Icon,
}: {
  label: string;
  value: number | undefined;
  note: ReactNode;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <Link
      href={href as Route}
      className="panel group hover:border-input focus-visible:outline-ring flex flex-col gap-3 p-4 transition-[border-color,box-shadow] hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-5"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-muted-foreground text-sm font-semibold">{label}</span>
        <span className="bg-muted group-hover:bg-signal group-hover:text-signal-foreground grid size-8 shrink-0 place-items-center rounded-md transition-colors">
          <Icon aria-hidden className="size-4" />
        </span>
      </span>
      {value === undefined ? (
        <Skeleton className="h-9 w-16" />
      ) : (
        <span className="type-figure text-4xl">{value.toLocaleString("en-US")}</span>
      )}
      <span className="text-muted-foreground text-xs">{note}</span>
    </Link>
  );
}

export function ViewAll({ href }: { href: string }) {
  return (
    <Link
      href={href as Route}
      className="text-muted-foreground hover:text-foreground focus-visible:outline-ring inline-flex items-center gap-1 rounded-sm text-sm font-semibold focus-visible:outline-2"
    >
      View all
      <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  );
}

/** A widget's list: loading, unavailable, empty or its rows. */
export function WidgetList<T>({
  rows,
  error,
  empty,
  children,
  className,
}: {
  rows: T[] | undefined;
  error?: string | null;
  empty: string;
  children: (row: T) => ReactNode;
  className?: string;
}) {
  if (error) return <p className="text-muted-foreground text-sm">{error}</p>;
  if (!rows) {
    return (
      <div role="status" className="space-y-2">
        <span className="sr-only">Loading</span>
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
    );
  }
  if (rows.length === 0) {
    return <p className="text-muted-foreground py-4 text-center text-sm">{empty}</p>;
  }
  return <ul className={cn("-my-2 divide-y", className)}>{rows.map(children)}</ul>;
}

/** One linked line of a widget list. */
export function WidgetRow({
  href,
  title,
  detail,
  aside,
}: {
  href: string;
  title: ReactNode;
  detail: ReactNode;
  aside: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href as Route}
        className="hover:bg-muted/60 focus-visible:outline-ring -mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 transition-colors focus-visible:outline-2"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{title}</span>
          <span className="text-muted-foreground block truncate text-xs">{detail}</span>
        </span>
        <span className="shrink-0 text-right text-sm">{aside}</span>
      </Link>
    </li>
  );
}
