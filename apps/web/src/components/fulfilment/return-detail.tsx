"use client";

import { Permission, type ReturnDetail } from "@rental/shared";
import { Eye } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useSession } from "@/components/auth/session-provider";
import { DetailList } from "@/components/common/detail-list";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { conditionLabels, InspectionForm } from "@/components/fulfilment/inspection-form";
import { MovementStatusBadge } from "@/components/fulfilment/movement-status";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime } from "@/lib/bookings";
import { useApi } from "@/lib/use-api";

export function ReturnProfile({ id }: { id: string }) {
  const { tenant } = useSession();
  const { data, error, reload } = useApi<ReturnDetail>(`/returns/${id}`);

  if (!data) {
    return (
      <PageContainer>
        <PageHeader title="Return" />
        <LoadState error={error} onRetry={() => void reload()} />
      </PageContainer>
    );
  }

  const canInspect =
    data.status === "RECEIVED" && tenant?.permissions.includes(Permission.RETURN_MANAGE);

  return (
    <PageContainer>
      <PageHeader
        title={data.number}
        description={`${data.customerName} · ${data.branchName}`}
        actions={
          <Button variant="outline" asChild>
            <Link href={`/returns/${id}/preview` as Route}>
              <Eye />
              Return note
            </Link>
          </Button>
        }
      />
      <MovementStatusBadge status={data.status} />

      <SectionCard title="Receipt">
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
            ["Returned", formatDateTime(data.date)],
            ["Received by", data.receivedBy],
            ["Returned by", data.returnedBy],
            ["Inspected by", data.inspectedBy],
            ["Inspected", data.inspectedAt && formatDateTime(data.inspectedAt)],
            ["Remarks", data.notes],
          ]}
        />
      </SectionCard>

      <SectionCard title="Equipment">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Dispatched</TableHead>
              <TableHead className="text-right">Earlier</TableHead>
              <TableHead className="text-right">This return</TableHead>
              <TableHead className="text-right">Outstanding</TableHead>
              <TableHead>Condition</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="whitespace-normal">
                  <p className="font-bold">{item.name}</p>
                  <p className="text-muted-foreground text-xs">{item.code}</p>
                </TableCell>
                <TableCell className="text-right tabular-nums">{item.dispatchedQuantity}</TableCell>
                <TableCell className="text-right tabular-nums">{item.previouslyReturned}</TableCell>
                <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                <TableCell className="text-right tabular-nums">{item.outstanding}</TableCell>
                <TableCell className="whitespace-normal">
                  {item.results.length === 0
                    ? "Awaiting inspection"
                    : item.results.map((result) => (
                        <p key={result.id}>
                          {[
                            result.unit?.assetNumber,
                            `${result.quantity} × ${conditionLabels[result.condition]}`,
                            result.remarks,
                            result.missingAccessories && `missing ${result.missingAccessories}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      ))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SectionCard>

      {canInspect && <InspectionForm record={data} onDone={() => void reload()} />}
    </PageContainer>
  );
}
