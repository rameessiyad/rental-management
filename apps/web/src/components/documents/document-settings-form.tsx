"use client";

import { documentSettingsSchema, Permission, type DocumentSettings } from "@rental/shared";
import { useState } from "react";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { useSession } from "@/components/auth/session-provider";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { TextField } from "@/components/common/text-field";
import { TextareaField } from "@/components/common/textarea-field";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { useApi } from "@/lib/use-api";

function Form({ settings }: { settings: DocumentSettings }) {
  const { tenant } = useSession();
  const canEdit = !!tenant?.permissions.includes(Permission.TENANT_UPDATE);
  const [values, setValues] = useState({
    ...settings,
    quotationValidityDays: String(settings.quotationValidityDays),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const field = (key: keyof typeof values, label: string) => ({
    id: key,
    label,
    value: values[key],
    error: errors[key],
    disabled: !canEdit,
    onChange: (event: { target: { value: string } }) =>
      setValues({ ...values, [key]: event.target.value }),
  });

  function chooseLogo(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setValues((current) => ({ ...current, logo: String(reader.result) }));
    reader.readAsDataURL(file);
  }

  async function save() {
    const parsed = documentSettingsSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      return;
    }
    setErrors({});
    setSaving(true);
    const result = await api("PATCH", "/document-settings", values);
    setSaving(false);
    if (result.success) toast.success("Document settings saved");
    else toast.error(result.error.message);
  }

  return (
    <>
      {Object.keys(errors).length > 0 && (
        <FormAlert tone="error">Check the highlighted fields.</FormAlert>
      )}
      <SectionCard title="Tax" description="Applied to new quotations and orders.">
        <div className="grid items-start gap-4 md:grid-cols-3">
          <TextField {...field("taxName", "Tax name (VAT, GST…)")} />
          <TextField {...field("taxRate", "Rate (%)")} inputMode="decimal" />
          <TextField {...field("taxRegistrationNumber", "Registration number")} />
        </div>
      </SectionCard>
      <SectionCard title="Logo" description="PNG or JPEG, up to 60 KB.">
        <div className="flex flex-wrap items-center gap-4">
          {values.logo && (
            // A data URL, so there is nothing for the image optimiser to do.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={values.logo} alt="Company logo" className="max-h-16 max-w-40 rounded-md" />
          )}
          <input
            type="file"
            accept="image/png,image/jpeg"
            aria-label="Choose a logo"
            disabled={!canEdit}
            onChange={(event) => chooseLogo(event.target.files?.[0])}
          />
          {values.logo && canEdit && (
            <Button variant="ghost" size="sm" onClick={() => setValues({ ...values, logo: "" })}>
              Remove
            </Button>
          )}
        </div>
        {errors.logo && <p className="text-destructive mt-2 text-xs font-bold">{errors.logo}</p>}
      </SectionCard>
      <SectionCard title="Quotations">
        <div className="space-y-4">
          <div className="max-w-xs">
            <TextField {...field("quotationValidityDays", "Valid for (days)")} />
          </div>
          <TextareaField {...field("quotationTerms", "Default terms and conditions")} rows={6} />
        </div>
      </SectionCard>
      <SectionCard title="Rental agreement" description="Printed on rental orders.">
        <TextareaField {...field("rentalTerms", "Default rental terms")} rows={6} />
      </SectionCard>
      {canEdit && (
        <div className="flex justify-end">
          <Button disabled={saving} onClick={() => void save()}>
            Save settings
          </Button>
        </div>
      )}
    </>
  );
}

export function DocumentSettingsView() {
  const { data, error, reload } = useApi<DocumentSettings>("/document-settings");
  return (
    <PageContainer>
      <PageHeader
        title="Documents"
        description="Tax, logo and terms used on quotations and rental orders."
      />
      {data ? <Form settings={data} /> : <LoadState error={error} onRetry={() => void reload()} />}
    </PageContainer>
  );
}
