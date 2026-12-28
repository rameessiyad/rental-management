import type { Metadata } from "next";
import { BookingForm } from "@/components/bookings/booking-form";

export const metadata: Metadata = { title: "New booking" };

export default function Page() {
  return <BookingForm />;
}
