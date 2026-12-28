import type { OrderStatus, QuotationStatus } from "../schemas/document";
import type { RatePeriod } from "../schemas/inventory";

/** A quotation or a rental order: they are the same document at different stages. */
export interface DocumentSummary<Status = QuotationStatus | OrderStatus> {
  id: string;
  number: string;
  status: Status;
  customerId: string;
  customerName: string;
  branchId: string;
  branchName: string;
  startAt: string;
  endAt: string;
  /** Quotations only. */
  quotationDate: string | null;
  validUntil: string | null;
  grandTotal: string;
  createdAt: string;
}

export interface DocumentLine {
  equipmentId: string;
  name: string;
  code: string;
  description: string | null;
  quantity: number;
  rate: string;
  ratePeriod: RatePeriod;
  rateUnits: number;
  gross: string;
  discount: string;
  amount: string;
  /** Rental orders only. */
  dispatched?: number;
  returned?: number;
  /** Open quotations only: what could be supplied for the period now. */
  available: number | null;
}

export interface DocumentLink {
  id: string;
  number: string;
}

export interface DocumentDetail<
  Status = QuotationStatus | OrderStatus,
> extends DocumentSummary<Status> {
  customerCode: string;
  customerPhone: string | null;
  customerEmail: string | null;
  items: DocumentLine[];
  charges: { label: string; amount: string }[];
  subtotal: string;
  itemDiscount: string;
  discount: string;
  chargesTotal: string;
  taxName: string;
  taxRate: string;
  taxAmount: string;
  total: string;
  securityDeposit: string;
  notes: string | null;
  terms: string | null;
  createdBy: string;
  booking: DocumentLink | null;
  quotation: DocumentLink | null;
  order: DocumentLink | null;
  history: { to: Status; by: string | null; at: string }[];
  /** Rental orders only. */
  dispatches?: DocumentLink[];
  returns?: DocumentLink[];
}

export interface DocumentPage<Status = QuotationStatus | OrderStatus> {
  items: DocumentSummary<Status>[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DocumentSettings {
  taxName: string;
  taxRate: string;
  taxRegistrationNumber: string;
  quotationValidityDays: number;
  quotationTerms: string;
  rentalTerms: string;
  logo: string;
}
