import { z } from "zod";
import { COUNTRY_CODES } from "../countries";
import { ROLE_KEYS } from "../rbac";
import { optionalEmail, optionalPhone, optionalText } from "./fields";

const currencies = new Set(Intl.supportedValuesOf("currency"));
const countries = new Set(COUNTRY_CODES);

const companyShape = {
  name: z.string().trim().min(2, "Enter your company name").max(100),
  country: z.string().refine((code) => countries.has(code), "Select a country"),
  currency: z.string().refine((code) => currencies.has(code), "Select a currency"),
  contactPhone: optionalPhone,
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

/** The company profile form. Registration details plus everything editable later. */
export const companyProfileSchema = z.object({
  ...companyShape,
  businessTypes: businessTypesSchema,
  businessEmail: optionalEmail,
  alternatePhone: optionalPhone,
  website: z
    .string()
    .trim()
    .max(200)
    .transform((value) => (!value || /^https?:\/\//i.test(value) ? value : `https://${value}`))
    .refine(
      (value) =>
        !value ||
        z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).safeParse(value).success,
      "Enter a valid website address",
    )
    .optional(),
  addressLine1: optionalText(120),
  addressLine2: optionalText(120),
  city: optionalText(80),
  state: optionalText(80),
  postalCode: optionalText(20),
});

export const updateTenantSchema = companyProfileSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const switchTenantSchema = z.object({ tenantId: z.uuid() });

export const assignRoleSchema = z.object({ role: z.enum(ROLE_KEYS) });

export type CompanyProfileInput = z.input<typeof companyProfileSchema>;
export type CompanyProfileData = z.output<typeof companyProfileSchema>;
export type CompanyInput = z.input<typeof companySchema>;
export type BusinessSelectionInput = z.input<typeof businessSelectionSchema>;
export type WorkspaceData = z.output<typeof workspaceSchema>;
export type UpdateTenantData = z.output<typeof updateTenantSchema>;
