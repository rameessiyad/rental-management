"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { companySchema, COUNTRY_CODES, DEFAULT_CURRENCY, type CompanyInput } from "@rental/shared";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { SubmitButton } from "@/components/auth/submit-button";
import { fieldA11yProps, FormField } from "@/components/common/form-field";
import { NativeSelect } from "@/components/common/native-select";
import { FormSection, StepActions } from "@/components/onboarding/form-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function options(codes: readonly string[], type: "region" | "currency") {
  const names = new Intl.DisplayNames(["en"], { type });
  return codes
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

interface CompanyStepProps {
  defaultValues: CompanyInput;
  onBack?: (values: CompanyInput) => void;
  onNext: (values: CompanyInput) => void;
}

export function CompanyStep({ defaultValues, onBack, onNext }: CompanyStepProps) {
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<CompanyInput>({ resolver: zodResolver(companySchema), defaultValues });

  const countries = useMemo(() => options(COUNTRY_CODES, "region"), []);
  const currencies = useMemo(() => options(Intl.supportedValuesOf("currency"), "currency"), []);

  return (
    <form noValidate method="post" onSubmit={handleSubmit(onNext)} className="space-y-7">
      <FormSection title="Company information">
        <div className="@lg:col-span-2">
          <FormField id="name" label="Company name" error={errors.name?.message}>
            <Input
              autoComplete="organization"
              placeholder="Northside Rentals"
              {...fieldA11yProps("name", errors.name?.message)}
              {...register("name")}
            />
          </FormField>
        </div>
        <FormField id="country" label="Country" error={errors.country?.message}>
          <NativeSelect
            autoComplete="country"
            {...fieldA11yProps("country", errors.country?.message)}
            {...register("country", {
              onChange: (event) => {
                const currency = DEFAULT_CURRENCY[event.target.value as string];
                if (currency) setValue("currency", currency, { shouldValidate: true });
              },
            })}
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
      </FormSection>
      <FormSection title="Contact information">
        <FormField
          id="contactPhone"
          label="Contact number (optional)"
          error={errors.contactPhone?.message}
        >
          <Input
            type="tel"
            autoComplete="tel"
            placeholder="+91 98765 43210"
            {...fieldA11yProps("contactPhone", errors.contactPhone?.message)}
            {...register("contactPhone")}
          />
        </FormField>
      </FormSection>
      <StepActions>
        {onBack && (
          <Button type="button" variant="outline" size="lg" onClick={() => onBack(getValues())}>
            Back
          </Button>
        )}
        <SubmitButton pending={false}>Continue</SubmitButton>
      </StepActions>
    </form>
  );
}
