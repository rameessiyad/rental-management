"use client";

import { ChevronsUpDown, LogOut, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import type { SidebarVariantProps } from "@/components/layout/sidebar-link";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

// Placeholder identity until authentication is implemented.
const user = { name: "Demo User", email: "demo@example.com", initials: "DU" };

export function UserMenu({ collapsed, onNavigate }: SidebarVariantProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className={cn(
          "hover:bg-sidebar-accent flex w-full cursor-pointer items-center gap-3 rounded-md p-1.5 text-left transition-colors outline-none focus-visible:outline-2 focus-visible:outline-ring",
          collapsed && "justify-center",
        )}
      >
        <Avatar className="size-8 rounded-md after:rounded-md">
          <AvatarFallback className="bg-sidebar-accent text-sidebar-foreground rounded-md text-xs font-bold">
            {user.initials}
          </AvatarFallback>
        </Avatar>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="text-sidebar-muted block truncate text-xs">{user.email}</span>
            </span>
            <ChevronsUpDown className="text-sidebar-muted size-4 shrink-0" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel>
          <span className="text-foreground block text-sm font-semibold">{user.name}</span>
          <span className="block font-normal">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>
          <UserRound />
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings" onClick={onNavigate}>
            <Settings />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/login">
            <LogOut />
            Back to sign in
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
