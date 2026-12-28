"use client";

import {
  inspectSchema,
  RETURN_CONDITIONS,
  type ReturnCondition,
  type ReturnDetail,
} from "@rental/shared";
import { useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { NativeSelect } from "@/components/common/native-select";
import { SectionCard } from "@/components/common/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";

export const conditionLabels: Record<ReturnCondition, string> = {
  GOOD: "Good / working",
  DAMAGED: "Damaged",
  MISSING_PARTS: "Missing parts",
  MAINTENANCE: "Needs maintenance",
  MISSING: "Lost / not returned",
};

interface Result {
  quantity: string;
  remarks: string;
  missingAccessories: string;
  repairCost: string;
}

const blank: Result = { quantity: "", remarks: "", missingAccessories: "", repairCost: "" };

/**
 * Bulk lines get a quantity per condition; serialized lines a condition per unit. Everything
 * starts as good, so an uneventful return is one click.
 */
export function InspectionForm({ record, onDone }: { record: ReturnDetail; onDone: () => void }) {
  const [counts, setCounts] = useState<Record<string, Result>>({});
  const [unitChoice, setUnitChoice] = useState<Record<string, ReturnCondition>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const at = (key: string) => counts[key] ?? blank;
  const set = (key: string, change: Partial<Result>) =>
    setCounts((current) => ({ ...current, [key]: { ...(current[key] ?? blank), ...change } }));
  const faulty = (item: ReturnDetail["items"][number]) =>
    RETURN_CONDITIONS.slice(1).reduce(
      (sum, condition) => sum + (Number(at(`${item.id}:${condition}`).quantity) || 0),
      0,
    );

  function details(key: string, condition: ReturnCondition) {
    const value = at(key);
    const fields = [
      ["remarks", condition === "DAMAGED" ? "Damage description" : "Inspection remarks"],
      ["missingAccessories", "Missing accessories"],
      ...(condition === "MISSING" ? [] : [["repairCost", "Estimated repair cost"]]),
    ] as [keyof Result, string][];
    return fields.map(([name, label]) => (
      <label key={name} className="text-xs font-bold">
        {label}
        <Input
          className="mt-1"
          value={value[name]}
          onChange={(event) => set(key, { [name]: event.target.value })}
        />
      </label>
    ));
  }

  function submit() {
    const entry = (key: string, condition: ReturnCondition, quantity: number) => {
      const value = at(key);
      return {
        condition,
        quantity,
        remarks: value.remarks,
        missingAccessories: value.missingAccessories,
        repairCost: condition === "MISSING" ? "" : value.repairCost,
      };
    };
    const items = record.items.map((item) => {
      if (item.trackingType === "SERIALIZED") {
        return {
          returnItemId: item.id,
          results: item.units.map((unit) => ({
            ...entry(unit.id, unitChoice[unit.id] ?? "GOOD", 1),
            unitId: unit.id,
          })),
        };
      }
      const results = RETURN_CONDITIONS.map((condition) => {
        const key = `${item.id}:${condition}`;
        const quantity =
          condition === "GOOD" ? item.quantity - faulty(item) : Number(at(key).quantity) || 0;
        return entry(key, condition, quantity);
      }).filter((result) => result.quantity > 0);
      return { returnItemId: item.id, results };
    });

    setFailure(null);
    if (record.items.some((i) => i.trackingType === "BULK" && faulty(i) > i.quantity)) {
      setFailure("The conditions add up to more than was received.");
      return;
    }
    const parsed = inspectSchema.safeParse({ items });
    if (!parsed.success) {
      setFailure(parsed.error.issues[0]!.message);
      return;
    }
    setConfirmation({
      title: "Complete the inspection?",
      description:
        "Good items become available. Damaged ones go to maintenance. Missing ones stay outstanding. This cannot be changed afterwards.",
      action: "Complete inspection",
      run: async () => {
        const result = await api("POST", `/returns/${record.id}/inspect`, parsed.data);
        if (result.success) toast.success("Inspection recorded");
        else setFailure(result.error.message);
        onDone();
      },
    });
  }

  return (
    <SectionCard
      title="Inspection"
      description="Step 2 of 2: nothing is available until this is done."
    >
      <div className="space-y-4">
        {failure && <FormAlert tone="error">{failure}</FormAlert>}
        {record.items.map((item) => (
          <div key={item.id} className="space-y-3 rounded-lg border p-4">
            <p className="font-bold">
              {item.name} · {item.quantity} received
            </p>
            {item.trackingType === "SERIALIZED" ? (
              item.units.map((unit) => {
                const condition = unitChoice[unit.id] ?? "GOOD";
                return (
                  <div key={unit.id} className="grid items-end gap-3 md:grid-cols-4">
                    <label className="text-xs font-bold">
                      {unit.assetNumber}
                      <NativeSelect
                        className="mt-1"
                        value={condition}
                        onChange={(event) =>
                          setUnitChoice({
                            ...unitChoice,
                            [unit.id]: event.target.value as ReturnCondition,
                          })
                        }
                      >
                        {RETURN_CONDITIONS.map((option) => (
                          <option key={option} value={option}>
                            {conditionLabels[option]}
                          </option>
                        ))}
                      </NativeSelect>
                    </label>
                    {condition !== "GOOD" && details(unit.id, condition)}
                  </div>
                );
              })
            ) : (
              <>
                <p className="text-sm">
                  <strong className="tabular-nums">
                    {Math.max(0, item.quantity - faulty(item))}
                  </strong>{" "}
                  in good condition
                </p>
                {RETURN_CONDITIONS.slice(1).map((condition) => {
                  const key = `${item.id}:${condition}`;
                  return (
                    <div key={key} className="grid items-end gap-3 md:grid-cols-4">
                      <label className="text-xs font-bold">
                        {conditionLabels[condition]}
                        <Input
                          type="number"
                          min={0}
                          max={item.quantity}
                          className="mt-1"
                          value={at(key).quantity}
                          onChange={(event) => set(key, { quantity: event.target.value })}
                        />
                      </label>
                      {Number(at(key).quantity) > 0 && details(key, condition)}
                    </div>
                  );
                })}
              </>
            )}
          </div>
        ))}
        <div className="flex justify-end">
          <Button onClick={submit}>Complete inspection</Button>
        </div>
      </div>
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </SectionCard>
  );
}
