"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  CUSTOMER_TYPES,
  customerSchema,
  GENDERS,
  updateCustomerSchema,
  type CustomerDetail,
  type CustomerDuplicate,
  type CustomerInput,
} from "@rental/shared";
import { Plus, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm, useWatch, type Resolver } from "react-hook-form";
import { FormAlert } from "@/components/auth/form-alert";
import { SubmitButton } from "@/components/auth/submit-button";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { SelectField } from "@/components/common/select-field";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { AddressFields } from "@/components/customers/address-fields";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { customerTypeLabels, genderLabels } from "@/lib/customers";
import { useApi } from "@/lib/use-api";
import { useSubmit } from "@/lib/use-submit";

export function NewCustomerPage() {
  const next = useApi<{ code: string }>("/customers/next-code");
  return (
    <PageContainer>
      <PageHeader title="Add customer" />
      <CustomerForm customer={null} nextCode={next.data?.code} />
    </PageContainer>
  );
}

export function EditCustomerPage({ id }: { id: string }) {
  const customer = useApi<CustomerDetail>(`/customers/${id}`);
  return (
    <PageContainer>
      <PageHeader title="Edit customer" description="Addresses are edited on the profile page." />
      {customer.data ? (
        <CustomerForm customer={customer.data} />
      ) : (
        <LoadState error={customer.error} onRetry={() => void customer.reload()} />
      )}
    </PageContainer>
  );
}

const emptyAddress = {
  type: "BILLING" as const,
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
};

