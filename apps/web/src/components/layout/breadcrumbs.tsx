"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { findNavItem, findNavSection } from "@/config/navigation";

const actions: Record<string, string> = { new: "New", edit: "Edit", preview: "Preview" };

export function Breadcrumbs() {
  const pathname = usePathname();
  const item = findNavItem(pathname);
  const rest = item ? pathname.slice(item.href.length).split("/").filter(Boolean) : [];
  const leaf = rest.length ? (actions[rest.at(-1)!] ?? "Details") : null;
  const group = item && findNavSection(item.href)?.title;
  const current = leaf ?? item?.label ?? "Overview";

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {group && (
          <>
            <BreadcrumbItem className="hidden whitespace-nowrap xl:inline-flex">
              {group}
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden xl:block" />
          </>
        )}
        {leaf && item && (
          <>
            <BreadcrumbItem className="hidden whitespace-nowrap sm:inline-flex">
              <BreadcrumbLink asChild>
                <Link href={item.href as Route}>{item.label}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden sm:block" />
          </>
        )}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate font-semibold">{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
