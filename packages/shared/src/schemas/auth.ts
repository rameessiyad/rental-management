import { z } from "zod";
import { workspaceSchema } from "./tenant";

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

/** Shown as a live checklist by the web app and enforced by the API. */
export const passwordRequirements = [
  {
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    test: (value: string) => value.length >= PASSWORD_MIN_LENGTH,
  },
  { label: "A letter", test: (value: string) => /\p{L}/u.test(value) },
  { label: "A number", test: (value: string) => /\d/.test(value) },
] as const;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your work email")
  .max(254, "Email address is too long")
  .pipe(z.email("Enter a valid email address"));

export const newPasswordSchema = z
  .string()
  .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`)
  .superRefine((value, context) => {
    const unmet = passwordRequirements.find((requirement) => !requirement.test(value));
    if (unmet) {
      context.addIssue({ code: "custom", message: `Password needs: ${unmet.label.toLowerCase()}` });
    }
  });

const passwordsMatch = {
  check: (value: { password: string; confirmPassword: string }) =>
    value.password === value.confirmPassword,
  params: { path: ["confirmPassword"], message: "Passwords do not match" },
};

export const loginSchema = z.object({
  email: emailSchema,
  // Strength rules apply when a password is chosen, not when it is checked.
  password: z.string().min(1, "Enter your password").max(PASSWORD_MAX_LENGTH),
  remember: z.boolean().default(false),
});

const personalShape = {
  fullName: z.string().trim().min(2, "Enter your full name").max(100),
  email: emailSchema,
  password: newPasswordSchema,
  confirmPassword: z.string().min(1, "Confirm your password"),
};

export const personalInfoSchema = z
  .object(personalShape)
  .refine(passwordsMatch.check, passwordsMatch.params);

/** `workspace` creates the company in the same transaction as the account. */
export const registerSchema = z
  .object({ ...personalShape, workspace: workspaceSchema.optional() })
  .refine(passwordsMatch.check, passwordsMatch.params);

export const emailOnlySchema = z.object({ email: emailSchema });

export const resetPasswordFormSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine(passwordsMatch.check, passwordsMatch.params);

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your password"),
  })
  .refine(passwordsMatch.check, passwordsMatch.params);

export type LoginInput = z.input<typeof loginSchema>;
export type LoginData = z.output<typeof loginSchema>;
export type PersonalInfoInput = z.input<typeof personalInfoSchema>;
export type RegisterData = z.output<typeof registerSchema>;
export type ResetPasswordData = z.output<typeof resetPasswordSchema>;
export type ResetPasswordFormInput = z.input<typeof resetPasswordFormSchema>;
export type EmailOnlyInput = z.input<typeof emailOnlySchema>;
