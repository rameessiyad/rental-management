import type { Metadata } from "next";
import { EditCustomerPage } from "@/components/customers/customer-form";

export const metadata: Metadata = { title: "Edit customer" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditCustomerPage id={encodeURIComponent(id)} />;
}
