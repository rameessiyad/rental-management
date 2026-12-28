import { z } from "zod";
import { COUNTRY_CODES } from "../countries";
import { paginationQuerySchema } from "./common";
import { optionalEmail, optionalPhone, optionalText, optionalWebsite } from "./fields";

export const CUSTOMER_TYPES = ["INDIVIDUAL", "BUSINESS"] as const;
export const GENDERS = ["MALE", "FEMALE", "OTHER"] as const;
export const ADDRESS_TYPES = ["BILLING", "DELIVERY", "OTHER"] as const;
export const CUSTOMER_SORTS = ["name", "code", "newest"] as const;

export type CustomerType = (typeof CUSTOMER_TYPES)[number];
export type Gender = (typeof GENDERS)[number];
export type AddressType = (typeof ADDRESS_TYPES)[number];

const countries = new Set(COUNTRY_CODES);

export const addressSchema = z.object({
  type: z.enum(ADDRESS_TYPES),
  addressLine1: z.string().trim().min(1, "Enter the street address").max(120),
  addressLine2: optionalText(120),
  city: z.string().trim().min(1, "Enter the city").max(80),
  state: optionalText(80),
  country: z.string().refine((code) => countries.has(code), "Select a country"),
  postalCode: optionalText(20),
  isDefaultBilling: z.boolean().optional(),
  isDefaultDelivery: z.boolean().optional(),
});

export const updateAddressSchema = addressSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

const customerShape = {
  type: z.enum(CUSTOMER_TYPES),
  name: z.string().trim().min(2, "Enter the customer’s name").max(120),
  /** Left empty, the next company code is assigned when saving. */
  code: z
    .string()
    .trim()
    .toUpperCase()
    .max(30, "Use at most 30 characters")
    .regex(/^[A-Z0-9_/-]*$/, "Use letters, numbers, hyphens, slashes or underscores")
    .optional(),
  contactPerson: optionalText(100),
  email: optionalEmail,
  phone: optionalPhone,
  alternatePhone: optionalPhone,
  website: optionalWebsite,
  registrationNumber: optionalText(60),
  taxNumber: z.string().trim().toUpperCase().max(60).optional(),
  industry: optionalText(80),
  dateOfBirth: z
    .union([z.literal(""), z.iso.date("Enter a valid date")])
    .refine((value) => !value || value <= new Date().toISOString().slice(0, 10), {
      message: "Cannot be in the future",
    })
    .optional(),
  gender: z.union([z.literal(""), z.enum(GENDERS)]).optional(),
  notes: optionalText(2000),
  internalRemarks: optionalText(2000),
  isActive: z.boolean().optional(),
};

export const customerSchema = z.object({
  ...customerShape,
  addresses: z.array(addressSchema).max(20).optional(),
});

export const updateCustomerSchema = z
  .object(customerShape)
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const customerStatusSchema = z.object({ isActive: z.boolean() });

export const customerListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  type: z.enum(CUSTOMER_TYPES).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  sort: z.enum(CUSTOMER_SORTS).default("name"),
});

export const customerLookupQuerySchema = z.object({
  search: z.string().trim().max(120).default(""),
  includeInactive: z.enum(["true", "false"]).optional(),
});

export const duplicateCheckSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).optional(),
  phone: z.string().trim().max(30).optional(),
  taxNumber: z.string().trim().toUpperCase().max(60).optional(),
  excludeId: z.uuid().optional(),
});

export type CustomerInput = z.input<typeof customerSchema>;
export type CustomerData = z.output<typeof customerSchema>;
export type UpdateCustomerData = z.output<typeof updateCustomerSchema>;
export type AddressInput = z.input<typeof addressSchema>;
export type AddressData = z.output<typeof addressSchema>;
export type UpdateAddressData = z.output<typeof updateAddressSchema>;
export type CustomerListQuery = z.output<typeof customerListQuerySchema>;
export type DuplicateCheckData = z.output<typeof duplicateCheckSchema>;
