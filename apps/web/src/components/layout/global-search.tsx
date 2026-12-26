import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/** Visual placeholder; search is not implemented yet. */
export function GlobalSearch() {
  return (
    <div className="relative hidden w-full max-w-xs md:block">
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <Input
        type="search"
        readOnly
        aria-label="Global search (coming soon)"
        placeholder="Search equipment, rentals…"
        className="bg-muted h-9 border-transparent pl-9 shadow-none"
      />
    </div>
  );
}
