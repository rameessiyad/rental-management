"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  equipmentSchema,
  RATE_PERIODS,
  TRACKING_TYPES,
  updateEquipmentSchema,
  type BranchDetail,
  type CategorySummary,
  type EquipmentInput,
  type EquipmentSummary,
} from "@rental/shared";
import { Plus, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch, type Resolver } from "react-hook-form";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { UnitFields } from "@/components/inventory/unit-fields";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { periodLabels, trackingLabels } from "@/lib/inventory";
import { useApi } from "@/lib/use-api";
import { useSubmit } from "@/lib/use-submit";

/** Loads what the form needs; `id` is present when editing. */
export function EquipmentFormPage({ id }: { id?: string }) {
  const categories = useApi<CategorySummary[]>("/equipment-categories");
  const branches = useApi<BranchDetail[]>("/branches");
  // Without an id the list request is harmless and ignored.
  const existing = useApi<EquipmentSummary>(id ? `/equipment/${id}` : "/equipment");
  const ready = categories.data && branches.data && (!id || existing.data);

  return (
    <PageContainer>
      <PageHeader title={id ? "Edit equipment" : "Add equipment"} />
      {ready ? (
        <EquipmentForm
          equipment={id ? existing.data! : null}
          categories={categories.data!}
          branches={branches.data!.filter((branch) => branch.isActive)}
        />
      ) : (
        <LoadState
          error={categories.error ?? branches.error ?? existing.error}
          onRetry={() => {
            void categories.reload();
            void branches.reload();
            void existing.reload();
          }}
        />
      )}
    </PageContainer>
  );
}

interface EquipmentFormProps {
  equipment: EquipmentSummary | null;
  categories: CategorySummary[];
  branches: BranchDetail[];
}

