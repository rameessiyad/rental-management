import type { Metadata } from "next";
import { IncidentsView } from "@/components/fulfilment/incidents-view";

export const metadata: Metadata = { title: "Damage and missing" };

export default function Page() {
  return <IncidentsView />;
}
