import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata: Metadata = { title: "Rentals" };

export default function RentalsPage() {
  return <ModulePlaceholder slug="rentals" />;
}
