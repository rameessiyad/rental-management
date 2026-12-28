import { API_PREFIX, type OrderStatus, type QuotationStatus } from "@rental/shared";
import { api } from "@/lib/api-client";

export type DocumentKind = "quotation" | "order";

export const documentKinds = {
  quotation: { one: "Quotation", many: "Quotations", path: "/quotations" },
  order: { one: "Rental order", many: "Rental orders", path: "/rental-orders" },
} as const;

/** Everything that can be shown and printed as a PDF. */
export const pdfKinds = {
  quotation: { one: "Quotation", path: "/quotations" },
  order: { one: "Rental order", path: "/rental-orders" },
  dispatch: { one: "Delivery note", path: "/dispatches" },
  return: { one: "Return note", path: "/returns" },
} as const;
export type PdfKind = keyof typeof pdfKinds;

export const documentStatusLabels: Record<QuotationStatus | OrderStatus, string> = {
  DRAFT: "Draft",
  SENT: "Sent",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
  CONVERTED: "Converted",
  CONFIRMED: "Confirmed",
  READY_FOR_DISPATCH: "Ready for dispatch",
  PARTIALLY_DISPATCHED: "Partially dispatched",
  DISPATCHED: "Dispatched",
  PARTIALLY_RETURNED: "Partially returned",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

/** Fetched rather than linked to, so that an expired session is renewed first. */
export async function fetchPdf(kind: PdfKind, id: string) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const url = `${API_PREFIX}${pdfKinds[kind].path}/${id}/pdf?tz=${encodeURIComponent(zone)}`;
  let response = await fetch(url, { credentials: "same-origin" });
  if (response.status === 401) {
    await api("GET", "/auth/me");
    response = await fetch(url, { credentials: "same-origin" });
  }
  if (!response.ok) throw new Error("The document could not be generated");
  return response.blob();
}
