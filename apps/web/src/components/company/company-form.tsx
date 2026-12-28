"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  companyProfileSchema,
  type BusinessTypeOption,
  type CompanyProfileData,
  type CompanyProfileInput,
  type TenantProfile,
} from "@rental/shared";
import { useMemo, useState } from "react";
import { useController, useForm } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useRefreshSession } from "@/components/auth/session-provider";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { NativeSelect } from "@/components/common/native-select";
import { SectionCard } from "@/components/common/section-card";
import { TextField } from "@/components/common/text-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api-client";
import { applyFieldErrors } from "@/lib/form-errors";
import { countryOptions, currencyOptions } from "@/lib/intl";

interface CompanyFormProps {
  company: TenantProfile;
  types: BusinessTypeOption[];
  onCancel: () => void;
  onSaved: (company: TenantProfile) => void;
}

export function CompanyForm({ company, types, onCancel, onSaved }: CompanyFormProps) {
  const refreshSession = useRefreshSession();
  const [failure, setFailure] = useState<string | null>(null);
  const countries = useMemo(() => countryOptions(), []);
  const currencies = useMemo(() => currencyOptions(), []);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CompanyProfileInput, unknown, CompanyProfileData>({
    resolver: zodResolver(companyProfileSchema),
    defaultValues: {
      name: company.name,
      country: company.country ?? "",
      currency: company.currency ?? "",
      businessTypes: company.businessTypes,
      businessEmail: company.businessEmail ?? "",
      contactPhone: company.contactPhone ?? "",
      alternatePhone: company.alternatePhone ?? "",
      website: company.website ?? "",
      addressLine1: company.addressLine1 ?? "",
      addressLine2: company.addressLine2 ?? "",
      city: company.city ?? "",
      state: company.state ?? "",
      postalCode: company.postalCode ?? "",
      customerCodePrefix: company.customerCodePrefix,
      bookingHoldHours: String(company.bookingHoldHours),
    },
  });
  const categories = useController({ control, name: "businessTypes" }).field;

  const submit = handleSubmit(async (values) => {
    setFailure(null);
    const result = await api<TenantProfile>("PATCH", "/tenants/current", values);
    if (result.success) {
      toast.success("Company profile saved");
      onSaved(result.data);
      // The sidebar shows the company name.
      void refreshSession();
    } else {
      applyFieldErrors(result, setError);
      setFailure(result.error.message);
      toast.error(result.error.message);
    }
  });

  return (
    <form noValidate method="post" onSubmit={submit} className="space-y-6">
      {failure && <FormAlert tone="error">{failure}</FormAlert>}

      <SectionCard title="Company">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <TextField
            id="name"
            label="Company name"
            autoComplete="organization"
            error={errors.name?.message}
            {...register("name")}
          />
          <TextField
            id="website"
            label="Website"
            placeholder="example.com"
            error={errors.website?.message}
            {...register("website")}
          />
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
          <FormField id="currency" label="Currency" error={errors.currency?.message}>
            <NativeSelect
              {...fieldA11yProps("currency", errors.currency?.message)}
              {...register("currency")}
            >
              <option value="">Select a currency</option>
              {currencies.map(({ code, name }) => (
                <option key={code} value={code}>
                  {code} · {name}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Contact and address">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <TextField
            id="businessEmail"
            label="Business email"
            type="email"
            error={errors.businessEmail?.message}
            {...register("businessEmail")}
          />
          <TextField
            id="contactPhone"
            label="Contact number"
            type="tel"
            error={errors.contactPhone?.message}
            {...register("contactPhone")}
          />
          <TextField
            id="alternatePhone"
            label="Alternate contact number"
            type="tel"
            error={errors.alternatePhone?.message}
            {...register("alternatePhone")}
          />
          <TextField
            id="addressLine1"
            label="Address line 1"
            error={errors.addressLine1?.message}
            {...register("addressLine1")}
          />
          <TextField
            id="addressLine2"
            label="Address line 2"
            error={errors.addressLine2?.message}
            {...register("addressLine2")}
          />
          <TextField id="city" label="City" error={errors.city?.message} {...register("city")} />
          <TextField
            id="state"
            label="State"
            error={errors.state?.message}
            {...register("state")}
          />
          <TextField
            id="postalCode"
            label="Postal code"
            error={errors.postalCode?.message}
            {...register("postalCode")}
          />
        </div>
      </SectionCard>

      <SectionCard title="Bookings and numbering">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <TextField
            id="customerCodePrefix"
            label="Customer code prefix"
            error={errors.customerCodePrefix?.message}
            {...register("customerCodePrefix")}
          />
          <TextField
            id="bookingHoldHours"
            label="Pending booking hold (hours, 0 = none)"
            error={errors.bookingHoldHours?.message}
            {...register("bookingHoldHours")}
          />
        </div>
      </SectionCard>

      <SectionCard title="Business categories">
        <fieldset className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <legend className="sr-only">Business categories</legend>
          {types.map((type) => (
            <label
              key={type.key}
              className="hover:bg-accent flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm font-semibold"
            >
              <Checkbox
                checked={categories.value.includes(type.key)}
                onCheckedChange={(checked) =>
                  categories.onChange(
                    checked === true
                      ? [...categories.value, type.key]
                      : categories.value.filter((key) => key !== type.key),
                  )
                }
              />
              {type.name}
            </label>
          ))}
        </fieldset>
        {errors.businessTypes && (
          <p role="alert" className="text-destructive mt-3 text-xs font-bold">
            {errors.businessTypes.message}
          </p>
        )}
      </SectionCard>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" size="lg" onClick={onCancel}>
          Cancel
        </Button>
        <SubmitButton pending={isSubmitting}>Save changes</SubmitButton>
      </div>
    </form>
  );
}
