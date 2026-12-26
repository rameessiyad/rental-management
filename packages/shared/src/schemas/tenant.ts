import { z } from "zod";
import { COUNTRY_CODES } from "../countries";
import { ROLE_KEYS } from "../rbac";

const currencies = new Set(Intl.supportedValuesOf("currency"));
const countries = new Set(COUNTRY_CODES);

const companyShape = {
  name: z.string().trim().min(2, "Enter your company name").max(100),
  country: z.string().refine((code) => countries.has(code), "Select a country"),
  currency: z.string().refine((code) => currencies.has(code), "Select a currency"),
  contactPhone: z
    .string()
    .trim()
    .max(30)
    .regex(/^$|^\+?[\d\s().-]{6,}$/, "Enter a valid phone number")
    .optional(),
};

export const companySchema = z.object(companyShape);

// Keys are validated against the business_types table, so new types need no code change.
const businessTypesSchema = z
  .array(z.string().min(1).max(60))
  .min(1, "Choose at least one business type")
  .max(30)
  .transform((keys) => [...new Set(keys)]);

export const businessSelectionSchema = z.object({ businessTypes: businessTypesSchema });

export const workspaceSchema = z.object({ ...companyShape, businessTypes: businessTypesSchema });

export const updateTenantSchema = z
  .object({ ...companyShape, businessTypes: businessTypesSchema })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const switchTenantSchema = z.object({ tenantId: z.uuid() });

export const assignRoleSchema = z.object({ role: z.enum(ROLE_KEYS) });

export type CompanyInput = z.input<typeof companySchema>;
export type BusinessSelectionInput = z.input<typeof businessSelectionSchema>;
export type WorkspaceData = z.output<typeof workspaceSchema>;
export type UpdateTenantData = z.output<typeof updateTenantSchema>;
