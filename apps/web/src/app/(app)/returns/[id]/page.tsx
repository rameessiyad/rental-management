import type { Metadata } from "next";
import { ReturnProfile } from "@/components/fulfilment/return-detail";

export const metadata: Metadata = { title: "Return" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReturnProfile id={encodeURIComponent(id)} />;
}
