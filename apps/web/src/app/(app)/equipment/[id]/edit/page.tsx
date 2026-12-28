import type { Metadata } from "next";
import { EquipmentFormPage } from "@/components/inventory/equipment-form";

export const metadata: Metadata = { title: "Edit equipment" };

export default async function EditEquipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EquipmentFormPage id={encodeURIComponent(id)} />;
}
