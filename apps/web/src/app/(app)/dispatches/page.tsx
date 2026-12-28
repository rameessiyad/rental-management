import type { Metadata } from "next";
import { MovementList } from "@/components/fulfilment/movement-list";

export const metadata: Metadata = { title: "Dispatch" };

export default function Page() {
  return <MovementList kind="dispatch" />;
}
