import type { Metadata } from "next";
import { BookingProfile } from "@/components/bookings/booking-detail";

export const metadata: Metadata = { title: "Booking" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingProfile id={encodeURIComponent(id)} />;
}
