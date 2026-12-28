import { z } from "zod";
import { MembershipStatus } from "../enums";
import { ROLE_KEYS } from "../rbac";
import { emailSchema, PASSWORD_MAX_LENGTH } from "./auth";

export const inviteStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Enter their full name").max(100),
  email: emailSchema,
  role: z.enum(ROLE_KEYS, "Select a role"),
  /** Empty for no particular branch. */
  branchId: z.union([z.uuid(), z.literal("")], "Select a branch"),
});

export const memberBranchSchema = z.object({ branchId: z.uuid().nullable() });

export const memberStatusSchema = z.object({ status: z.enum(MembershipStatus) });

export const invitationTokenSchema = z.object({ token: z.string().min(20).max(200) });

/**
 * An existing account proves ownership with its password. A new account chooses one, which
 * the API additionally holds to the password rules.
 */
export const acceptInvitationSchema = invitationTokenSchema.extend({
  password: z.string().min(1, "Enter your password").max(PASSWORD_MAX_LENGTH),
});

export type InviteStaffInput = z.input<typeof inviteStaffSchema>;
export type InviteStaffData = z.output<typeof inviteStaffSchema>;
export type AcceptInvitationData = z.output<typeof acceptInvitationSchema>;
