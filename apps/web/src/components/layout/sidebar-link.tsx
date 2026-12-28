"use client";

import Link from "next/link";
import type { Route } from "next";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

export interface SidebarVariantProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SidebarLink({
  item,
  active,
  collapsed,
  onNavigate,
}: SidebarVariantProps & { item: NavItem; active: boolean }) {
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href as Route}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-9 items-center gap-3 rounded-md px-3 text-[0.8125rem] font-medium transition-colors duration-150 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
        active
          ? "bg-sidebar-accent text-sidebar-foreground font-semibold [&>svg]:text-brand-on-sidebar"
          : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {active && (
        <span
          aria-hidden
          className="bg-brand-on-sidebar absolute inset-y-2 left-0 w-[3px] rounded-r-full"
        />
      )}
      <Icon className="size-[1.0625rem] shrink-0" />
      <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {item.label}
      </TooltipContent>
    </Tooltip>
  );
}
