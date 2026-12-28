import type { Metadata } from "next";
import { DispatchForm } from "@/components/fulfilment/dispatch-form";

export const metadata: Metadata = { title: "New dispatch" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const { orderId } = await searchParams;
  return <DispatchForm orderId={orderId && encodeURIComponent(orderId)} />;
}
