import type { AuthUser, Permission, RoleKey, SessionContext, TenantSummary } from "@rental/shared";
import { db } from "../lib/prisma";

export interface TenantContext {
  id: string;
  name: string;
  slug: string;
  membershipId: string;
  role: RoleKey | null;
  permissions: Permission[];
}

export interface AuthContext {
  sessionId: string;
  user: AuthUser;
  tenant: TenantContext | null;
}

/** Memberships that currently grant access. */
export const usableMembership = { status: "ACTIVE", tenant: { status: "ACTIVE" } } as const;

/** Tenant-wide grants only; branch-scoped grants are not evaluated yet. */
export const tenantWideRoles = { where: { branchId: null }, include: { role: true } } as const;

export function roleKeyOf(grants: { role: { key: string | null } }[]): RoleKey | null {
  return (grants[0]?.role.key as RoleKey | undefined) ?? null;
}

export async function loadAuthContext(
  userId: string,
  sessionId: string,
): Promise<AuthContext | null> {
  const session = await db().session.findFirst({
    where: {
      id: sessionId,
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { status: "ACTIVE" },
    },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      activeMembership: {
        include: {
          tenant: true,
          roles: {
            where: { branchId: null },
            include: { role: { include: { permissions: { include: { permission: true } } } } },
          },
        },
      },
    },
  });
  if (!session) return null;

  const membership = session.activeMembership;
  const usable = membership?.status === "ACTIVE" && membership.tenant.status === "ACTIVE";

  return {
    sessionId: session.id,
    user: session.user,
    tenant: usable
      ? {
          id: membership.tenant.id,
          name: membership.tenant.name,
          slug: membership.tenant.slug,
          membershipId: membership.id,
          role: roleKeyOf(membership.roles),
          permissions: [
            ...new Set(
              membership.roles.flatMap(({ role }) =>
                role.permissions.map(({ permission }) => permission.key as Permission),
              ),
            ),
          ],
        }
      : null,
  };
}

export async function listTenants(userId: string): Promise<TenantSummary[]> {
  const memberships = await db().tenantMembership.findMany({
    where: { userId, ...usableMembership },
    orderBy: { createdAt: "asc" },
    include: { tenant: true, roles: tenantWideRoles },
  });
  return memberships.map(({ tenant, roles }) => ({
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    role: roleKeyOf(roles),
  }));
}

export async function toSessionContext(auth: AuthContext): Promise<SessionContext> {
  const { tenant, user } = auth;
  return {
    user,
    tenant: tenant && {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      role: tenant.role,
      permissions: tenant.permissions,
    },
    tenants: await listTenants(user.id),
  };
}
