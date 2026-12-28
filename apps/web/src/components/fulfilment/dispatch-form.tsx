"use client";

import { dispatchSchema, type DispatchDetail, type Fulfilment } from "@rental/shared";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { OrderPicker } from "@/components/fulfilment/order-picker";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { formatPeriod, fromDateTimeInput, toDateTimeInput } from "@/lib/bookings";
import { useApi } from "@/lib/use-api";

interface Line {
  quantity: string;
  unitIds: string[];
  condition: string;
  accessories: string;
  remarks: string;
  verified: boolean;
}

const blank: Line = {
  quantity: "",
  unitIds: [],
  condition: "Good",
  accessories: "",
  remarks: "",
  verified: false,
};

function Form({ order }: { order: Fulfilment }) {
  const router = useRouter();
  const { user } = useSession();
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [info, setInfo] = useState(() => ({
    dispatchedAt: toDateTimeInput(new Date().toISOString()),
    dispatchedBy: user?.fullName ?? "",
    receivedBy: "",
    deliveryInstructions: "",
    notes: "",
    internalRemarks: "",
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const pending = order.items.filter((item) => item.toDispatch > 0);
  const lineOf = (id: string) => lines[id] ?? blank;
  const update = (id: string, change: Partial<Line>) =>
    setLines((current) => ({ ...current, [id]: { ...(current[id] ?? blank), ...change } }));
  // For serialized equipment the quantity is the number of units ticked.
  const quantityOf = (item: Fulfilment["items"][number]) =>
    item.trackingType === "SERIALIZED"
      ? lineOf(item.equipmentId).unitIds.length
      : Number(lineOf(item.equipmentId).quantity) || 0;
  const chosen = pending.filter((item) => quantityOf(item) > 0);

  const field = (key: keyof typeof info, label: string) => ({
    id: key,
    label,
    value: info[key],
    error: errors[key],
    onChange: (event: { target: { value: string } }) =>
      setInfo({ ...info, [key]: event.target.value }),
  });

  function submit() {
    const values = {
      orderId: order.orderId,
      ...info,
      dispatchedAt: fromDateTimeInput(info.dispatchedAt),
      items: chosen.map((item) => {
        const line = lineOf(item.equipmentId);
        return {
          equipmentId: item.equipmentId,
          quantity: quantityOf(item),
          unitIds: line.unitIds,
          condition: line.condition,
          accessories: line.accessories,
          remarks: line.remarks,
          verified: line.verified,
        };
      }),
    };
    const parsed = dispatchSchema.safeParse(values);
    setFailure(null);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      setFailure(parsed.error.issues[0]!.message);
      return;
    }
    setErrors({});
    setConfirmation({
      title: "Dispatch this equipment?",
      description: `${chosen.reduce((sum, item) => sum + quantityOf(item), 0)} item(s) will leave stock. A dispatch cannot be undone, only returned.`,
      action: "Dispatch",
      run: async () => {
        const result = await api<DispatchDetail>("POST", "/dispatches", parsed.data);
        if (result.success) {
          toast.success(`${result.data.number} created`);
          router.push(`/dispatches/${result.data.id}` as Route);
          return;
        }
        setFailure(result.error.message);
        setErrors(
          Object.fromEntries(
            (result.error.details ?? []).map((d) => [d.path.replace(/^body\./, ""), d.message]),
          ),
        );
      },
    });
  }

  return (
    <PageContainer>
      <PageHeader
        title={`Dispatch ${order.orderNumber}`}
        description={`${order.customerName} · ${order.branchName} · ${formatPeriod(order.startAt, order.endAt)}`}
      />
      {failure && <FormAlert tone="error">{failure}</FormAlert>}
      {pending.length === 0 && (
        <FormAlert tone="success">Everything on this order has been dispatched.</FormAlert>
      )}

      <SectionCard title="Checklist" description="Fill in only what is going out now.">
        <div className="space-y-4">
          {pending.map((item) => {
            const line = lineOf(item.equipmentId);
            const index = chosen.indexOf(item);
            const problem =
              index < 0
                ? undefined
                : ["quantity", "unitIds", "condition", "verified"]
                    .map((key) => errors[`items.${index}.${key}`])
                    .find(Boolean);
            return (
              <div key={item.equipmentId} className="space-y-3 rounded-lg border p-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-bold">{item.name}</p>
                    <p className="text-muted-foreground text-xs">{item.code}</p>
                  </div>
                  <p className="text-sm tabular-nums">
                    Ordered {item.ordered} · Dispatched {item.dispatched} ·{" "}
                    <strong>Remaining {item.toDispatch}</strong> · In stock {item.inStock}
                  </p>
                </div>
                {item.trackingType === "SERIALIZED" ? (
                  <fieldset className="flex flex-wrap gap-3">
                    <legend className="mb-2 text-xs font-bold">
                      Units going out ({line.unitIds.length} of {item.toDispatch})
                    </legend>
                    {item.availableUnits.length === 0 && (
                      <p className="text-destructive text-sm">No unit is available.</p>
                    )}
                    {item.availableUnits.map((unit) => (
                      <label key={unit.id} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={line.unitIds.includes(unit.id)}
                          disabled={
                            !line.unitIds.includes(unit.id) &&
                            line.unitIds.length >= item.toDispatch
                          }
                          onCheckedChange={(checked) =>
                            update(item.equipmentId, {
                              unitIds: checked
                                ? [...line.unitIds, unit.id]
                                : line.unitIds.filter((id) => id !== unit.id),
                            })
                          }
                        />
                        {[unit.assetNumber, unit.serialNumber].filter(Boolean).join(" / ")}
                        {unit.reserved && " (reserved)"}
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <label className="block text-xs font-bold">
                    Quantity going out
                    <Input
                      type="number"
                      min={0}
                      max={item.toDispatch}
                      className="mt-1 w-32"
                      value={line.quantity}
                      onChange={(event) =>
                        update(item.equipmentId, { quantity: event.target.value })
                      }
                    />
                  </label>
                )}
                {quantityOf(item) > 0 && (
                  <div className="grid gap-3 md:grid-cols-3">
                    {(
                      [
                        ["condition", "Condition"],
                        ["accessories", "Accessories included"],
                        ["remarks", "Remarks"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="text-xs font-bold">
                        {label}
                        <Input
                          className="mt-1"
                          value={line[key]}
                          onChange={(event) =>
                            update(item.equipmentId, { [key]: event.target.value })
                          }
                        />
                      </label>
                    ))}
                    <label className="flex items-center gap-2 text-sm font-semibold">
                      <Checkbox
                        checked={line.verified}
                        onCheckedChange={(checked) =>
                          update(item.equipmentId, { verified: checked === true })
                        }
                      />
                      Checked and ready
                    </label>
                  </div>
                )}
                {problem && (
                  <p role="alert" className="text-destructive text-xs font-bold">
                    {problem}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard title="Hand-over">
        <div className="grid items-start gap-4 md:grid-cols-3">
          <TextField {...field("dispatchedAt", "Date and time")} type="datetime-local" />
          <TextField {...field("dispatchedBy", "Dispatched by")} />
          <TextField {...field("receivedBy", "Received by (optional)")} />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <TextareaField {...field("deliveryInstructions", "Delivery instructions")} />
          <TextareaField {...field("notes", "Notes (printed)")} />
          <TextareaField {...field("internalRemarks", "Internal remarks")} />
        </div>
      </SectionCard>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button disabled={chosen.length === 0} onClick={submit}>
          Review and dispatch
        </Button>
      </div>
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </PageContainer>
  );
}

function Loader({ orderId }: { orderId: string }) {
  const { data, error, reload } = useApi<Fulfilment>(`/rental-orders/${orderId}/fulfilment`);
  if (data) return <Form order={data} />;
  return (
    <PageContainer>
      <PageHeader title="New dispatch" />
      <LoadState error={error} onRetry={() => void reload()} />
    </PageContainer>
  );
}

export function DispatchForm({ orderId }: { orderId?: string }) {
  if (orderId) return <Loader orderId={orderId} />;
  return (
    <OrderPicker
      title="New dispatch"
      path="/dispatches/new"
      statuses={["CONFIRMED", "READY_FOR_DISPATCH", "PARTIALLY_DISPATCHED", "PARTIALLY_RETURNED"]}
    />
  );
}
