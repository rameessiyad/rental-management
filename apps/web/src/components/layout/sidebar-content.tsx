"use client";

import { Permission } from "@rental/shared";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/auth/session-provider";
import { Logo, LogoMark } from "@/components/brand/logo";
import { CompanySwitcher } from "@/components/layout/company-switcher";
import { SidebarLink, type SidebarVariantProps } from "@/components/layout/sidebar-link";
import { findNavItem, navigation } from "@/config/navigation";
import { useNavGroups } from "@/lib/use-nav-groups";
import { cn } from "@/lib/utils";

/** Brand and grouped navigation. Shared by the fixed sidebar and the mobile drawer. */
export function SidebarContent({ collapsed, onNavigate }: SidebarVariantProps) {
  const pathname = usePathname();
  const activeHref = findNavItem(pathname)?.href;
  const { tenant } = useSession();
  const groups = useNavGroups();
  // Hidden rather than shown as a dead end for roles that cannot see the team.
  const allowed = (href: string) =>
    href !== "/settings/staff" || tenant?.permissions.includes(Permission.MEMBER_READ);

  return (
    <div className="bg-sidebar text-sidebar-foreground flex h-full min-h-0 flex-col [--ring:var(--brand-on-sidebar)]">
      <div
        className={cn(
          "border-sidebar-line flex h-16 shrink-0 items-center border-b px-5",
          collapsed && "justify-center px-0",
        )}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          aria-label="Go to dashboard"
          className="focus-visible:outline-ring rounded-md focus-visible:outline-2"
        >
          {collapsed ? <LogoMark /> : <Logo />}
        </Link>
      </div>

      <div className="border-sidebar-line shrink-0 border-b px-3 py-2">
        <CompanySwitcher collapsed={collapsed} />
      </div>

      <nav
        aria-label="Main"
        className="min-h-0 flex-1 [scrollbar-color:var(--sidebar-line)_transparent] [scrollbar-width:thin] overflow-y-auto overscroll-contain px-3 py-3"
      >
        {navigation.map((section, index) => {
          // The icon rail has no headings to fold under, so it always shows everything.
          const open = collapsed || index === 0 || groups.isOpen(section.title);
          return (
            <div
              key={section.title}
              className={cn(
                index > 0 && (collapsed ? "border-sidebar-line mt-2 border-t pt-2" : "mt-4"),
              )}
            >
              {!collapsed && index > 0 && (
                <button
                  type="button"
                  onClick={() => groups.toggle(section.title)}
                  aria-expanded={open}
                  className="type-overline text-sidebar-muted hover:text-sidebar-foreground focus-visible:outline-ring mb-1 flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-1 transition-colors focus-visible:outline-2"
                >
                  {section.title}
                  <ChevronDown
                    aria-hidden
                    className={cn("size-3.5 transition-transform", !open && "-rotate-90")}
                  />
                </button>
              )}
              <div
                className={cn(
                  "grid transition-[grid-template-rows,visibility] duration-200 ease-out",
                  open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
                )}
              >
                <ul aria-label={section.title} className="min-h-0 space-y-0.5 overflow-hidden">
                  {section.items
                    .filter((item) => allowed(item.href))
                    .map((item) => (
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
            </div>
          );
        })}
      </nav>
    </div>
  );
}
