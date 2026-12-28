// Optional form fields: an empty string means "clear it", undefined means "leave it alone".

import { z } from "zod";

export const optionalText = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters`).optional();

export const optionalPhone = z
  .string()
  .trim()
  .max(30)
  .regex(/^$|^\+?[\d\s().-]{6,}$/, "Enter a valid phone number")
  .optional();

export const optionalWebsite = z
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
  .optional();

export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email address is too long")
  .refine((value) => !value || z.email().safeParse(value).success, "Enter a valid email address")
  .optional();
