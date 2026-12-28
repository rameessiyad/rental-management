import type { Metadata } from "next";
import { NewCustomerPage } from "@/components/customers/customer-form";

export const metadata: Metadata = { title: "Add customer" };

export default function Page() {
  return <NewCustomerPage />;
}
