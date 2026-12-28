import type { Metadata } from "next";
import { BookingEdit } from "@/components/bookings/booking-edit";

export const metadata: Metadata = { title: "Edit booking" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingEdit id={encodeURIComponent(id)} />;
}
