import type { CustomerSummary } from "@rental/shared";
import { toast } from "sonner";
import { api } from "@/lib/api-client";

export async function setCustomerActive(customer: CustomerSummary, isActive: boolean) {
  const result = await api("PATCH", `/customers/${customer.id}/status`, { isActive });
  if (result.success) toast.success(`${customer.name} ${isActive ? "activated" : "deactivated"}`);
  else toast.error(result.error.message);
}
