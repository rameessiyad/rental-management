import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/** Visual placeholder; search is not implemented yet. */
export function GlobalSearch() {
  return (
    <div className="relative hidden w-full max-w-sm md:block">
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <Input
        type="search"
        readOnly
        aria-label="Global search (coming soon)"
        placeholder="Find equipment, rentals, customers"
        className="pl-9"
      />
    </div>
  );
}
