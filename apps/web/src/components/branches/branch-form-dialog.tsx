"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { branchSchema, type BranchData, type BranchDetail, type BranchInput } from "@rental/shared";
import { useMemo, useState } from "react";
import { useController, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { NativeSelect } from "@/components/common/native-select";
import { TextField } from "@/components/common/text-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api-client";
import { applyFieldErrors } from "@/lib/form-errors";
import { countryOptions } from "@/lib/intl";

interface BranchFormDialogProps {
  /** Null when creating. */
  branch: BranchDetail | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Mounted only while open, so every opening starts from the stored values. */
export function BranchFormDialog({ branch, onClose, onSaved }: BranchFormDialogProps) {
  const [failure, setFailure] = useState<string | null>(null);
  const countries = useMemo(() => countryOptions(), []);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BranchInput, unknown, BranchData>({
    resolver: zodResolver(branchSchema),
    defaultValues: {
      name: branch?.name ?? "",
      code: branch?.code ?? "",
      contactPerson: branch?.contactPerson ?? "",
      phone: branch?.phone ?? "",
      email: branch?.email ?? "",
      addressLine1: branch?.addressLine1 ?? "",
      addressLine2: branch?.addressLine2 ?? "",
      country: branch?.country ?? "",
      state: branch?.state ?? "",
      city: branch?.city ?? "",
      postalCode: branch?.postalCode ?? "",
      isActive: branch?.isActive ?? true,
      isDefault: branch?.isDefault ?? false,
    },
  });
  const isDefault = useWatch({ control, name: "isDefault" });
  // Controlled, because a <select> holds strings and this value is a boolean.
  const isActive = useController({ control, name: "isActive" }).field;

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = branch
      ? await api("PATCH", `/branches/${branch.id}`, values)
      : await api("POST", "/branches", values);
    if (result.success) {
      toast.success(branch ? "Branch saved" : "Branch added");
      onSaved();
      onClose();
    } else {
      applyFieldErrors(result, setError);
      setFailure(result.error.message);
    }
  });

  const field = (name: Exclude<keyof BranchInput, "isActive" | "isDefault">, label: string) => (
    <TextField id={name} label={label} error={errors[name]?.message} {...register(name)} />
  );

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{branch ? "Edit branch" : "Add branch"}</DialogTitle>
          <DialogDescription>Name and code are required.</DialogDescription>
        </DialogHeader>

        <form noValidate method="post" onSubmit={submit} className="space-y-5">
          {failure && <FormAlert tone="error">{failure}</FormAlert>}
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {field("name", "Branch name")}
            {field("code", "Branch code")}
            {field("contactPerson", "Contact person")}
            {field("phone", "Phone number")}
            {field("email", "Email")}
            {field("addressLine1", "Address line 1")}
            {field("addressLine2", "Address line 2")}
            <FormField id="country" label="Country" error={errors.country?.message}>
              <NativeSelect
                {...fieldA11yProps("country", errors.country?.message)}
                {...register("country")}
              >
                <option value="">Select a country</option>
                {countries.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            {field("state", "State")}
            {field("city", "City")}
            {field("postalCode", "Postal code")}
            <FormField id="isActive" label="Status" error={errors.isActive?.message}>
              <NativeSelect
                {...fieldA11yProps("isActive", errors.isActive?.message)}
                name={isActive.name}
                value={String(isActive.value)}
                onBlur={isActive.onBlur}
                onChange={(event) => isActive.onChange(event.target.value === "true")}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </NativeSelect>
            </FormField>
          </div>

          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="accent-primary mt-0.5 size-4"
              disabled={branch?.isDefault}
              {...register("isDefault")}
            />
            <span>
              <span className="block font-semibold">Default branch</span>
              <span className="text-muted-foreground block text-xs">
                {branch?.isDefault
                  ? "To change the default, set it on another branch."
                  : isDefault
                    ? "This will replace the current default branch."
                    : "Used when no branch is specified."}
              </span>
              {errors.isDefault && (
                <span role="alert" className="text-destructive block text-xs font-bold">
                  {errors.isDefault.message}
                </span>
              )}
            </span>
          </label>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton size="default" pending={isSubmitting}>
              {branch ? "Save changes" : "Add branch"}
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
