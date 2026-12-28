import type { AddressType, CustomerType, Gender } from "../schemas/customer";

/** What lists and lookups show: enough to identify and reach someone, nothing more. */
export interface CustomerSummary {
  id: string;
  type: CustomerType;
  code: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  /** From the default billing address. */
  city: string | null;
  isActive: boolean;
}

export interface CustomerAddressDetail {
  id: string;
  type: AddressType;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  country: string;
  postalCode: string | null;
  isDefaultBilling: boolean;
  isDefaultDelivery: boolean;
}

export interface CustomerDetail extends CustomerSummary {
  alternatePhone: string | null;
  website: string | null;
  registrationNumber: string | null;
  taxNumber: string | null;
  industry: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  notes: string | null;
  internalRemarks: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  addresses: CustomerAddressDetail[];
}

export interface CustomerPage {
  items: CustomerSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CustomerDuplicate {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  matched: ("email" | "phone" | "tax number")[];
}
