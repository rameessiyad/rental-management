import type { Metadata } from "next";
import { AvailabilityCalendar } from "@/components/bookings/availability-calendar";

export const metadata: Metadata = { title: "Availability" };

export default function Page() {
  return <AvailabilityCalendar />;
}
