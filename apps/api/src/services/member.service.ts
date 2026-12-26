import { SYSTEM_ROLES, type MemberSummary, type RoleKey, type RoleSummary } from "@rental/shared";
import { HttpError } from "../lib/http-error";
import { db } from "../lib/prisma";
import { roleKeyOf, tenantWideRoles, type TenantContext } from "./context.service";

export async function listMembers({ id: tenantId }: TenantContext): Promise<MemberSummary[]> {
  const memberships = await db().tenantMembership.findMany({
    where: { tenantId },
    orderBy: { createdAt: "asc" },
    include: { user: true, roles: tenantWideRoles },
  });
  return memberships.map(({ id, user, roles }) => ({
    membershipId: id,
    userId: user.id,
    fullName: user.fullName,
    email: user.email,
    role: roleKeyOf(roles),
  }));
}

export async function listRoles({ id: tenantId }: TenantContext): Promise<RoleSummary[]> {
  const roles = await db().role.findMany({
    where: { tenantId },
    include: { permissions: { include: { permission: true } } },
  });
  return roles.map((role) => ({
    key: role.key,
    name: role.name,
    permissions: role.permissions.map(({ permission }) => permission.key).sort(),
  }));
}

/**
 * Replaces a member's tenant-wide role. Nobody can change their own role, grant more than
 * they hold, or act on a peer or superior (owners may act on anyone).
 */
export async function assignRole(context: TenantContext, membershipId: string, next: RoleKey) {
  const tenantId = context.id;

  // Serializable, so two owners demoting each other cannot leave a company without one.
  await db().$transaction(
    async (tx) => {
      const [actor, target] = await Promise.all([
        tx.tenantMembership.findFirst({
          where: { id: context.membershipId, tenantId },
          include: { roles: tenantWideRoles },
        }),
        tx.tenantMembership.findFirst({
          where: { id: membershipId, tenantId },
          include: { roles: tenantWideRoles },
        }),
      ]);
      // Another company's membership ID is indistinguishable from a made-up one.
      if (!target) throw HttpError.notFound("Member not found");
      if (target.id === context.membershipId) {
        throw HttpError.forbidden("You cannot change your own role");
      }

      const actorRole = actor && roleKeyOf(actor.roles);
      if (!actorRole) throw HttpError.forbidden();
      const actorRank = SYSTEM_ROLES[actorRole].rank;
      const targetRole = roleKeyOf(target.roles);
      const targetRank = targetRole ? SYSTEM_ROLES[targetRole].rank : 0;

      if (actorRole !== "owner" && (targetRank >= actorRank || next === "owner")) {
        throw HttpError.forbidden();
      }
      if (!SYSTEM_ROLES[next].permissions.every((key) => context.permissions.includes(key))) {
        throw HttpError.forbidden("You cannot grant permissions you do not have");
      }

      const role = await tx.role.findUniqueOrThrow({
        where: { tenantId_key: { tenantId, key: next } },
      });
      await tx.userRole.deleteMany({ where: { tenantId, userId: target.userId, branchId: null } });
      await tx.userRole.create({ data: { tenantId, userId: target.userId, roleId: role.id } });
    },
    { isolationLevel: "Serializable" },
  );
}
