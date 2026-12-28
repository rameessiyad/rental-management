import type { Metadata } from "next";
import { EquipmentList } from "@/components/inventory/equipment-list";

export const metadata: Metadata = { title: "Equipment" };

export default function EquipmentPage() {
  return <EquipmentList />;
}
