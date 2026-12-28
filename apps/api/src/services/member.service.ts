import {
  Permission,
  SYSTEM_ROLES,
  type MemberSummary,
  type MembershipStatus,
  type RoleKey,
  type RoleSummary,
} from "@rental/shared";
import { HttpError } from "../lib/http-error";
import { db, type Transaction } from "../lib/prisma";
import { roleKeyOf, tenantWideRoles, type TenantContext } from "./context.service";

export async function listMembers({ id: tenantId }: TenantContext): Promise<MemberSummary[]> {
  const memberships = await db().tenantMembership.findMany({
    where: { tenantId },
    orderBy: { createdAt: "asc" },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      branch: { select: { name: true } },
      roles: tenantWideRoles,
    },
  });
  return memberships.map(({ id, user, roles, status, branchId, branch, createdAt }) => ({
    membershipId: id,
    userId: user.id,
    fullName: user.fullName,
    email: user.email,
    role: roleKeyOf(roles),
    status,
    branchId,
    branchName: branch?.name ?? null,
    joinedAt: createdAt.toISOString(),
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

/** The signed-in person's role, re-read inside the transaction that acts on it. */
export async function actorRoleOf(tx: Transaction, context: TenantContext): Promise<RoleKey> {
  const actor = await tx.tenantMembership.findFirst({
    where: { id: context.membershipId, tenantId: context.id, status: "ACTIVE" },
    include: { roles: tenantWideRoles },
  });
  const role = actor && roleKeyOf(actor.roles);
  if (!role) throw HttpError.forbidden();
  return role;
}

/** Nobody hands out more than they hold, and only owners create owners. */
export function assertMayGrant(context: TenantContext, actorRole: RoleKey, role: RoleKey) {
  if (actorRole !== "owner" && role === "owner") throw HttpError.forbidden();
  if (!SYSTEM_ROLES[role].permissions.every((key) => context.permissions.includes(key))) {
    throw HttpError.forbidden("You cannot grant permissions you do not have");
  }
}

/**
 * Loads the member being changed and refuses peers and superiors (owners may act on
 * anyone). Because only an active owner can act on an owner, and never on themselves,
 * the last owner cannot be removed or demoted.
 */
async function manageableMember(
  tx: Transaction,
  context: TenantContext,
  membershipId: string,
  { allowSelf = false } = {},
) {
  const actorRole = await actorRoleOf(tx, context);
  const target = await tx.tenantMembership.findFirst({
    where: { id: membershipId, tenantId: context.id },
    include: { roles: tenantWideRoles },
  });
  // Another company's membership ID is indistinguishable from a made-up one.
  if (!target) throw HttpError.notFound("Member not found");

  if (target.id === context.membershipId) {
    if (!allowSelf) throw HttpError.forbidden("You cannot change your own role or status");
  } else if (actorRole !== "owner") {
    const targetRole = roleKeyOf(target.roles);
    const targetRank = targetRole ? SYSTEM_ROLES[targetRole].rank : 0;
    if (targetRank >= SYSTEM_ROLES[actorRole].rank) throw HttpError.forbidden();
  }
  return { actorRole, target };
}

/** Invitations are only as good as the authority of the person who sent them. */
const revokeInvitationsBy = (tx: Transaction, tenantId: string, membershipId: string) =>
  tx.invitation.updateMany({
    where: { tenantId, invitedById: membershipId, acceptedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });

// Serializable, so two owners demoting each other cannot leave a company without one.
const serializable = (work: (tx: Transaction) => Promise<void>) =>
  db().$transaction(work, { isolationLevel: "Serializable" });

/** Replaces a member's tenant-wide role. */
export async function assignRole(context: TenantContext, membershipId: string, next: RoleKey) {
  const tenantId = context.id;

  await serializable(async (tx) => {
    const { actorRole, target } = await manageableMember(tx, context, membershipId);
    assertMayGrant(context, actorRole, next);

    const role = await tx.role.findUniqueOrThrow({
      where: { tenantId_key: { tenantId, key: next } },
    });
    await tx.userRole.deleteMany({ where: { tenantId, userId: target.userId, branchId: null } });
    await tx.userRole.create({ data: { tenantId, userId: target.userId, roleId: role.id } });
    if (!SYSTEM_ROLES[next].permissions.includes(Permission.MEMBER_MANAGE)) {
      await revokeInvitationsBy(tx, tenantId, target.id);
    }
  });
}

export async function assertActiveBranch(tx: Transaction, tenantId: string, branchId: string) {
  const branch = await tx.branch.findFirst({
    where: { id: branchId, tenantId, isActive: true },
    select: { id: true },
  });
  if (!branch) {
    throw HttpError.validation([{ path: "body.branchId", message: "Choose an active branch" }]);
  }
}

export async function setBranch(
  context: TenantContext,
  membershipId: string,
  branchId: string | null,
) {
  await serializable(async (tx) => {
    // Owners may place themselves; a branch carries no permissions.
    const actorRole = await actorRoleOf(tx, context);
    await manageableMember(tx, context, membershipId, { allowSelf: actorRole === "owner" });
    if (branchId) await assertActiveBranch(tx, context.id, branchId);
    await tx.tenantMembership.update({
      where: { tenantId_id: { tenantId: context.id, id: membershipId } },
      data: { branchId },
    });
  });
}

export async function setStatus(
  context: TenantContext,
  membershipId: string,
  status: MembershipStatus,
) {
  await serializable(async (tx) => {
    await manageableMember(tx, context, membershipId);
    await tx.tenantMembership.update({
      where: { tenantId_id: { tenantId: context.id, id: membershipId } },
      data: { status },
    });
    if (status === "SUSPENDED") await revokeInvitationsBy(tx, context.id, membershipId);
  });
}
