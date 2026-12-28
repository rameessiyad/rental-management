import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { GlobalSearch } from "@/components/layout/global-search";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NotificationsMenu } from "@/components/layout/notifications-menu";
import { UserMenu } from "@/components/layout/user-menu";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface HeaderProps {
  collapsed: boolean;
  onToggleSidebar: () => void;
}

export function Header({ collapsed, onToggleSidebar }: HeaderProps) {
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <header className="bg-background/90 sticky top-0 z-30 flex h-16 items-center gap-2 border-b px-4 backdrop-blur-md sm:px-6">
      <MobileNav />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="-ml-2 hidden lg:inline-flex"
            onClick={onToggleSidebar}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
          >
            <ToggleIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{toggleLabel}</TooltipContent>
      </Tooltip>
      <Breadcrumbs />
      <div className="ml-auto flex flex-1 items-center justify-end gap-1 sm:gap-1.5">
        <GlobalSearch />
        <ThemeToggle />
        <NotificationsMenu />
        <div aria-hidden className="bg-border mx-2 h-6 w-px" />
        <UserMenu />
      </div>
    </header>
  );
}
