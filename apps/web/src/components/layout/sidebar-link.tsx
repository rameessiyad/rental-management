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
        "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
        active
          ? "bg-primary text-primary-foreground"
          : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon className="size-[1.125rem] shrink-0" />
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
