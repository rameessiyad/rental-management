"use client";

import type { DocumentPage, OrderStatus } from "@rental/shared";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { SectionCard } from "@/components/common/section-card";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Input } from "@/components/ui/input";
import { useApi } from "@/lib/use-api";
import { useDebounced } from "@/lib/use-debounced";

/** Chooses the rental order a dispatch or return is for. */
export function OrderPicker({
  title,
  path,
  statuses,
}: {
  title: string;
  path: string;
  statuses: OrderStatus[];
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  const query = new URLSearchParams({ pageSize: "100", search: term });
  const { data, error, reload } = useApi<DocumentPage<OrderStatus>>(`/rental-orders?${query}`);
  const orders = data?.items.filter((order) => statuses.includes(order.status)) ?? [];

  return (
    <PageContainer>
      <PageHeader title={title} />
      {!data ? (
        <LoadState error={error} onRetry={() => void reload()} />
      ) : (
        <SectionCard title="Rental order">
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              type="search"
              aria-label="Search rental orders"
              placeholder="Search by order number or customer"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <NativeSelect
              aria-label="Rental order"
              value=""
              onChange={(event) => router.push(`${path}?orderId=${event.target.value}` as Route)}
            >
              <option value="">Select an order ({orders.length})</option>
              {orders.map((order) => (
                <option key={order.id} value={order.id}>
                  {order.number} · {order.customerName}
                </option>
              ))}
            </NativeSelect>
          </div>
        </SectionCard>
      )}
    </PageContainer>
  );
}
