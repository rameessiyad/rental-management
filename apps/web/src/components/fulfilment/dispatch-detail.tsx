"use client";

import { Permission, type DispatchDetail } from "@rental/shared";
import { Eye } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { DetailList } from "@/components/common/detail-list";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { MovementStatusBadge } from "@/components/fulfilment/movement-status";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/api-client";
import { formatDateTime } from "@/lib/bookings";
import { useApi } from "@/lib/use-api";

export function DispatchProfile({ id }: { id: string }) {
  const { tenant } = useSession();
  const { data, error, reload } = useApi<DispatchDetail>(`/dispatches/${id}`);
  const [receiver, setReceiver] = useState("");

  if (!data) {
    return (
      <PageContainer>
        <PageHeader title="Dispatch" />
        <LoadState error={error} onRetry={() => void reload()} />
      </PageContainer>
    );
  }

  async function acknowledge() {
    const result = await api("POST", `/dispatches/${id}/acknowledge`, {
      receivedBy: receiver || data?.receivedBy,
    });
    if (result.success) toast.success("Receipt acknowledged");
    else toast.error(result.error.message);
    await reload();
  }

  const canAcknowledge =
    data.status === "DISPATCHED" && tenant?.permissions.includes(Permission.DISPATCH_MANAGE);

  return (
    <PageContainer>
      <PageHeader
        title={data.number}
        description={`${data.customerName} · ${data.branchName}`}
        actions={
          <Button variant="outline" asChild>
            <Link href={`/dispatches/${id}/preview` as Route}>
              <Eye />
              Delivery note
            </Link>
          </Button>
        }
      />
      <MovementStatusBadge status={data.status} />

      <SectionCard title="Hand-over">
        <DetailList
          items={[
            [
              "Rental order",
              <Link
                key="order"
                className="hover:underline"
                href={`/rental-orders/${data.orderId}` as Route}
              >
                {data.orderNumber}
              </Link>,
            ],
            ["Dispatched", formatDateTime(data.date)],
            ["Prepared by", data.preparedBy],
            ["Dispatched by", data.dispatchedBy],
            ["Received by", data.receivedBy],
            ["Acknowledged", data.acknowledgedAt && formatDateTime(data.acknowledgedAt)],
            ["Delivery instructions", data.deliveryInstructions],
            ["Notes", data.notes],
            ["Internal remarks", data.internalRemarks],
          ]}
        />
        {canAcknowledge && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t pt-4">
            <Input
              aria-label="Name of the person who received it"
              placeholder={data.receivedBy ?? "Customer’s name"}
              className="max-w-xs"
              value={receiver}
              onChange={(event) => setReceiver(event.target.value)}
            />
            <Button disabled={!receiver && !data.receivedBy} onClick={() => void acknowledge()}>
              Record acknowledgement
            </Button>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Equipment">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Quantity</TableHead>
              <TableHead>Condition</TableHead>
              <TableHead>Accessories</TableHead>
              <TableHead>Remarks</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((item) => (
              <TableRow key={item.equipmentId}>
                <TableCell className="whitespace-normal">
                  <p className="font-bold">{item.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {[item.code, ...item.units.map((unit) => unit.assetNumber)].join(" · ")}
                  </p>
                </TableCell>
                <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                <TableCell>{item.condition}</TableCell>
                <TableCell>{item.accessories ?? "—"}</TableCell>
                <TableCell>{item.remarks ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SectionCard>
    </PageContainer>
  );
}
