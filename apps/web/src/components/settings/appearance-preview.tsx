import { LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Built from the real components, so it reflects every change as it happens. */
export function AppearancePreview() {
  return (
    <div className="panel overflow-hidden">
      <p className="type-overline text-muted-foreground border-b px-4 py-3">Live preview</p>
      <div className="flex">
        <div aria-hidden className="bg-sidebar w-14 shrink-0 space-y-2 p-2">
          <div className="bg-primary size-10 rounded-md" />
          <div className="bg-sidebar-accent text-brand-on-sidebar relative grid size-10 place-items-center rounded-md">
            <span className="bg-brand-on-sidebar absolute inset-y-2 left-0 w-[3px] rounded-r-full" />
            <LayoutDashboard className="size-4" />
          </div>
          <div className="bg-sidebar-accent/50 size-10 rounded-md" />
        </div>
        <div className="min-w-0 flex-1 space-y-4 p-4">
          <Tabs defaultValue="one">
            <TabsList variant="line" aria-label="Preview tabs">
              <TabsTrigger value="one">Overview</TabsTrigger>
              <TabsTrigger value="two">Activity</TabsTrigger>
            </TabsList>
          </Tabs>
          <Input aria-label="Preview input" placeholder="Click to see the focus ring" />
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox defaultChecked />
            Selected option
          </label>
          <div className="flex flex-wrap gap-2">
            <Button size="sm">Primary</Button>
            <Button size="sm" variant="secondary">
              Secondary
            </Button>
            <Button size="sm" variant="outline">
              Outline
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
