"use client";

import { Permission, type DocumentDetail } from "@rental/shared";
import {
  ArrowRightLeft,
  Ban,
  CircleCheck,
  CircleX,
  Eye,
  PackageCheck,
  PackageOpen,
  Pencil,
  Send,
  TriangleAlert,
  Truck,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { DetailList } from "@/components/common/detail-list";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { DocumentStatusBadge } from "@/components/documents/document-status";
import { PricingSummary } from "@/components/documents/pricing-summary";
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
import { formatDateTime } from "@/lib/bookings";
import { documentKinds, documentStatusLabels, type DocumentKind } from "@/lib/documents";
import { formatDate } from "@/lib/intl";
import { formatMoney, periodLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useCurrency } from "@/lib/use-currency";

export function DocumentProfile({ kind, id }: { kind: DocumentKind; id: string }) {
  const { tenant } = useSession();
  const router = useRouter();
  const currency = useCurrency();
  const meta = documentKinds[kind];
  const { data: doc, error, reload } = useApi<DocumentDetail>(`${meta.path}/${id}`);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!doc) {
    return (
      <PageContainer>
        <PageHeader title={meta.one} />
        <LoadState error={error} onRetry={() => void reload()} />
      </PageContainer>
    );
  }

  async function run(action: string, message: string) {
    setPending(true);
    setFailure(null);
    const result = await api<DocumentDetail>("POST", `${meta.path}/${id}/${action}`);
    if (result.success) {
      toast.success(message);
      // Converting answers with the new order.
      if (action === "convert") router.push(`/rental-orders/${result.data.id}` as Route);
    } else {
      setFailure(result.error.message);
    }
    await reload();
    setPending(false);
  }

  const has = (permission: Permission) => !!tenant?.permissions.includes(permission);
  const quoting = kind === "quotation";
  const manage = quoting && has(Permission.QUOTATION_MANAGE);
  const approve = quoting && has(Permission.QUOTATION_APPROVE);
  const { status } = doc;
  const cancellable =
    !quoting &&
    (status === "CONFIRMED" || status === "READY_FOR_DISPATCH") &&
    has(Permission.ORDER_MANAGE);

  // Quantities still to hand over, and still with the customer.
  const live = !quoting && status !== "CANCELLED" && status !== "COMPLETED";
  const toDispatch = live && doc.items.some((item) => item.quantity > (item.dispatched ?? 0));
  const toReturn =
    !quoting && doc.items.some((item) => (item.dispatched ?? 0) > (item.returned ?? 0));
  const started = !quoting && doc.items.some((item) => (item.dispatched ?? 0) > 0);

  const actions = (
    <>
      {status === "CONFIRMED" && !quoting && has(Permission.DISPATCH_MANAGE) && (
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => void run("ready", "Marked ready")}
        >
          <PackageCheck />
          Ready for dispatch
        </Button>
      )}
      {toDispatch && has(Permission.DISPATCH_MANAGE) && (
        <Button asChild>
          <Link href={`/dispatches/new?orderId=${id}` as Route}>
            <Truck />
            Dispatch
          </Link>
        </Button>
      )}
      {toReturn && has(Permission.RETURN_MANAGE) && (
        <Button asChild>
          <Link href={`/returns/new?orderId=${id}` as Route}>
            <PackageOpen />
            Receive return
          </Link>
        </Button>
      )}
      {live && started && !toReturn && toDispatch && has(Permission.ORDER_MANAGE) && (
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() =>
            setConfirmation({
              title: `Close ${doc.number}?`,
              description:
                "The items not yet dispatched will never be. The order is completed and their reservation released.",
              action: "Close order",
              run: () => run("complete", "Order completed"),
            })
          }
        >
          <CircleCheck />
          Close order
        </Button>
      )}
      <Button variant="outline" asChild>
        <Link href={`${meta.path}/${id}/preview` as Route}>
          <Eye />
          Preview PDF
        </Link>
      </Button>
      {manage && status === "DRAFT" && (
        <>
          <Button variant="outline" asChild>
            <Link href={`/quotations/${id}/edit` as Route}>
              <Pencil />
              Edit
            </Link>
          </Button>
          <Button
            disabled={pending}
            onClick={() =>
              setConfirmation({
                title: `Mark ${doc.number} as sent?`,
                description:
                  "No email is sent from here: give the customer the PDF. A sent quotation can no longer be edited.",
                action: "Mark as sent",
                run: () => run("send", "Marked as sent"),
              })
            }
          >
            <Send />
            Mark as sent
          </Button>
        </>
      )}
      {approve && status === "SENT" && (
        <Button disabled={pending} onClick={() => void run("accept", "Quotation accepted")}>
          <CircleCheck />
          Accept
        </Button>
      )}
      {approve && status === "ACCEPTED" && has(Permission.ORDER_MANAGE) && (
        <Button
          disabled={pending}
          onClick={() =>
            setConfirmation({
              title: `Convert ${doc.number} to a rental order?`,
              description:
                "Availability is checked again and the equipment is reserved for this order.",
              action: "Convert",
              run: () => run("convert", "Rental order created"),
            })
          }
        >
          <ArrowRightLeft />
          Convert to order
        </Button>
      )}
      {approve && (status === "SENT" || status === "ACCEPTED") && (
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() =>
            setConfirmation({
              title: `Reject ${doc.number}?`,
              description: "It stays on record and cannot be reopened.",
              action: "Reject",
              run: () => run("reject", "Quotation rejected"),
            })
          }
        >
          <CircleX />
          Reject
        </Button>
      )}
      {cancellable && (
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() =>
            setConfirmation({
              title: `Cancel ${doc.number}?`,
              description:
                "Its booking is cancelled too and the equipment released. This cannot be undone.",
              action: "Cancel order",
              run: () => run("cancel", "Order cancelled"),
            })
          }
        >
          <Ban />
          Cancel order
        </Button>
      )}
    </>
  );

  const link = (path: string, target: { id: string; number: string }) => (
    <Link key={target.id} className="hover:underline" href={`${path}/${target.id}` as Route}>
      {target.number}
    </Link>
  );

  return (
    <PageContainer>
      <PageHeader
        title={doc.number}
        description={`${doc.customerName} · ${doc.branchName}`}
        actions={actions}
      />
      <DocumentStatusBadge status={doc.status} />
      {failure && <FormAlert tone="error">{failure}</FormAlert>}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <SectionCard title={meta.one}>
          <DetailList
            items={[
              ["Rental from", formatDateTime(doc.startAt)],
              ["Return by", formatDateTime(doc.endAt)],
              ...(doc.validUntil
                ? ([
                    ["Quotation date", formatDate(doc.quotationDate!)],
                    ["Valid until", formatDate(doc.validUntil)],
                  ] as [string, string][])
                : []),
              ["Created", `${formatDateTime(doc.createdAt)} by ${doc.createdBy}`],
              ["Booking", doc.booking && link("/bookings", doc.booking)],
              [
                quoting ? "Rental order" : "Quotation",
                quoting
                  ? doc.order && link("/rental-orders", doc.order)
                  : doc.quotation && link("/quotations", doc.quotation),
              ],
            ]}
          />
        </SectionCard>
        <SectionCard title="Customer">
          <DetailList
            items={[
              ["Name", link("/customers", { id: doc.customerId, number: doc.customerName })],
              ["Code", doc.customerCode],
              ["Phone", doc.customerPhone],
              ["Email", doc.customerEmail],
            ]}
          />
        </SectionCard>
      </div>

      <SectionCard title="Equipment and pricing">
        <div className="space-y-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                {!quoting && (
                  <>
                    <TableHead className="text-right">Dispatched</TableHead>
                    <TableHead className="text-right">Returned</TableHead>
                  </>
                )}
                <TableHead>Duration</TableHead>
                <TableHead className="text-right">Rate</TableHead>
                <TableHead className="text-right">Discount</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {doc.items.map((item) => (
                <TableRow key={item.equipmentId}>
                  <TableCell className="whitespace-normal">
                    <p className="font-bold">{item.name}</p>
                    <p className="text-muted-foreground text-xs">{item.code}</p>
                    {item.available !== null && item.quantity > item.available && (
                      <p className="text-destructive flex items-center gap-1 text-xs font-bold">
                        <TriangleAlert aria-hidden className="size-3.5" />
                        Only {item.available} available for this period
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                  {!quoting && (
                    <>
                      <TableCell className="text-right tabular-nums">{item.dispatched}</TableCell>
                      <TableCell className="text-right tabular-nums">{item.returned}</TableCell>
                    </>
                  )}
                  <TableCell>
                    {item.rateUnits} × {periodLabels[item.ratePeriod].toLowerCase()}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(item.rate, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(item.discount, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(item.amount, currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {doc.charges.length > 0 && (
            <p className="text-muted-foreground text-sm">
              Charges:{" "}
              {doc.charges
                .map((charge) => `${charge.label} ${formatMoney(charge.amount, currency)}`)
                .join(", ")}
            </p>
          )}
          <PricingSummary totals={doc} currency={currency} />
        </div>
      </SectionCard>

      {!quoting && (
        <SectionCard title="Dispatches and returns">
          <DetailList
            items={(
              [
                ["Delivery notes", "/dispatches", doc.dispatches],
                ["Return notes", "/returns", doc.returns],
              ] as const
            ).map(([title, path, list]) => [
              title,
              list?.length ? (
                <span className="flex flex-wrap gap-3">
                  {list.map((entry) => link(path, entry))}
                </span>
              ) : null,
            ])}
          />
        </SectionCard>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-3">
        {(
          [
            ["Terms and conditions", doc.terms],
            ["Notes", doc.notes],
          ] as const
        ).map(([title, value]) => (
          <SectionCard key={title} title={title}>
            <p className="text-sm break-words whitespace-pre-wrap">{value ?? "—"}</p>
          </SectionCard>
        ))}
        <SectionCard title="History">
          <ol className="space-y-2 text-sm">
            {doc.history.map((entry, index) => (
              <li key={index}>
                <span className="font-bold">{documentStatusLabels[entry.to]}</span>
                <span className="text-muted-foreground block text-xs">
                  {formatDateTime(entry.at)} by {entry.by ?? "the system"}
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
