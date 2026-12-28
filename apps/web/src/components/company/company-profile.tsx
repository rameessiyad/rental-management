"use client";

import { Permission, type BusinessTypeOption, type TenantProfile } from "@rental/shared";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { DetailList } from "@/components/common/detail-list";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { CompanyForm } from "@/components/company/company-form";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { countryName } from "@/lib/intl";
import { useApi } from "@/lib/use-api";

export function CompanyProfile() {
  const { tenant } = useSession();
  const profile = useApi<TenantProfile>("/tenants/current");
  const types = useApi<BusinessTypeOption[]>("/business-types");
  // The saved response is shown straight away, without waiting for a refetch.
  const [saved, setSaved] = useState<TenantProfile | null>(null);
  const [editing, setEditing] = useState(false);

  const company = saved ?? profile.data;
  const canEdit = tenant?.permissions.includes(Permission.TENANT_UPDATE);

  return (
    <PageContainer>
      <PageHeader
        title="Company profile"
        description="The details your business operates under."
        actions={
          canEdit &&
          !editing &&
          company &&
          types.data && (
            <Button onClick={() => setEditing(true)}>
              <Pencil />
              Edit details
            </Button>
          )
        }
      />

      {!company || !types.data ? (
        <LoadState
          error={profile.error ?? types.error}
          onRetry={() => {
            void profile.reload();
            void types.reload();
          }}
        />
      ) : editing ? (
        <CompanyForm
          company={company}
          types={types.data}
          onCancel={() => setEditing(false)}
          onSaved={(next) => {
            setSaved(next);
            setEditing(false);
          }}
        />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <SectionCard title="Company">
            <DetailList
              items={[
                ["Company name", company.name],
                ["Website", company.website],
                ["Country", countryName(company.country)],
                ["Currency", company.currency],
                ["Customer code prefix", company.customerCodePrefix],
                [
                  "Pending booking hold",
                  company.bookingHoldHours ? `${company.bookingHoldHours} hours` : "Holds nothing",
                ],
                [
                  "Business categories",
                  types.data
                    .filter((type) => company.businessTypes.includes(type.key))
                    .map((type) => type.name)
                    .join(", "),
                ],
              ]}
            />
          </SectionCard>
          <SectionCard title="Contact and address">
            <DetailList
              items={[
                ["Business email", company.businessEmail],
                ["Contact number", company.contactPhone],
                ["Alternate number", company.alternatePhone],
                [
                  "Address",
                  [company.addressLine1, company.addressLine2].filter(Boolean).join(", "),
                ],
                ["City", company.city],
                ["State", company.state],
                ["Postal code", company.postalCode],
              ]}
            />
          </SectionCard>
        </div>
      )}
    </PageContainer>
  );
}
