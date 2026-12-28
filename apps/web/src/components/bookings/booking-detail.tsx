"use client";

import { Permission, type BookingDetail, type DocumentDetail } from "@rental/shared";
import {
  Ban,
  CircleCheck,
  CircleCheckBig,
  ClipboardCheck,
  Clock,
  FileText,
  Pencil,
  TriangleAlert,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useSession } from "@/components/auth/session-provider";
import { BookingStatusBadge } from "@/components/bookings/booking-status";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { DetailList } from "@/components/common/detail-list";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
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
import { api } from "@/lib/api-client";
import { bookingStatusLabels, formatDateTime } from "@/lib/bookings";
import { formatMoney, periodLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";

type Action = "hold" | "confirm" | "cancel" | "complete";

const done: Record<Action, string> = {
  hold: "Booking is pending",
  confirm: "Booking confirmed",
  cancel: "Booking cancelled",
  complete: "Booking completed",
};

export function BookingProfile({ id }: { id: string }) {
  const { tenant } = useSession();
  const currency = useCurrency();
  const router = useRouter();
  const { data: booking, error, reload } = useApi<BookingDetail>(`/bookings/${id}`);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!booking) {
    return (
      <PageContainer>
        <PageHeader title="Booking" />
        <LoadState error={error} onRetry={() => void reload()} />
      </PageContainer>
    );
  }

  async function run(action: Action) {
    setPending(true);
    setFailure(null);
    const result = await api("POST", `/bookings/${id}/${action}`);
    if (result.success) toast.success(done[action]);
    else setFailure(result.error.message);
    await reload();
    setPending(false);
  }

  async function order() {
    setFailure(null);
    const result = await api<DocumentDetail>("POST", "/rental-orders", { bookingId: id });
    if (result.success) {
      toast.success(`${result.data.number} created`);
      router.push(`/rental-orders/${result.data.id}` as Route);
    } else {
      setFailure(result.error.message);
    }
  }

  const { status } = booking;
  const open = status === "DRAFT" || status === "PENDING" || status === "CONFIRMED";
  // Once ordered, changes go through the rental order.
  const canManage = tenant?.permissions.includes(Permission.BOOKING_MANAGE) && !booking.order;
  const canQuote =
    open && !booking.order && tenant?.permissions.includes(Permission.QUOTATION_MANAGE);
  const canOrder = open && !booking.order && tenant?.permissions.includes(Permission.ORDER_MANAGE);
  const started = new Date(booking.startAt) <= new Date();

  return (
    <PageContainer>
      <PageHeader
        title={booking.number}
        description={`${booking.customerName} · ${booking.branchName}`}
        actions={
          <>
            {canQuote && (
              <Button variant="outline" asChild>
                <Link href={`/quotations/new?bookingId=${id}` as Route}>
                  <FileText />
                  Create quotation
                </Link>
              </Button>
            )}
            {canOrder && (
              <Button
                variant="outline"
                onClick={() =>
                  setConfirmation({
                    title: `Create a rental order from ${booking.number}?`,
                    description:
                      "The booking is confirmed if it is not already, and is then managed through the order. To add a deposit, discounts or charges, create a quotation instead.",
                    action: "Create order",
                    run: order,
                  })
                }
              >
                <ClipboardCheck />
                Create rental order
              </Button>
            )}
            {canManage && open && (
              <>
                <Button variant="outline" asChild>
                  <Link href={`/bookings/${id}/edit` as Route}>
                    <Pencil />
                    Edit
                  </Link>
                </Button>
                {status !== "CONFIRMED" && (
                  <>
                    <Button variant="outline" disabled={pending} onClick={() => void run("hold")}>
                      <Clock />
                      {status === "PENDING" ? "Renew hold" : "Mark pending"}
                    </Button>
                    <Button disabled={pending} onClick={() => void run("confirm")}>
                      <CircleCheck />
                      Confirm
                    </Button>
                  </>
                )}
                {status === "CONFIRMED" && (
                  <Button
                    disabled={pending || !started}
                    title={started ? undefined : "The rental has not started yet"}
                    onClick={() =>
                      setConfirmation({
                        title: `Complete ${booking.number}?`,
                        description: "Its equipment is released. This cannot be undone.",
                        action: "Complete",
                        run: () => run("complete"),
                      })
                    }
                  >
                    <CircleCheckBig />
                    Complete
                  </Button>
                )}
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() =>
                    setConfirmation({
                      title: `Cancel ${booking.number}?`,
                      description:
                        "Its equipment is released immediately. A cancelled booking cannot be reopened.",
                      action: "Cancel booking",
                      run: () => run("cancel"),
                    })
                  }
                >
                  <Ban />
                  Cancel booking
                </Button>
              </>
            )}
          </>
        }
      />
      <BookingStatusBadge booking={booking} />
      {booking.order && (
        <FormAlert tone="success">
          Ordered as{" "}
          <Link
            className="font-bold underline"
            href={`/rental-orders/${booking.order.id}` as Route}
          >
            {booking.order.number}
          </Link>
          . Changes are made through the order.
        </FormAlert>
      )}
      {failure && <FormAlert tone="error">{failure}</FormAlert>}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <SectionCard title="Rental">
          <DetailList
            items={[
              ["Start", formatDateTime(booking.startAt)],
              ["Expected return", formatDateTime(booking.endAt)],
              ["Branch", booking.branchName],
              ["Created", `${formatDateTime(booking.createdAt)} by ${booking.createdBy}`],
              ...(status === "PENDING"
                ? ([
                    [
                      "Stock held until",
                      booking.holdExpiresAt
                        ? formatDateTime(booking.holdExpiresAt)
                        : "Nothing is held",
                    ],
                  ] as [string, string][])
                : []),
            ]}
          />
        </SectionCard>
        <SectionCard title="Customer">
          <DetailList
            items={[
              [
                "Name",
                <Link
                  key="customer"
                  className="hover:underline"
                  href={`/customers/${booking.customerId}` as Route}
                >
                  {booking.customerName}
                </Link>,
              ],
              ["Code", booking.customerCode],
              ["Phone", booking.customerPhone],
              ["Email", booking.customerEmail],
            ]}
          />
        </SectionCard>
      </div>

      <SectionCard title="Equipment">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead className="text-right">Quantity</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {booking.items.map((item) => (
              <TableRow key={item.equipmentId}>
                <TableCell className="whitespace-normal">
                  <p className="font-bold">{item.name}</p>
                  <p className="text-muted-foreground text-xs">
                    {item.code} · {item.categoryName}
                  </p>
                  {item.units.length > 0 && (
                    <p className="text-xs">
                      Units: {item.units.map((unit) => unit.assetNumber).join(", ")}
                    </p>
                  )}
                  {item.shortage && (
                    <p className="text-destructive flex items-center gap-1 text-xs font-bold">
                      <TriangleAlert aria-hidden className="size-3.5" />
                      Not enough stock now: {item.available} available. Edit the booking.
                    </p>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                <TableCell className="text-right">
                  {item.rate && item.ratePeriod
                    ? `${formatMoney(item.rate, currency)} ${periodLabels[item.ratePeriod].toLowerCase()}`
                    : "No rate"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(item.amount, currency)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="flex justify-between pt-4 font-bold">
          <span>Estimated total ({booking.totalItems} items)</span>
          <span className="tabular-nums">{formatMoney(booking.totalAmount, currency)}</span>
        </p>
      </SectionCard>

      <div className="grid items-start gap-6 xl:grid-cols-3">
        {(
          [
            ["Notes", booking.notes],
            ["Internal remarks", booking.internalRemarks],
          ] as const
        ).map(([title, value]) => (
          <SectionCard key={title} title={title}>
            <p className="text-sm break-words whitespace-pre-wrap">{value ?? "—"}</p>
          </SectionCard>
        ))}
        <SectionCard title="History">
          <ol className="space-y-2 text-sm">
            {booking.history.map((entry, index) => (
              <li key={index}>
                <span className="font-bold">{bookingStatusLabels[entry.to]}</span>
                <span className="text-muted-foreground block text-xs">
                  {formatDateTime(entry.at)} by {entry.by}
                </span>
              </li>
            ))}
          </ol>
        </SectionCard>
      </div>

      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </PageContainer>
  );
}
