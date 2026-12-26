import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata: Metadata = { title: "Equipment" };

export default function EquipmentPage() {
  return <ModulePlaceholder slug="equipment" />;
}
