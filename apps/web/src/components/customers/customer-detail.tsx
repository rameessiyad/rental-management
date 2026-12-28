"use client";

import { Permission, type CustomerAddressDetail, type CustomerDetail } from "@rental/shared";
import { MapPin, Pencil, Plus, Power, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session-provider";
import { ConfirmDialog, type Confirmation } from "@/components/common/confirm-dialog";
import { DetailList } from "@/components/common/detail-list";
import { EmptyState } from "@/components/common/empty-state";
import { LoadState } from "@/components/common/load-state";
import { SectionCard } from "@/components/common/section-card";
import { AddressDialog } from "@/components/customers/address-dialog";
import { setCustomerActive } from "@/components/customers/customer-actions";
import { ActiveBadge } from "@/components/inventory/badges";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api-client";
import { addressLines, addressTypeLabels, customerTypeLabels, genderLabels } from "@/lib/customers";
import { formatDate } from "@/lib/intl";
import { useApi } from "@/lib/use-api";

export function CustomerProfile({ id }: { id: string }) {
  const { tenant } = useSession();
  const router = useRouter();
  const { data: customer, error, reload } = useApi<CustomerDetail>(`/customers/${id}`);
  // `undefined` is closed; `null` is a new address.
  const [editing, setEditing] = useState<CustomerAddressDetail | null | undefined>(undefined);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const canManage = tenant?.permissions.includes(Permission.CUSTOMER_MANAGE);

  if (!customer) {
    return (
      <PageContainer>
        <PageHeader title="Customer" />
        <LoadState error={error} onRetry={() => void reload()} />
      </PageContainer>
    );
  }

  const business = customer.type === "BUSINESS";

  async function toggle(current: CustomerDetail) {
    await setCustomerActive(current, !current.isActive);
    await reload();
  }

  async function removeAddress(address: CustomerAddressDetail) {
    const result = await api("DELETE", `/customers/${id}/addresses/${address.id}`);
    if (result.success) toast.success("Address removed");
    else toast.error(result.error.message);
    await reload();
  }

  async function remove() {
    const result = await api("DELETE", `/customers/${id}`);
    if (result.success) {
      toast.success("Customer deleted");
      router.push("/customers" as Route);
    } else {
      toast.error(result.error.message);
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title={customer.name}
        description={`${customer.code} · ${customerTypeLabels[customer.type]} customer`}
        actions={
          canManage && (
            <>
              <Button asChild>
                <Link href={`/customers/${id}/edit` as Route}>
                  <Pencil />
                  Edit
                </Link>
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  customer.isActive
                    ? setConfirmation({
                        title: `Deactivate ${customer.name}?`,
                        description:
                          "They will not be offered for new rentals. Their record is kept.",
                        action: "Deactivate",
                        run: () => toggle(customer),
                      })
                    : void toggle(customer)
                }
              >
                <Power />
                {customer.isActive ? "Deactivate" : "Activate"}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  setConfirmation({
                    title: `Delete ${customer.name}?`,
                    description:
                      "This permanently removes the customer and their addresses. To keep the record, deactivate them instead.",
                    action: "Delete",
                    run: remove,
                  })
                }
              >
                <Trash2 />
                Delete
              </Button>
            </>
          )
        }
      />
      <ActiveBadge active={customer.isActive} />

      <Tabs defaultValue="overview">
        <TabsList className="max-w-full overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="addresses">Addresses</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="notes">Notes</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <SectionCard title="Contact">
              <DetailList
                items={[
                  ...(business
                    ? ([["Contact person", customer.contactPerson]] as [string, string | null][])
                    : []),
                  ["Email", customer.email],
                  ["Phone", customer.phone],
                  ["Alternate phone", customer.alternatePhone],
                ]}
              />
            </SectionCard>
            <SectionCard title={business ? "Business information" : "Identification"}>
              <DetailList
                items={
                  business
                    ? [
                        ["Registration number", customer.registrationNumber],
                        ["Tax / VAT / GST number", customer.taxNumber],
                        ["Website", customer.website],
                        ["Industry", customer.industry],
                      ]
                    : [
                        ["Tax / identification number", customer.taxNumber],
                        ["Date of birth", customer.dateOfBirth && formatDate(customer.dateOfBirth)],
                        ["Gender", customer.gender && genderLabels[customer.gender]],
                      ]
                }
              />
            </SectionCard>
          </div>
        </TabsContent>

        <TabsContent value="addresses" className="space-y-4">
          {canManage && (
            <Button size="sm" onClick={() => setEditing(null)}>
              <Plus />
              Add address
            </Button>
          )}
          {customer.addresses.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={MapPin}
                title="No addresses"
                description="Add where to bill and where to deliver."
              />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {customer.addresses.map((address) => (
                <div key={address.id} className="panel flex flex-col gap-3 p-5">
                  <p className="type-section">{addressTypeLabels[address.type]}</p>
                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    {address.isDefaultBilling && (
                      <span className="bg-secondary rounded-md px-2 py-1">Default billing</span>
                    )}
                    {address.isDefaultDelivery && (
                      <span className="bg-secondary rounded-md px-2 py-1">Default delivery</span>
                    )}
                  </div>
                  <address className="flex-1 text-sm not-italic">
                    {addressLines(address).map((line) => (
                      <span key={line} className="block">
                        {line}
                      </span>
                    ))}
                  </address>
                  {canManage && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditing(address)}>
                        <Pencil />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setConfirmation({
                            title: "Remove this address?",
                            description:
                              "If it is a default, another address takes over automatically.",
                            action: "Remove",
                            run: () => removeAddress(address),
                          })
                        }
                      >
                        <Trash2 />
                        Remove
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="activity">
          <SectionCard
            title="Record history"
            description="Rentals and payments are not tracked yet."
          >
            <DetailList
              items={[
                ["Created", formatDate(customer.createdAt)],
                ["Created by", customer.createdBy],
                ["Last updated", formatDate(customer.updatedAt)],
              ]}
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="notes">
          <div className="grid items-start gap-6 xl:grid-cols-2">
            {(
              [
                ["Notes", customer.notes],
                ["Internal remarks", customer.internalRemarks],
              ] as const
            ).map(([title, value]) => (
              <SectionCard key={title} title={title}>
                <p className="text-sm break-words whitespace-pre-wrap">{value ?? "—"}</p>
              </SectionCard>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {editing !== undefined && (
        <AddressDialog
          customerId={id}
          address={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => void reload()}
        />
      )}
      <ConfirmDialog request={confirmation} onClose={() => setConfirmation(null)} />
    </PageContainer>
  );
}
