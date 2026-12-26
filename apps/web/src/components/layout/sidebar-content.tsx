"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo, LogoMark } from "@/components/brand/logo";
import { CompanySwitcher } from "@/components/layout/company-switcher";
import { SidebarLink, type SidebarVariantProps } from "@/components/layout/sidebar-link";
import { findNavItem, navigation, settingsItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

/** Brand and grouped navigation. Shared by the fixed sidebar and the mobile drawer. */
export function SidebarContent({ collapsed, onNavigate }: SidebarVariantProps) {
  const activeHref = findNavItem(usePathname())?.href;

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
          className="rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          {collapsed ? <LogoMark /> : <Logo />}
        </Link>
      </div>

      <div className="border-sidebar-line shrink-0 border-b px-3 py-2">
        <CompanySwitcher collapsed={collapsed} />
      </div>

      <nav
        aria-label="Main"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-5 pb-3"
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
    </div>
  );
}
