import type { Metadata } from "next";
import { ReturnForm } from "@/components/fulfilment/return-form";

export const metadata: Metadata = { title: "Receive return" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const { orderId } = await searchParams;
  return <ReturnForm orderId={orderId && encodeURIComponent(orderId)} />;
}
