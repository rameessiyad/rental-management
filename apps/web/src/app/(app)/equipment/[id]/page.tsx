import type { Metadata } from "next";
import { EquipmentDetail } from "@/components/inventory/equipment-detail";

export const metadata: Metadata = { title: "Equipment" };

export default async function EquipmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EquipmentDetail id={encodeURIComponent(id)} />;
}
