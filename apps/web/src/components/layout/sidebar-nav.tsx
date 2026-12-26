"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { findNavItem, navigation, type NavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

interface SidebarNavProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

function SidebarLink({
  item,
  active,
  collapsed,
  onNavigate,
}: SidebarNavProps & { item: NavItem; active: boolean }) {
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href as Route}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors",
        active
          ? "bg-primary-soft text-primary-soft-foreground"
          : "text-sidebar-foreground hover:bg-accent hover:text-accent-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {active && (
        <span
          aria-hidden
          className="bg-primary absolute inset-y-2 -left-3 w-[3px] rounded-r-full"
        />
      )}
      <Icon className="size-[1.125rem] shrink-0" />
      <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

export function SidebarNav({ collapsed, onNavigate }: SidebarNavProps) {
  const activeHref = findNavItem(usePathname())?.href;

  return (
    <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {navigation.map((section) => (
        <div key={section.title}>
          <p
            className={cn(
              "type-overline text-muted-foreground mb-2 px-2.5",
              collapsed && "sr-only",
            )}
          >
            {section.title}
          </p>
          <ul className="space-y-1">
            {section.items.map((item) => (
              <li key={item.href}>
                <SidebarLink
                  item={item}
                  active={item.href === activeHref}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