function CustomerForm({
  customer,
  nextCode,
}: {
  customer: CustomerDetail | null;
  nextCode?: string;
}) {
  const router = useRouter();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CustomerInput>({
    // Editing leaves addresses alone: they have their own actions on the profile.
    resolver: zodResolver(
      customer ? updateCustomerSchema : customerSchema,
    ) as unknown as Resolver<CustomerInput>,
    defaultValues: {
      type: customer?.type ?? "INDIVIDUAL",
      name: customer?.name ?? "",
      code: customer?.code ?? "",
      contactPerson: customer?.contactPerson ?? "",
      email: customer?.email ?? "",
      phone: customer?.phone ?? "",
      alternatePhone: customer?.alternatePhone ?? "",
      website: customer?.website ?? "",
      registrationNumber: customer?.registrationNumber ?? "",
      taxNumber: customer?.taxNumber ?? "",
      industry: customer?.industry ?? "",
      dateOfBirth: customer?.dateOfBirth ?? "",
      gender: customer?.gender ?? "",
      notes: customer?.notes ?? "",
      internalRemarks: customer?.internalRemarks ?? "",
      isActive: customer?.isActive ?? true,
      addresses: [],
    },
  });
  const addresses = useFieldArray({ control, name: "addresses" });
  const type = useWatch({ control, name: "type" });
  const watched = useWatch({ control, name: "addresses" });
  const active = useWatch({ control, name: "isActive" });
  const { failure, send } = useSubmit(setError);
  const [warning, setWarning] = useState<{ key: string; matches: CustomerDuplicate[] } | null>(
    null,
  );
  const business = type === "BUSINESS";

  const submit = handleSubmit(async (values) => {
    const contact = {
      email: values.email,
      phone: values.phone,
      taxNumber: values.taxNumber,
      excludeId: customer?.id,
    };
    const key = JSON.stringify(contact);
    // Warn once; saving again with the same contact details goes ahead.
    if (warning?.key !== key) {
      const found = await api<CustomerDuplicate[]>("POST", "/customers/duplicates", contact);
      if (found.success && found.data.length > 0) {
        setWarning({ key, matches: found.data });
        return;
      }
    }
    await send(
      () =>
        customer
          ? api<CustomerDetail>("PATCH", `/customers/${customer.id}`, values)
          : api<CustomerDetail>("POST", "/customers", values),
      customer ? "Customer saved" : "Customer added",
      (saved) => router.push(`/customers/${saved.id}` as Route),
    );
  });

  type TextName = Exclude<keyof CustomerInput, "addresses" | "isActive">;
  const text = (name: TextName, label: string, inputType = "text", placeholder?: string) => (
    <TextField
      id={name}
      label={label}
      type={inputType}
      placeholder={placeholder}
      error={errors[name]?.message}
      {...register(name)}
    />
  );

  return (
    <form noValidate method="post" onSubmit={submit} className="space-y-6">
      {failure && <FormAlert tone="error">{failure}</FormAlert>}

      <SectionCard title="Basic information">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <SelectField
            id="type"
            label="Customer type"
            options={CUSTOMER_TYPES.map((value) => [value, customerTypeLabels[value]])}
            {...register("type", {
              // Hidden fields must not keep values that could block saving.
              onChange: () => {
                for (const name of [
                  "contactPerson",
                  "website",
                  "registrationNumber",
                  "industry",
                  "dateOfBirth",
                  "gender",
                ] as const) {
                  setValue(name, "");
                }
              },
            })}
          />
          {text("name", business ? "Business / company name" : "Full name")}
          {text(
            "code",
            "Customer code",
            "text",
            nextCode ? `Automatic: ${nextCode}` : "Assigned automatically",
          )}
          {business && text("contactPerson", "Contact person")}
          {text("email", business ? "Business email" : "Email", "email")}
          {text("phone", "Phone number", "tel")}
          {text("alternatePhone", "Alternate phone number", "tel")}
        </div>
      </SectionCard>

      <SectionCard
        title={business ? "Business and tax information" : "Identification"}
        description="All optional."
      >
        <div className="grid items-start gap-4 md:grid-cols-2">
          {business ? (
            <>
              {text("registrationNumber", "Business registration number")}
              {text("taxNumber", "Tax / VAT / GST number")}
              {text("website", "Website", "text", "example.com")}
              {text("industry", "Industry")}
            </>
          ) : (
            <>
              {text("taxNumber", "Tax / identification number")}
              {text("dateOfBirth", "Date of birth", "date")}
              <SelectField
                id="gender"
                label="Gender"
                placeholder="Not specified"
                options={GENDERS.map((value) => [value, genderLabels[value]])}
                {...register("gender")}
              />
            </>
          )}
        </div>
      </SectionCard>

      {!customer && (
        <SectionCard
          title="Addresses"
          description="Optional. More can be added later."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                addresses.append({
                  ...emptyAddress,
                  isDefaultBilling: addresses.fields.length === 0,
                  isDefaultDelivery: addresses.fields.length === 0,
                })
              }
            >
              <Plus />
              Add address
            </Button>
          }
        >
          {addresses.fields.length === 0 && (
            <p className="text-muted-foreground text-sm">No addresses added.</p>
          )}
          <div className="divide-y">
            {addresses.fields.map((field, index) => (
              <div key={field.id} className="space-y-3 py-5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between">
                  <p className="type-overline text-muted-foreground">Address {index + 1}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => addresses.remove(index)}
                  >
                    <Trash2 />
                    Remove
                  </Button>
                </div>
                <AddressFields
                  prefix={`addresses-${index}-`}
                  register={(name) => register(`addresses.${index}.${name}`)}
                  error={(name) => errors.addresses?.[index]?.[name]?.message}
                  flags={{
                    isDefaultBilling: Boolean(watched?.[index]?.isDefaultBilling),
                    isDefaultDelivery: Boolean(watched?.[index]?.isDefaultDelivery),
                  }}
                  onFlags={(flags) => {
                    // Only one address can be each default.
                    watched?.forEach((_, other) => {
                      for (const flag of ["isDefaultBilling", "isDefaultDelivery"] as const) {
                        if (other === index) setValue(`addresses.${index}.${flag}`, flags[flag]);
                        else if (flags[flag]) setValue(`addresses.${other}.${flag}`, false);
                      }
                    });
                  }}
                />
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard title="Additional information">
        <div className="grid items-start gap-4 md:grid-cols-2">
          <TextareaField
            id="notes"
            label="Notes"
            error={errors.notes?.message}
            {...register("notes")}
          />
          <TextareaField
            id="internalRemarks"
            label="Internal remarks (for your team only)"
            error={errors.internalRemarks?.message}
            {...register("internalRemarks")}
          />
          <SelectField
            id="isActive"
            label="Customer status"
            options={[
              ["true", "Active"],
              ["false", "Inactive"],
            ]}
            value={String(active)}
            onChange={(event) => setValue("isActive", event.target.value === "true")}
          />
        </div>
      </SectionCard>

      {warning && (
        <FormAlert tone="info">
          <p className="font-bold">This may be a customer you already have.</p>
          <ul className="my-2 space-y-1">
            {warning.matches.map((match) => (
              <li key={match.id}>
                <Link
                  href={`/customers/${match.id}` as Route}
                  target="_blank"
                  className="font-bold underline"
                >
                  {match.name} ({match.code})
                </Link>{" "}
                has the same {match.matched.join(" and ")}
                {!match.isActive && " (inactive)"}
              </li>
            ))}
          </ul>
          <p>If they are different customers, save again to continue.</p>
        </FormAlert>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" size="lg">
          <Link href={(customer ? `/customers/${customer.id}` : "/customers") as Route}>
            Cancel
          </Link>
        </Button>
        <SubmitButton pending={isSubmitting}>
          {warning ? "Save anyway" : customer ? "Save changes" : "Add customer"}
        </SubmitButton>
      </div>
    </form>
  );
}
