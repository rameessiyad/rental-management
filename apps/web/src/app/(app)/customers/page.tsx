import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return <ModulePlaceholder slug="customers" />;
}
