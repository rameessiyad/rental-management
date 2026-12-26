"use client";

import { APP_NAME } from "@rental/shared";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { childPageLabels, findNavItem } from "@/config/navigation";

export function Breadcrumbs() {
  const pathname = usePathname();
  const section = findNavItem(pathname);
  const child = childPageLabels[pathname];
  const parents = child && section ? [section] : [];
  const current = child ?? section?.label ?? "Overview";

  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        <BreadcrumbItem className="hidden sm:inline-flex">{APP_NAME}</BreadcrumbItem>
        <BreadcrumbSeparator className="hidden sm:block" />
        {parents.map((parent) => (
          <Fragment key={parent.href}>
            <BreadcrumbItem className="hidden sm:inline-flex">
              <BreadcrumbLink asChild>
                <Link href={parent.href as Route}>{parent.label}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden sm:block" />
          </Fragment>
        ))}
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate font-semibold">{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
