import { SidebarContent } from "@/components/layout/sidebar-content";
import { cn } from "@/lib/utils";

/** Fixed desktop sidebar. Small screens use MobileNav instead. */
export function Sidebar({ collapsed }: { collapsed: boolean }) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-200 ease-out lg:block",
        collapsed ? "w-[4.5rem]" : "w-60",
      )}
    >
      <SidebarContent collapsed={collapsed} />
    </aside>
  );
}
