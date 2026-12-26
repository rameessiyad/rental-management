"use client";

import { SYSTEM_ROLES, type SessionContext } from "@rental/shared";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

/** The active company. Becomes a switcher only for people who belong to several. */
export function CompanySwitcher({ collapsed }: { collapsed?: boolean }) {
  const { tenant, tenants } = useSession();
  const [switching, setSwitching] = useState(false);
  if (!tenant) return null;

  async function switchTo(tenantId: string) {
    setSwitching(true);
    const result = await api<SessionContext>("POST", "/tenants/switch", { tenantId });
    if (result.success) {
      window.location.assign("/dashboard");
    } else {
      setSwitching(false);
      toast.error(result.error.message);
    }
  }

  const several = tenants.length > 1;
  const summary = (
    <>
      <span
        aria-hidden
        className="bg-sidebar-accent grid size-9 shrink-0 place-items-center rounded-md text-sm font-extrabold uppercase"
      >
        {tenant.name.slice(0, 1)}
      </span>
      <span className={cn("min-w-0 flex-1 text-left", collapsed && "sr-only")}>
        <span className="block truncate text-sm font-bold" title={tenant.name}>
          {tenant.name}
        </span>
        <span className="text-sidebar-muted block text-xs">
          {tenant.role ? SYSTEM_ROLES[tenant.role].name : "Member"}
        </span>
      </span>
    </>
  );
  const boxClass = cn(
    "flex w-full items-center gap-2.5 rounded-md p-1.5",
    collapsed && "justify-center",
  );

  if (!several) return <div className={boxClass}>{summary}</div>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Company: ${tenant.name}. Switch company`}
        disabled={switching}
        className={cn(
          boxClass,
          "hover:bg-sidebar-accent focus-visible:outline-ring cursor-pointer outline-none focus-visible:outline-2 disabled:opacity-60",
        )}
      >
        {summary}
        {!collapsed && (
          <ChevronsUpDown aria-hidden className="text-sidebar-muted size-4 shrink-0" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Your companies</DropdownMenuLabel>
        {tenants.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onSelect={() => {
              if (item.id !== tenant.id) void switchTo(item.id);
            }}
          >
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            {item.id === tenant.id && <Check aria-label="Current" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={"/onboarding/workspace" as Route}>
            <Plus />
            New company
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
