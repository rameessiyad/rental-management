"use client";

import { SYSTEM_ROLES } from "@rental/shared";
import { Building, LogOut, Palette, Settings } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { logout, useSession } from "@/components/auth/session-provider";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.at(-1)! : "";
  return `${[...words[0]!][0] ?? ""}${[...last][0] ?? ""}`.toUpperCase();
}

export function UserMenu() {
  const { user, tenant } = useSession();

  async function signOut() {
    if (!(await logout())) toast.error("Couldn’t sign out. Check your connection and try again.");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="focus-visible:outline-ring cursor-pointer rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <Avatar className="size-9">
          <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
            {initialsOf(user.fullName)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          <span className="text-foreground block text-sm font-semibold">{user.fullName}</span>
          <span className="block truncate font-normal">{user.email}</span>
        </DropdownMenuLabel>
        {tenant && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>
              <span className="text-foreground block truncate text-sm font-semibold">
                {tenant.name}
              </span>
              <span className="block font-normal">
                {tenant.role ? SYSTEM_ROLES[tenant.role].name : "Member"}
              </span>
            </DropdownMenuLabel>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings/company">
            <Building />
            Company profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings/appearance">
            <Palette />
            Appearance
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
