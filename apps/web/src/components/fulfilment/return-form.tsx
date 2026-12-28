"use client";

import { returnSchema, type Fulfilment, type ReturnDetail } from "@rental/shared";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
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
import { fromDateTimeInput, toDateTimeInput } from "@/lib/bookings";
import { useApi } from "@/lib/use-api";

function Form({ order }: { order: Fulfilment }) {
  const router = useRouter();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [units, setUnits] = useState<Record<string, string[]>>({});
  const [info, setInfo] = useState(() => ({
    returnedAt: toDateTimeInput(new Date().toISOString()),
    returnedBy: "",
    notes: "",
  }));
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const out = order.items.filter((item) => item.toReturn > 0);
  const quantityOf = (item: Fulfilment["items"][number]) =>
    item.trackingType === "SERIALIZED"
      ? (units[item.equipmentId]?.length ?? 0)
      : Number(quantities[item.equipmentId]) || 0;
  const chosen = out.filter((item) => quantityOf(item) > 0);

  async function submit() {
    const parsed = returnSchema.safeParse({
      orderId: order.orderId,
      ...info,
      returnedAt: fromDateTimeInput(info.returnedAt),
      items: chosen.map((item) => ({
        equipmentId: item.equipmentId,
        quantity: quantityOf(item),
        unitIds: units[item.equipmentId],
      })),
    });
    setFailure(null);
    if (!parsed.success) {
      setFailure(parsed.error.issues[0]!.message);
      return;
    }
    setSaving(true);
    const result = await api<ReturnDetail>("POST", "/returns", parsed.data);
    if (result.success) {
      toast.success(`${result.data.number} received. Now inspect it.`);
      router.push(`/returns/${result.data.id}` as Route);
      return;
    }
    setSaving(false);
    setFailure(result.error.message);
  }

  return (
    <PageContainer>
      <PageHeader
        title={`Receive return · ${order.orderNumber}`}
        description={`${order.customerName} · Step 1 of 2: count what is being accounted for. Conditions come next.`}
      />
      {failure && <FormAlert tone="error">{failure}</FormAlert>}
      {out.length === 0 && (
        <FormAlert tone="success">Nothing on this order is waiting to be returned.</FormAlert>
      )}

      <SectionCard
        title="Equipment"
        description="Include anything you are about to record as missing."
      >
        <div className="space-y-4">
          {out.map((item) => (
            <div key={item.equipmentId} className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-bold">{item.name}</p>
                  <p className="text-muted-foreground text-xs">{item.code}</p>
                </div>
                <p className="text-sm tabular-nums">
                  Ordered {item.ordered} · Dispatched {item.dispatched} · Returned {item.returned} ·{" "}
                  <strong>Remaining {item.toReturn}</strong>
                </p>
              </div>
              {item.trackingType === "SERIALIZED" ? (
                <div className="flex flex-wrap gap-3">
                  {item.outUnits.map((unit) => (
                    <label key={unit.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={units[item.equipmentId]?.includes(unit.id) ?? false}
                        onCheckedChange={(checked) =>
                          setUnits((current) => {
                            const list = current[item.equipmentId] ?? [];
                            return {
                              ...current,
                              [item.equipmentId]: checked
                                ? [...list, unit.id]
                                : list.filter((id) => id !== unit.id),
                            };
                          })
                        }
                      />
                      {[unit.assetNumber, unit.serialNumber].filter(Boolean).join(" / ")}
                    </label>
                  ))}
                </div>
              ) : (
                <label className="block text-xs font-bold">
                  Quantity
                  <Input
                    type="number"
                    min={0}
                    max={item.toReturn}
                    className="mt-1 w-32"
                    value={quantities[item.equipmentId] ?? ""}
                    onChange={(event) =>
                      setQuantities({ ...quantities, [item.equipmentId]: event.target.value })
                    }
                  />
                </label>
              )}
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Receipt">
        <div className="grid items-start gap-4 md:grid-cols-3">
          <TextField
            id="returnedAt"
            type="datetime-local"
            label="Date and time"
            value={info.returnedAt}
            onChange={(event) => setInfo({ ...info, returnedAt: event.target.value })}
          />
          <TextField
            id="returnedBy"
            label="Returned by (optional)"
            value={info.returnedBy}
            onChange={(event) => setInfo({ ...info, returnedBy: event.target.value })}
          />
          <TextareaField
            id="notes"
            label="Return remarks"
            value={info.notes}
            onChange={(event) => setInfo({ ...info, notes: event.target.value })}
          />
        </div>
      </SectionCard>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button disabled={saving || chosen.length === 0} onClick={() => void submit()}>
          Receive and inspect
        </Button>
      </div>
    </PageContainer>
  );
}

function Loader({ orderId }: { orderId: string }) {
  const { data, error, reload } = useApi<Fulfilment>(`/rental-orders/${orderId}/fulfilment`);
  if (data) return <Form order={data} />;
  return (
    <PageContainer>
      <PageHeader title="Receive return" />
      <LoadState error={error} onRetry={() => void reload()} />
    </PageContainer>
  );
}

export function ReturnForm({ orderId }: { orderId?: string }) {
  if (orderId) return <Loader orderId={orderId} />;
  return (
    <OrderPicker
      title="Receive return"
      path="/returns/new"
      statuses={["PARTIALLY_DISPATCHED", "DISPATCHED", "PARTIALLY_RETURNED"]}
    />
  );
}
