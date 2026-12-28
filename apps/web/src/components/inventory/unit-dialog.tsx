"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  unitSchema,
  type BranchDetail,
  type UnitData,
  type UnitDetail,
  type UnitInput,
} from "@rental/shared";
import { useForm } from "react-hook-form";
import { FormDialog } from "@/components/common/form-dialog";
import { TextareaField } from "@/components/common/textarea-field";
import { UnitFields } from "@/components/inventory/unit-fields";
import { api } from "@/lib/api-client";
import { useSubmit } from "@/lib/use-submit";

interface UnitDialogProps {
  equipmentId: string;
  unit: UnitDetail | null;
  branches: BranchDetail[];
  onClose: () => void;
  onSaved: () => void;
}

export function UnitDialog({ equipmentId, unit, branches, onClose, onSaved }: UnitDialogProps) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UnitInput, unknown, UnitData>({
    resolver: zodResolver(unitSchema),
    defaultValues: {
      assetNumber: unit?.assetNumber ?? "",
      serialNumber: unit?.serialNumber ?? "",
      branchId: unit?.branchId ?? branches.find((branch) => branch.isDefault)?.id ?? "",
      purchaseDate: unit?.purchaseDate ?? "",
      purchaseCost: unit?.purchaseCost ?? "",
      notes: unit?.notes ?? "",
      // Status has its own action once the unit exists.
      status: unit ? undefined : "AVAILABLE",
    },
  });
  const { failure, send } = useSubmit(setError);

  const submit = handleSubmit((values) =>
    send(
      () =>
        unit
          ? api("PATCH", `/equipment-units/${unit.id}`, { ...values, status: undefined })
          : api("POST", `/equipment/${equipmentId}/units`, values),
      unit ? "Unit saved" : "Unit added",
      () => {
        onSaved();
        onClose();
      },
    ),
  );

  return (
    <FormDialog
      title={unit ? `Edit ${unit.assetNumber}` : "Add unit"}
      description="Each physical unit has its own asset number."
      submitLabel={unit ? "Save changes" : "Add unit"}
      pending={isSubmitting}
      failure={failure}
      onSubmit={submit}
      onClose={onClose}
    >
      <UnitFields
        prefix="unit-"
        branches={branches.filter((branch) => branch.isActive || branch.id === unit?.branchId)}
        register={register}
        error={(name) => errors[name]?.message}
        withStatus={!unit}
      />
      <TextareaField
        id="notes"
        label="Notes"
        error={errors.notes?.message}
        {...register("notes")}
      />
    </FormDialog>
  );
}
