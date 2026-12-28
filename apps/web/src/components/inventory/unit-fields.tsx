import type { BranchDetail } from "@rental/shared";
import type { UseFormRegisterReturn } from "react-hook-form";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";

type Name =
  "assetNumber" | "serialNumber" | "branchId" | "purchaseDate" | "purchaseCost" | "status";

interface UnitFieldsProps {
  /** Keeps ids unique when several units are on screen. */
  prefix: string;
  branches: BranchDetail[];
  register: (name: Name) => UseFormRegisterReturn;
  error: (name: Name) => string | undefined;
  withStatus?: boolean;
}

/** The fields of one serialized unit, shared by the equipment form and the unit dialog. */
export function UnitFields({ prefix, branches, register, error, withStatus }: UnitFieldsProps) {
  const text = (name: Name, label: string, type = "text") => (
    <TextField
      id={`${prefix}${name}`}
      label={label}
      type={type}
      error={error(name)}
      {...register(name)}
    />
  );

  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      {text("assetNumber", "Asset number")}
      {text("serialNumber", "Serial number (optional)")}
      <SelectField
        id={`${prefix}branchId`}
        label="Branch"
        placeholder="Select a branch"
        options={branches.map((branch) => [branch.id, branch.name])}
        error={error("branchId")}
        {...register("branchId")}
      />
      {withStatus && (
        <SelectField
          id={`${prefix}status`}
          label="Condition"
          options={[
            ["AVAILABLE", "Available"],
            ["DAMAGED", "Damaged"],
          ]}
          error={error("status")}
          {...register("status")}
        />
      )}
      {text("purchaseDate", "Purchase date (optional)", "date")}
      {text("purchaseCost", "Purchase cost (optional)")}
    </div>
  );
}
