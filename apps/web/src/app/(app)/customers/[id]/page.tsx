import type { Metadata } from "next";
import { CustomerProfile } from "@/components/customers/customer-detail";

export const metadata: Metadata = { title: "Customer" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerProfile id={encodeURIComponent(id)} />;
}
