import type { MembershipStatus } from "../enums";
import type { Permission, RoleKey } from "../rbac";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
}

export interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  role: RoleKey | null;
}

/** What the signed-in browser knows about itself. Returned by every sign-in style call. */
export interface SessionContext {
  user: AuthUser;
  /** The active company, or null when the account does not belong to one. */
  tenant: (TenantSummary & { permissions: Permission[] }) | null;
  tenants: TenantSummary[];
}

export interface BusinessTypeOption {
  key: string;
  name: string;
  description: string;
}

export interface BranchSummary {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
}

export interface BranchDetail extends BranchSummary {
  isDefault: boolean;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TenantProfile {
  id: string;
  name: string;
  slug: string;
  country: string | null;
  currency: string | null;
  contactPhone: string | null;
  alternatePhone: string | null;
  businessEmail: string | null;
  website: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  customerCodePrefix: string;
  bookingHoldHours: number;
  businessTypes: string[];
  branches: BranchSummary[];
}

export interface MemberSummary {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  role: RoleKey | null;
  status: MembershipStatus;
  branchId: string | null;
  branchName: string | null;
  joinedAt: string;
}

/** An invitation that has not been accepted or revoked. */
export interface InvitationSummary {
  id: string;
  fullName: string;
  email: string;
  role: RoleKey | null;
  branchId: string | null;
  branchName: string | null;
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
  expired: boolean;
}

export interface InvitationCreated {
  invitation: InvitationSummary;
  /** False when no mail server is configured, so nothing was delivered. */
  emailConfigured: boolean;
}

/** What the holder of a valid invitation link is shown before accepting. */
export interface InvitationPreview {
  companyName: string;
  email: string;
  fullName: string;
  roleName: string;
  branchName: string | null;
  accountExists: boolean;
}

export interface RoleSummary {
  key: string | null;
  name: string;
  permissions: string[];
}
