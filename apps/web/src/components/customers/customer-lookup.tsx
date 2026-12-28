"use client";

import type { CustomerSummary } from "@rental/shared";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { customerTypeLabels } from "@/lib/customers";
import { useApi } from "@/lib/use-api";
import { useDebounced } from "@/lib/use-debounced";

interface CustomerLookupProps {
  id: string;
  onSelect: (customer: CustomerSummary) => void;
  /** Needs permission to manage customers; new rental documents should leave this off. */
  includeInactive?: boolean;
}

/** Find a customer by name, code, phone or email. For quotations, bookings and invoices. */
export function CustomerLookup({ id, onSelect, includeInactive }: CustomerLookupProps) {
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  const query = new URLSearchParams({ search: term });
  if (includeInactive) query.set("includeInactive", "true");
  const { data, error } = useApi<CustomerSummary[]>(`/customers/lookup?${query}`);

  return (
    <div className="space-y-2">
      <Input
        id={id}
        type="search"
        aria-label="Find a customer"
        placeholder="Name, code, phone or email"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {error && <p className="text-destructive text-xs font-bold">{error}</p>}
      {data && (
        <ul className="max-h-64 overflow-y-auto rounded-md border">
          {data.map((customer) => (
            <li key={customer.id} className="border-b last:border-0">
              <button
                type="button"
                className="hover:bg-accent focus-visible:outline-ring w-full px-3 py-2 text-left focus-visible:outline-2"
                onClick={() => onSelect(customer)}
              >
                <span className="block text-sm font-bold">
                  {customer.name}
                  {!customer.isActive && " (inactive)"}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {[
                    customer.code,
                    customerTypeLabels[customer.type],
                    customer.phone,
                    customer.email,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            </li>
          ))}
          {data.length === 0 && (
            <li className="text-muted-foreground px-3 py-2 text-sm">No customers found</li>
          )}
        </ul>
      )}
    </div>
  );
}
