import type { Metadata } from "next";
import { EquipmentFormPage } from "@/components/inventory/equipment-form";

export const metadata: Metadata = { title: "Add equipment" };

export default function NewEquipmentPage() {
  return <EquipmentFormPage />;
}
