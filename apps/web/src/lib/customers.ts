import type { AddressType, CustomerAddressDetail, CustomerType, Gender } from "@rental/shared";
import { countryName } from "@/lib/intl";

export const customerTypeLabels: Record<CustomerType, string> = {
  INDIVIDUAL: "Individual",
  BUSINESS: "Business",
};

export const addressTypeLabels: Record<AddressType, string> = {
  BILLING: "Billing",
  DELIVERY: "Shipping / delivery",
  OTHER: "Other",
};

export const genderLabels: Record<Gender, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Other",
};

export const addressLines = (address: CustomerAddressDetail) =>
  [
    address.addressLine1,
    address.addressLine2,
    [address.city, address.state, address.postalCode].filter(Boolean).join(", "),
    countryName(address.country),
  ].filter(Boolean) as string[];
