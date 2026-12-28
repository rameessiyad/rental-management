import type { Metadata } from "next";
import { DispatchProfile } from "@/components/fulfilment/dispatch-detail";

export const metadata: Metadata = { title: "Dispatch" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DispatchProfile id={encodeURIComponent(id)} />;
}
