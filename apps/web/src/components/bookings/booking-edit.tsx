"use client";

import type { BookingDetail } from "@rental/shared";
import { BookingForm } from "@/components/bookings/booking-form";
import { LoadState } from "@/components/common/load-state";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { useApi } from "@/lib/use-api";

export function BookingEdit({ id }: { id: string }) {
  const { data, error, reload } = useApi<BookingDetail>(`/bookings/${id}`);
  if (data) return <BookingForm booking={data} />;
  return (
    <PageContainer>
      <PageHeader title="Edit booking" />
      <LoadState error={error} onRetry={() => void reload()} />
    </PageContainer>
  );
}
