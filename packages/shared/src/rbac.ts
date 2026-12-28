// The permission catalogue and built-in roles. The `permissions` table is seeded by a
// migration; an API test fails if it drifts from this list.

export const Permission = {
  TENANT_READ: "tenant:read",
  TENANT_UPDATE: "tenant:update",
  BRANCH_READ: "branch:read",
  BRANCH_MANAGE: "branch:manage",
  MEMBER_READ: "member:read",
  MEMBER_MANAGE: "member:manage",
  ROLE_READ: "role:read",
  ROLE_ASSIGN: "role:assign",
  EQUIPMENT_READ: "equipment:read",
  EQUIPMENT_MANAGE: "equipment:manage",
  INVENTORY_ADJUST: "inventory:adjust",
  MAINTENANCE_MANAGE: "maintenance:manage",
  CUSTOMER_READ: "customer:read",
  CUSTOMER_MANAGE: "customer:manage",
  BOOKING_READ: "booking:read",
  BOOKING_MANAGE: "booking:manage",
  QUOTATION_READ: "quotation:read",
  QUOTATION_MANAGE: "quotation:manage",
  QUOTATION_APPROVE: "quotation:approve",
  ORDER_READ: "order:read",
  ORDER_MANAGE: "order:manage",
  DISPATCH_READ: "dispatch:read",
  DISPATCH_MANAGE: "dispatch:manage",
  RETURN_READ: "return:read",
  RETURN_MANAGE: "return:manage",
} as const;
export type Permission = (typeof Permission)[keyof typeof Permission];

export const ROLE_KEYS = ["owner", "admin", "manager", "staff"] as const;
export type RoleKey = (typeof ROLE_KEYS)[number];

export interface SystemRole {
  name: string;
  description: string;
  /** Higher ranks may manage lower ones. */
  rank: number;
  permissions: readonly Permission[];
}

export const SYSTEM_ROLES: Record<RoleKey, SystemRole> = {
  owner: {
    name: "Owner",
    description: "Full control of the company workspace",
    rank: 4,
    permissions: Object.values(Permission),
  },
  admin: {
    name: "Admin",
    description: "Manages the company, its branches and its team",
    rank: 3,
    permissions: Object.values(Permission),
  },
  manager: {
    name: "Manager",
    description: "Runs day-to-day branch operations",
    rank: 2,
    permissions: [
      Permission.TENANT_READ,
      Permission.BRANCH_READ,
      Permission.BRANCH_MANAGE,
      Permission.MEMBER_READ,
      Permission.ROLE_READ,
      Permission.EQUIPMENT_READ,
      Permission.EQUIPMENT_MANAGE,
      Permission.INVENTORY_ADJUST,
      Permission.MAINTENANCE_MANAGE,
      Permission.CUSTOMER_READ,
      Permission.CUSTOMER_MANAGE,
      Permission.BOOKING_READ,
      Permission.BOOKING_MANAGE,
      Permission.QUOTATION_READ,
      Permission.QUOTATION_MANAGE,
      Permission.QUOTATION_APPROVE,
      Permission.ORDER_READ,
      Permission.ORDER_MANAGE,
      Permission.DISPATCH_READ,
      Permission.DISPATCH_MANAGE,
      Permission.RETURN_READ,
      Permission.RETURN_MANAGE,
    ],
  },
  staff: {
    name: "Staff",
    description: "Works within the branches",
    rank: 1,
    permissions: [
      Permission.TENANT_READ,
      Permission.BRANCH_READ,
      Permission.EQUIPMENT_READ,
      Permission.CUSTOMER_READ,
      Permission.BOOKING_READ,
      Permission.BOOKING_MANAGE,
      Permission.QUOTATION_READ,
      Permission.QUOTATION_MANAGE,
      Permission.ORDER_READ,
      Permission.DISPATCH_READ,
      Permission.DISPATCH_MANAGE,
      Permission.RETURN_READ,
      Permission.RETURN_MANAGE,
    ],
  },
};
