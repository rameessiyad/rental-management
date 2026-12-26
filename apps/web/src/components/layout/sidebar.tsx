import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

/** Desktop sidebar. Small screens use MobileNav instead. */
export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <aside
      className={cn(
        "bg-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col border-r transition-[width] duration-200 ease-out lg:flex",
        collapsed ? "w-[4.5rem]" : "w-64",
      )}
    >
      <div
        className={cn("flex h-16 items-center border-b px-5", collapsed && "justify-center px-0")}
      >
        {collapsed ? <LogoMark /> : <Logo />}
      </div>

      <SidebarNav collapsed={collapsed} />

      <div className="border-t p-3">
        <Button
          variant="ghost"
          onClick={onToggle}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          className={cn(
            "text-sidebar-foreground w-full justify-start gap-3",
            collapsed && "justify-center px-0",
          )}
        >
          <ToggleIcon className="size-[1.125rem]" />
          {!collapsed && "Collapse"}
        </Button>
      </div>
    </aside>
  );
}
