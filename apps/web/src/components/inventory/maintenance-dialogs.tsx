"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  MAINTENANCE_TYPES,
  maintenanceSchema,
  type BranchDetail,
  type EquipmentSummary,
  type MaintenanceData,
  type MaintenanceDetail,
  type MaintenanceInput,
  type MaintenanceStatus,
  type UnitDetail,
} from "@rental/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { DetailList } from "@/components/common/detail-list";
import { FormDialog } from "@/components/common/form-dialog";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { MaintenanceStatusBadge } from "@/components/inventory/badges";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/intl";
import { formatMoney, maintenanceTypeLabels, unitStatusLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useSubmit } from "@/lib/use-submit";

export interface MaintenanceTarget {
  equipmentId?: string;
  unitId?: string;
}

const today = () => new Date().toLocaleDateString("en-CA");

interface NewMaintenanceProps {
  target: MaintenanceTarget;
  equipment: EquipmentSummary[];
  branches: BranchDetail[];
  onClose: () => void;
  onSaved: () => void;
}

export function NewMaintenanceDialog({
  target,
  equipment,
  branches,
  onClose,
  onSaved,
}: NewMaintenanceProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<MaintenanceInput, unknown, MaintenanceData>({
    resolver: zodResolver(maintenanceSchema),
    defaultValues: {
      equipmentId: target.equipmentId ?? "",
      unitId: target.unitId ?? "",
      branchId: branches.find((branch) => branch.isDefault)?.id ?? "",
      quantity: 1,
      type: "REPAIR",
      status: "PENDING",
      reportedDate: today(),
      description: "",
      notes: "",
      cost: "",
    },
  });
  const equipmentId = useWatch({ control, name: "equipmentId" });
  const selected = equipment.find((item) => item.id === equipmentId);
  const serialized = selected?.trackingType === "SERIALIZED";
  const { failure, send } = useSubmit(setError);

  const submit = handleSubmit((values) =>
    send(
      () => api("POST", "/maintenance", values),
      "Maintenance recorded",
      () => {
        onSaved();
        onClose();
      },
    ),
  );

  return (
    <FormDialog
      title="New maintenance record"
      description="The equipment stops counting as available until this is closed."
      submitLabel="Create record"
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
        {...register("equipmentId", { onChange: () => setValue("unitId", "") })}
      />
      {serialized && (
        <UnitSelect
          key={equipmentId}
          equipmentId={equipmentId}
          error={errors.unitId?.message}
          field={register("unitId")}
        />
      )}
      {selected && !serialized && (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <SelectField
            id="branchId"
            label="Branch"
            placeholder="Select a branch"
            options={branches.map((branch) => [branch.id, branch.name])}
            error={errors.branchId?.message}
            {...register("branchId")}
          />
          <TextField
            id="quantity"
            label="Quantity"
            type="number"
            min={1}
            error={errors.quantity?.message}
            {...register("quantity")}
          />
        </div>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <SelectField
          id="type"
          label="Maintenance type"
          options={MAINTENANCE_TYPES.map((type) => [type, maintenanceTypeLabels[type]])}
          {...register("type")}
        />
        <SelectField
          id="status"
          label="Status"
          options={[
            ["PENDING", "Pending"],
            ["IN_PROGRESS", "In progress"],
          ]}
          {...register("status")}
        />
        <TextField
          id="reportedDate"
          label="Reported date"
          type="date"
          error={errors.reportedDate?.message}
          {...register("reportedDate")}
        />
        <TextField
          id="cost"
          label="Cost (optional)"
          error={errors.cost?.message}
          {...register("cost")}
        />
      </div>
      <TextareaField
        id="description"
        label="Description"
        error={errors.description?.message}
        {...register("description")}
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

function UnitSelect({
  equipmentId,
  error,
  field,
}: {
  equipmentId: string;
  error?: string;
  field: React.ComponentProps<"select">;
}) {
  const { data } = useApi<UnitDetail[]>(`/equipment/${equipmentId}/units`);
  if (!data) return <p className="text-muted-foreground text-sm">Loading units…</p>;

  return (
    <SelectField
      id="unitId"
      label="Unit"
      placeholder="Select a unit"
      options={data
        .filter((unit) => unit.status === "AVAILABLE" || unit.status === "DAMAGED")
        .map((unit) => [
          unit.id,
          `${unit.assetNumber} · ${unit.branchName} · ${unitStatusLabels[unit.status]}`,
        ])}
      error={error}
      {...field}
    />
  );
}

/** Moving a record on: start it, complete it or cancel it. */
export function StatusDialog({
  record,
  status,
  onClose,
  onSaved,
}: {
  record: MaintenanceDetail;
  status: Exclude<MaintenanceStatus, "PENDING">;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState({
    completionDate: today(),
    cost: record.cost ?? "",
    unitStatus: "AVAILABLE",
  });
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const closing = status !== "IN_PROGRESS";
  const titles = {
    IN_PROGRESS: "Start work",
    COMPLETED: "Complete maintenance",
    CANCELLED: "Cancel maintenance",
  };

  return (
    <FormDialog
      title={titles[status]}
      description={`${record.equipmentName} · ${record.assetNumber ?? `${record.quantity} item(s)`}`}
      submitLabel={titles[status]}
      pending={pending}
      failure={failure}
      onClose={onClose}
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        const result = await api("PATCH", `/maintenance/${record.id}/status`, {
          status,
          completionDate: status === "COMPLETED" ? values.completionDate : undefined,
          cost: closing ? values.cost : undefined,
          unitStatus: closing && record.unitId ? values.unitStatus : undefined,
        });
        setPending(false);
        if (!result.success) {
          setFailure(result.error.details?.[0]?.message ?? result.error.message);
          return;
        }
        toast.success("Maintenance updated");
        onSaved();
        onClose();
      }}
    >
      {status === "COMPLETED" && (
        <TextField
          id="completionDate"
          label="Completion date"
          type="date"
          value={values.completionDate}
          onChange={(e) => setValues({ ...values, completionDate: e.target.value })}
        />
      )}
      {closing && (
        <TextField
          id="cost"
          label="Cost (optional)"
          value={values.cost}
          onChange={(e) => setValues({ ...values, cost: e.target.value })}
        />
      )}
      {closing && record.unitId && (
        <SelectField
          id="unitStatus"
          label="Unit afterwards"
          options={[
            ["AVAILABLE", "Available"],
            ["DAMAGED", "Still damaged"],
            ["RETIRED", "Retired"],
          ]}
          value={values.unitStatus}
          onChange={(e) => setValues({ ...values, unitStatus: e.target.value })}
        />
      )}
    </FormDialog>
  );
}

export function EditMaintenanceDialog({
  record,
  onClose,
  onSaved,
}: {
  record: MaintenanceDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState({
    type: record.type,
    description: record.description,
    notes: record.notes ?? "",
    cost: record.cost ?? "",
  });
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  return (
    <FormDialog
      title="Edit record"
      description={record.equipmentName}
      submitLabel="Save changes"
      pending={pending}
      failure={failure}
      onClose={onClose}
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        const result = await api("PATCH", `/maintenance/${record.id}`, values);
        setPending(false);
        if (!result.success) {
          setFailure(result.error.details?.[0]?.message ?? result.error.message);
          return;
        }
        toast.success("Maintenance saved");
        onSaved();
        onClose();
      }}
    >
      <SelectField
        id="type"
        label="Maintenance type"
        options={MAINTENANCE_TYPES.map((type) => [type, maintenanceTypeLabels[type]])}
        value={values.type}
        onChange={(e) =>
          setValues({ ...values, type: e.target.value as MaintenanceDetail["type"] })
        }
      />
      <TextareaField
        id="description"
        label="Description"
        value={values.description}
        onChange={(e) => setValues({ ...values, description: e.target.value })}
      />
      <TextareaField
        id="notes"
        label="Notes"
        value={values.notes}
        onChange={(e) => setValues({ ...values, notes: e.target.value })}
      />
      <TextField
        id="cost"
        label="Cost (optional)"
        value={values.cost}
        onChange={(e) => setValues({ ...values, cost: e.target.value })}
      />
    </FormDialog>
  );
}

export function MaintenanceViewDialog({
  record,
  currency,
  onClose,
}: {
  record: MaintenanceDetail;
  currency: string | null | undefined;
  onClose: () => void;
}) {
  const date = (value: string | null) => (value ? formatDate(value) : null);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{record.equipmentName}</DialogTitle>
          <DialogDescription>{maintenanceTypeLabels[record.type]}</DialogDescription>
        </DialogHeader>
        <DetailList
          items={[
            ["Status", <MaintenanceStatusBadge key="status" status={record.status} />],
            ["Branch", record.branchName],
            [record.assetNumber ? "Unit" : "Quantity", record.assetNumber ?? record.quantity],
            ["Cost", formatMoney(record.cost, currency)],
            ["Reported", date(record.reportedDate)],
            ["Started", date(record.startDate)],
            ["Completed", date(record.completionDate)],
            ["Recorded by", record.createdBy],
            ["Description", record.description],
            ["Notes", record.notes],
          ]}
        />
      </DialogContent>
    </Dialog>
  );
}
