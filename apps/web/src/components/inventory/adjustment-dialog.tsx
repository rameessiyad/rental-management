"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ADJUSTMENT_TYPES,
  adjustmentSchema,
  type AdjustmentData,
  type AdjustmentInput,
  type BranchDetail,
  type EquipmentSummary,
} from "@rental/shared";
import { useForm, useWatch } from "react-hook-form";
import { FormDialog } from "@/components/common/form-dialog";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { api } from "@/lib/api-client";
import { movementLabels } from "@/lib/inventory";
import { useSubmit } from "@/lib/use-submit";

interface AdjustmentDialogProps {
  /** Bulk equipment that can be adjusted; one entry preselects it. */
  equipment: EquipmentSummary[];
  branches: BranchDetail[];
  onClose: () => void;
  onSaved: () => void;
}

export function AdjustmentDialog({ equipment, branches, onClose, onSaved }: AdjustmentDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AdjustmentInput, unknown, AdjustmentData>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      equipmentId: equipment.length === 1 ? equipment[0]!.id : "",
      branchId: branches.find((branch) => branch.isDefault)?.id ?? "",
      type: "STOCK_IN",
      quantity: "",
      reason: "",
      notes: "",
    },
  });
  const [equipmentId, branchId, type] = useWatch({
    control,
    name: ["equipmentId", "branchId", "type"],
  });
  const { failure, send } = useSubmit(setError);
  const here = equipment
    .find((item) => item.id === equipmentId)
    ?.branches.find((branch) => branch.branchId === branchId);

  const submit = handleSubmit((values) =>
    send(
      () => api("POST", "/inventory/adjustments", values),
      "Stock updated",
      () => {
        onSaved();
        onClose();
      },
    ),
  );

  return (
    <FormDialog
      title="Adjust stock"
      description="Every adjustment is recorded in the stock history."
      submitLabel="Save adjustment"
      pending={isSubmitting}
      failure={failure}
      onSubmit={submit}
      onClose={onClose}
    >
      <SelectField
        id="equipmentId"
        label="Equipment"
        placeholder="Select equipment"
        options={equipment.map((item) => [item.id, `${item.name} (${item.code})`])}
        error={errors.equipmentId?.message}
        {...register("equipmentId")}
      />
      <SelectField
        id="branchId"
        label="Branch"
        placeholder="Select a branch"
        options={branches.map((branch) => [branch.id, branch.name])}
        error={errors.branchId?.message}
        {...register("branchId")}
      />
      {equipmentId && branchId && (
        <p className="text-muted-foreground text-xs">
          Now at this branch: {here?.total ?? 0} in total, {here?.available ?? 0} available.
        </p>
      )}
      <SelectField
        id="type"
        label="Adjustment type"
        options={ADJUSTMENT_TYPES.map((value) => [value, movementLabels[value]])}
        {...register("type")}
      />
      <TextField
        id="quantity"
        label={type === "CORRECTION" ? "Counted total" : "Quantity"}
        type="number"
        min={0}
        error={errors.quantity?.message}
        {...register("quantity")}
      />
      <TextField
        id="reason"
        label="Reason"
        placeholder="New purchase, damaged beyond repair, stock count"
        error={errors.reason?.message}
        {...register("reason")}
      />
      <TextareaField
        id="notes"
        label="Notes (optional)"
        error={errors.notes?.message}
        {...register("notes")}
      />
    </FormDialog>
  );
}
