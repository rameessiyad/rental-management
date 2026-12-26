"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo, LogoMark } from "@/components/brand/logo";
import { SidebarLink, type SidebarVariantProps } from "@/components/layout/sidebar-link";
import { UserMenu } from "@/components/layout/user-menu";
import { findNavItem, navigation, settingsItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

/** Brand, grouped navigation and account. Shared by the fixed sidebar and the mobile drawer. */
export function SidebarContent({ collapsed, onNavigate }: SidebarVariantProps) {
  const activeHref = findNavItem(usePathname())?.href;

  return (
    <div className="bg-sidebar text-sidebar-foreground flex h-full min-h-0 flex-col [--ring:var(--primary)]">
      <div
        className={cn("flex h-16 shrink-0 items-center px-4", collapsed && "justify-center px-0")}
      >
        <Link
          href="/dashboard"
          onClick={onNavigate}
          aria-label="Go to dashboard"
          className="rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          {collapsed ? <LogoMark /> : <Logo />}
        </Link>
      </div>

      <nav
        aria-label="Main"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-2 pb-3"
      >
        <div className="space-y-6">
          {navigation.map((section) => (
            <div key={section.title}>
              {collapsed ? (
                <div aria-hidden className="border-sidebar-line mx-2 mb-2 border-t" />
              ) : (
                <p className="type-overline text-sidebar-muted mb-2 px-3">{section.title}</p>
              )}
              <ul aria-label={section.title} className="space-y-1">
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
        </div>

        <div className="mt-auto pt-6">
          <SidebarLink
            item={settingsItem}
            active={settingsItem.href === activeHref}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        </div>
      </nav>

      <div className="border-sidebar-line shrink-0 border-t p-3">
        <UserMenu collapsed={collapsed} onNavigate={onNavigate} />
      </div>
    </div>
  );
}
