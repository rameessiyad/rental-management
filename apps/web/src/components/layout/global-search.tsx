"use client";

import type { BookingPage, CustomerPage, DocumentPage, EquipmentSummary } from "@rental/shared";
import { CalendarCheck, ClipboardCheck, Search, Users, Boxes, FileText } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { navigation } from "@/config/navigation";
import { useApi } from "@/lib/use-api";
import { useDebounced } from "@/lib/use-debounced";
import { cn } from "@/lib/utils";

interface Result {
  group: string;
  href: string;
  title: string;
  detail?: string;
  icon: typeof Search;
}

const pages: Result[] = navigation.flatMap((section) =>
  section.items.map((item) => ({
    group: "Pages",
    href: item.href,
    title: item.label,
    detail: section.title,
    icon: item.icon,
  })),
);

/** Mounted only while the dialog is open, so it starts empty and fetches nothing before. */
function SearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const term = useDebounced(search.trim());
  const ready = term.length >= 2;
  const query = ready ? `?search=${encodeURIComponent(term)}&pageSize=4` : null;

  // A list the role cannot read simply contributes nothing.
  const customers = useApi<CustomerPage>(query && `/customers${query}`);
  const bookings = useApi<BookingPage>(query && `/bookings${query}`);
  const quotations = useApi<DocumentPage>(query && `/quotations${query}`);
  const orders = useApi<DocumentPage>(query && `/rental-orders${query}`);
  const equipment = useApi<EquipmentSummary[]>("/equipment");

  const needle = search.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(needle);
  const results: Result[] = [
    ...pages.filter((page) => matches(page.title)).slice(0, needle ? 5 : 8),
    ...(ready
      ? [
          ...(equipment.data ?? [])
            .filter((item) => matches(item.name) || matches(item.code))
            .slice(0, 4)
            .map((item) => ({
              group: "Equipment",
              href: `/equipment/${item.id}`,
              title: item.name,
              detail: item.code,
              icon: Boxes,
            })),
          ...(customers.data?.items ?? []).map((row) => ({
            group: "Customers",
            href: `/customers/${row.id}`,
            title: row.name,
            detail: row.code,
            icon: Users,
          })),
          ...(bookings.data?.items ?? []).map((row) => ({
            group: "Bookings",
            href: `/bookings/${row.id}`,
            title: row.number,
            detail: row.customerName,
            icon: CalendarCheck,
          })),
          ...(quotations.data?.items ?? []).map((row) => ({
            group: "Quotations",
            href: `/quotations/${row.id}`,
            title: row.number,
            detail: row.customerName,
            icon: FileText,
          })),
          ...(orders.data?.items ?? []).map((row) => ({
            group: "Rental orders",
            href: `/rental-orders/${row.id}`,
            title: row.number,
            detail: row.customerName,
            icon: ClipboardCheck,
          })),
        ]
      : []),
  ];
  const selected = Math.min(active, results.length - 1);

  function open(result: Result) {
    onClose();
    router.push(result.href as Route);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = (selected + step + results.length) % results.length;
      setActive(next);
      document.getElementById(`search-result-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && results[selected]) {
      event.preventDefault();
      open(results[selected]);
    }
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b pr-14 pl-4">
        <Search aria-hidden className="text-muted-foreground size-4 shrink-0" />
        <input
          role="combobox"
          aria-label="Search"
          aria-expanded
          aria-controls="search-results"
          aria-activedescendant={results.length ? `search-result-${selected}` : undefined}
          placeholder="Search pages, equipment, customers, bookings…"
          className="placeholder:text-muted-foreground h-13 min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <ul
        id="search-results"
        role="listbox"
        aria-label="Results"
        className="max-h-[55dvh] overflow-y-auto p-2"
      >
        {results.map((result, index) => (
          <li key={result.href} role="presentation">
            {result.group !== results[index - 1]?.group && (
              <p className="type-overline text-muted-foreground px-2 pt-2 pb-1">{result.group}</p>
            )}
            <button
              type="button"
              id={`search-result-${index}`}
              role="option"
              aria-selected={index === selected}
              tabIndex={-1}
              onClick={() => open(result)}
              onMouseMove={() => setActive(index)}
              className={cn(
                "flex w-full cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left text-sm",
                index === selected && "bg-accent",
              )}
            >
              <result.icon aria-hidden className="text-muted-foreground size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate font-medium">{result.title}</span>
              <span className="text-muted-foreground max-w-40 truncate text-xs">
                {result.detail}
              </span>
            </button>
          </li>
        ))}
        {results.length === 0 && (
          <li className="text-muted-foreground px-2 py-8 text-center text-sm">
            Nothing matches “{search.trim()}”.
          </li>
        )}
      </ul>
    </>
  );
}

export function GlobalSearch() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="border-input bg-card text-muted-foreground hover:bg-accent focus-visible:outline-ring hidden h-9 w-full max-w-xs cursor-pointer items-center gap-2 rounded-md border px-3 text-sm shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 md:flex"
      >
        <Search aria-hidden className="size-4 shrink-0" />
        <span className="flex-1 truncate text-left">Search…</span>
        <kbd className="bg-muted rounded-sm border px-1.5 font-sans text-[0.6875rem] font-semibold">
          Ctrl K
        </kbd>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Search"
        onClick={() => setOpen(true)}
      >
        <Search />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[12dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">
            Find pages and records in this company
          </DialogDescription>
          <SearchPanel onClose={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