function EquipmentForm({ equipment, categories, branches }: EquipmentFormProps) {
  const router = useRouter();
  const mainBranch = branches.find((branch) => branch.isDefault)?.id ?? "";
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EquipmentInput>({
    // Editing has no opening inventory, and the tracking type cannot change.
    resolver: zodResolver(
      equipment ? updateEquipmentSchema : equipmentSchema,
    ) as unknown as Resolver<EquipmentInput>,
    defaultValues: {
      name: equipment?.name ?? "",
      code: equipment?.code ?? "",
      categoryId: equipment?.categoryId ?? "",
      description: equipment?.description ?? "",
      brand: equipment?.brand ?? "",
      model: equipment?.model ?? "",
      manufacturer: equipment?.manufacturer ?? "",
      imageUrl: equipment?.imageUrl ?? "",
      unitOfMeasure: equipment?.unitOfMeasure ?? "unit",
      rentalRate: equipment?.rentalRate ?? "",
      ratePeriod: equipment ? (equipment.ratePeriod ?? "") : "DAILY",
      securityDeposit: equipment?.securityDeposit ?? "",
      replacementValue: equipment?.replacementValue ?? "",
      purchaseCost: equipment?.purchaseCost ?? "",
      minStockLevel: equipment?.minStockLevel?.toString() ?? "",
      isActive: equipment?.isActive ?? true,
      trackingType: equipment?.trackingType ?? "BULK",
      units: [],
      initialStock: branches.map((branch) => ({ branchId: branch.id, quantity: 0 })),
    },
  });
  const units = useFieldArray({ control, name: "units" });
  const tracking = useWatch({ control, name: "trackingType" });
  const { failure, send } = useSubmit(setError);
  const back = (equipment ? `/equipment/${equipment.id}` : "/equipment") as Route;

  const submit = handleSubmit((values) => {
    // Only the opening inventory matching the tracking type is sent.
    const body =
      values.trackingType === "BULK" ? { ...values, units: [] } : { ...values, initialStock: [] };
    return send(
      () =>
        equipment
          ? api<EquipmentSummary>("PATCH", `/equipment/${equipment.id}`, values)
          : api<EquipmentSummary>("POST", "/equipment", body),
      equipment ? "Equipment saved" : "Equipment added",
      (saved) => router.push(`/equipment/${saved.id}` as Route),
    );
  });

  type TextName = Exclude<keyof EquipmentInput, "units" | "initialStock" | "isActive">;
  const text = (name: TextName, label: string, placeholder?: string) => (
    <TextField
      id={name}
      label={label}
      placeholder={placeholder}
      error={errors[name]?.message}
      {...register(name)}
    />
  );

  const choosable = categories.filter(
    (category) => category.isActive || category.id === equipment?.categoryId,
  );

  return (
    <form noValidate method="post" onSubmit={submit} className="space-y-6">
      {failure && <FormAlert tone="error">{failure}</FormAlert>}
      {choosable.length === 0 && (
        <FormAlert tone="info">
          You need a category first.{" "}
          <Link href={"/categories" as Route} className="font-bold underline">
            Add one
          </Link>
        </FormAlert>
      )}

      <SectionCard title="Basic information">
        <div className="grid items-start gap-4 md:grid-cols-2">
          {text("name", "Equipment name")}
          {text("code", "Equipment code")}
          <SelectField
            id="categoryId"
            label="Category"
            placeholder="Select a category"
            options={choosable.map((category) => [category.id, category.name])}
            error={errors.categoryId?.message}
            {...register("categoryId")}
          />
          <SelectField
            id="trackingType"
            label="Tracking type"
            disabled={Boolean(equipment)}
            options={TRACKING_TYPES.map((type) => [type, trackingLabels[type]])}
            {...register("trackingType")}
          />
          {text("brand", "Brand")}
          {text("model", "Model")}
          {text("manufacturer", "Manufacturer")}
          {text("imageUrl", "Image link", "https://…")}
          <div className="md:col-span-2">
            <TextareaField
              id="description"
              label="Description"
              error={errors.description?.message}
              {...register("description")}
            />
          </div>
        </div>
      </SectionCard>

      {!equipment && tracking === "BULK" && (
        <SectionCard title="Opening stock" description="How many each branch holds today.">
          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {branches.map((branch, index) => (
              <TextField
                key={branch.id}
                id={`stock-${branch.id}`}
                label={branch.name}
                type="number"
                min={0}
                error={errors.initialStock?.[index]?.quantity?.message}
                {...register(`initialStock.${index}.quantity`)}
              />
            ))}
          </div>
        </SectionCard>
      )}

      {!equipment && tracking === "SERIALIZED" && (
        <SectionCard
          title="Units"
          description="Add the physical units now, or later."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                units.append({
                  assetNumber: "",
                  serialNumber: "",
                  branchId: mainBranch,
                  purchaseDate: "",
                  purchaseCost: "",
                  status: "AVAILABLE",
                })
              }
            >
              <Plus />
              Add unit
            </Button>
          }
        >
          {units.fields.length === 0 && (
            <p className="text-muted-foreground text-sm">No units added yet.</p>
          )}
          <div className="divide-y">
            {units.fields.map((field, index) => (
              <div key={field.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between">
                  <p className="type-overline text-muted-foreground">Unit {index + 1}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => units.remove(index)}
                  >
                    <Trash2 />
                    Remove
                  </Button>
                </div>
                <UnitFields
                  prefix={`units-${index}-`}
                  branches={branches}
                  register={(name) => register(`units.${index}.${name}`)}
                  error={(name) => errors.units?.[index]?.[name]?.message}
                  withStatus
                />
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard title="Rental and stock settings" description="Money fields are optional.">
        <div className="grid items-start gap-4 md:grid-cols-2">
          {text("unitOfMeasure", "Unit of measurement", "unit, piece, metre, set")}
          {text("minStockLevel", "Minimum stock level (optional)")}
          {text("rentalRate", "Default rental rate (optional)")}
          <SelectField
            id="ratePeriod"
            label="Rate period"
            placeholder="Not set"
            options={RATE_PERIODS.map((period) => [period, periodLabels[period]])}
            {...register("ratePeriod")}
          />
          {text("securityDeposit", "Security deposit (optional)")}
          {text("replacementValue", "Replacement value (optional)")}
          {text("purchaseCost", "Purchase cost (optional)")}
        </div>
      </SectionCard>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" size="lg">
          <Link href={back}>Cancel</Link>
        </Button>
        <SubmitButton pending={isSubmitting}>
          {equipment ? "Save changes" : "Add equipment"}
        </SubmitButton>
      </div>
    </form>
  );
}
