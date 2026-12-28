"use client";

import {
  bookingIsOpen,
  type BookingDetail,
  type BookingPage,
  type DocumentDetail,
  type DocumentSettings,
} from "@rental/shared";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { FormAlert } from "@/components/auth/form-alert";
import { LoadState } from "@/components/common/load-state";
import { NativeSelect } from "@/components/common/native-select";
import { QuotationForm } from "@/components/documents/quotation-form";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { useApi } from "@/lib/use-api";

/** Loads what the form starts from: an existing quotation, a booking, or nothing. */
export function QuotationEditor({ id, bookingId }: { id?: string; bookingId?: string }) {
  const router = useRouter();
  const settings = useApi<DocumentSettings>("/document-settings");
  const quotation = useApi<DocumentDetail>(id ? `/quotations/${id}` : null);
  const booking = useApi<BookingDetail>(bookingId ? `/bookings/${bookingId}` : null);
  const bookings = useApi<BookingPage>(!id && !bookingId ? "/bookings?pageSize=100" : null);

  const error = settings.error ?? quotation.error ?? booking.error;
  if (!settings.data || (id && !quotation.data) || (bookingId && !booking.data)) {
    return (
      <PageContainer>
        <PageHeader title="Quotation" />
        <LoadState
          error={error}
          onRetry={() => {
            void settings.reload();
            void quotation.reload();
            void booking.reload();
          }}
        />
      </PageContainer>
    );
  }
  if (booking.data && (!bookingIsOpen(booking.data.status) || booking.data.order)) {
    return (
      <PageContainer>
        <PageHeader title="Quotation" />
        <FormAlert tone="error">{booking.data.number} can no longer be quoted.</FormAlert>
      </PageContainer>
    );
  }

  const open = bookings.data?.items.filter((item) => bookingIsOpen(item.status)) ?? [];
  return (
    <>
      {open.length > 0 && (
        <PageContainer className="pb-0 lg:pb-0">
          <div className="panel flex flex-wrap items-center gap-3 p-4">
            <label htmlFor="from-booking" className="text-sm font-bold">
              Start from a booking
            </label>
            <div className="min-w-64 flex-1">
              <NativeSelect
                id="from-booking"
                value=""
                onChange={(event) =>
                  router.push(`/quotations/new?bookingId=${event.target.value}` as Route)
                }
              >
                <option value="">No, quote directly</option>
                {open.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.number} · {item.customerName}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
        </PageContainer>
      )}
      <QuotationForm
        key={id ?? bookingId ?? "new"}
        settings={settings.data}
        quotation={quotation.data ?? undefined}
        booking={booking.data ?? undefined}
      />
    </>
  );
}
