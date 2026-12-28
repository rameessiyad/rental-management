import { z } from "zod";
import { COUNTRY_CODES } from "../countries";
import { optionalEmail, optionalPhone, optionalText } from "./fields";

const countries = new Set(COUNTRY_CODES);

export const branchSchema = z.object({
  name: z.string().trim().min(2, "Enter the branch name").max(100),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Enter a branch code")
    .max(20, "Use at most 20 characters")
    .regex(/^[A-Z0-9_-]+$/, "Use letters, numbers, hyphens or underscores"),
  contactPerson: optionalText(100),
  phone: optionalPhone,
  email: optionalEmail,
  addressLine1: optionalText(120),
  addressLine2: optionalText(120),
  country: z
    .string()
    .refine((code) => !code || countries.has(code), "Select a country")
    .optional(),
  state: optionalText(80),
  city: optionalText(80),
  postalCode: optionalText(20),
  isActive: z.boolean().optional(),
  isDefault: z.boolean().optional(),
});

export const updateBranchSchema = branchSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export const branchStatusSchema = z.object({ isActive: z.boolean() });

export type BranchInput = z.input<typeof branchSchema>;
export type BranchData = z.output<typeof branchSchema>;
export type UpdateBranchData = z.output<typeof updateBranchSchema>;
