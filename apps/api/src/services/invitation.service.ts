import {
  ApiErrorCode,
  newPasswordSchema,
  SYSTEM_ROLES,
  type AcceptInvitationData,
  type InvitationCreated,
  type InvitationPreview,
  type InvitationSummary,
  type InviteStaffData,
  type RoleKey,
} from "@rental/shared";
import { env } from "../config/env";
import type { Prisma } from "../generated/prisma/client";
import { HttpError } from "../lib/http-error";
import { sendMail } from "../lib/mailer";
import { hashPassword, verifyPassword } from "../lib/password";
import { db } from "../lib/prisma";
import { createOpaqueToken, hashToken } from "../lib/tokens";
import type { TenantContext } from "./context.service";
import { actorRoleOf, assertActiveBranch, assertMayGrant } from "./member.service";
import { createSession, issue } from "./session.service";

const INVITATION_DAYS = 7;

/** Not yet used or withdrawn. It may still have expired. */
const open = { acceptedAt: null, revokedAt: null } as const;

// `select`, not `include`: the token hash never leaves this service.
const summaryFields = {
  id: true,
  fullName: true,
  email: true,
  branchId: true,
  createdAt: true,
  expiresAt: true,
  role: { select: { key: true } },
  branch: { select: { name: true } },
  invitedBy: { select: { user: { select: { fullName: true } } } },
} satisfies Prisma.InvitationSelect;

type SummaryRow = Prisma.InvitationGetPayload<{ select: typeof summaryFields }>;

function toSummary(row: SummaryRow): InvitationSummary {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    role: row.role.key as RoleKey | null,
    branchId: row.branchId,
    branchName: row.branch?.name ?? null,
    invitedBy: row.invitedBy.user.fullName,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    expired: row.expiresAt <= new Date(),
  };
}

export async function listInvitations({ id: tenantId }: TenantContext) {
  const rows = await db().invitation.findMany({
    where: { tenantId, ...open },
    orderBy: { createdAt: "desc" },
    select: summaryFields,
  });
  return rows.map(toSummary);
}

/** Inviting an address again replaces its open invitation, so only the newest link works. */
export async function createInvitation(
  context: TenantContext,
  data: InviteStaffData,
): Promise<InvitationCreated> {
  const tenantId = context.id;
  const branchId = data.branchId || null;
  const token = createOpaqueToken();

  const row = await db().$transaction(
    async (tx) => {
      const actorRole = await actorRoleOf(tx, context);
      assertMayGrant(context, actorRole, data.role);
      if (branchId) await assertActiveBranch(tx, tenantId, branchId);

      const member = await tx.tenantMembership.findFirst({
        where: { tenantId, user: { email: data.email } },
        select: { status: true },
      });
      if (member) {
        const message =
          member.status === "ACTIVE"
            ? "This person is already a member"
            : "This person is already a member. Reactivate them instead.";
        throw HttpError.conflict(message, [{ path: "body.email", message }]);
      }

      const previous = await tx.invitation.findFirst({
        where: { tenantId, email: data.email, ...open },
        select: { id: true, role: { select: { key: true } } },
      });
      if (previous) {
        assertMayGrant(context, actorRole, previous.role.key as RoleKey);
        await tx.invitation.update({
          where: { id: previous.id },
          data: { revokedAt: new Date() },
        });
      }

      const role = await tx.role.findUniqueOrThrow({
        where: { tenantId_key: { tenantId, key: data.role } },
      });
      return tx.invitation.create({
        data: {
          tenantId,
          email: data.email,
          fullName: data.fullName,
          roleId: role.id,
          branchId,
          invitedById: context.membershipId,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + INVITATION_DAYS * 24 * 60 * 60 * 1000),
        },
        select: summaryFields,
      });
    },
    { isolationLevel: "Serializable" },
  );

  // In the fragment, the token is never sent to a web server or written to its logs.
  const link = new URL(`/accept-invitation#token=${token}`, env.APP_URL);
  sendMail({
    to: data.email,
    subject: `Join ${context.name} on Rental`,
    text: `${row.invitedBy.user.fullName} invited you to join ${context.name} as ${SYSTEM_ROLES[data.role].name}.\n\nAccept the invitation here. The link works once and expires in ${INVITATION_DAYS} days.\n\n${link}\n\nIf you were not expecting this, ignore this message.`,
  });

  return { invitation: toSummary(row), emailConfigured: Boolean(env.SMTP_URL) };
}

export async function revokeInvitation(context: TenantContext, id: string) {
  await db().$transaction(
    async (tx) => {
      const actorRole = await actorRoleOf(tx, context);
      const invitation = await tx.invitation.findFirst({
        where: { id, tenantId: context.id, ...open },
        select: { role: { select: { key: true } } },
      });
      if (!invitation) throw HttpError.notFound("Invitation not found");
      assertMayGrant(context, actorRole, invitation.role.key as RoleKey);
      await tx.invitation.update({ where: { id }, data: { revokedAt: new Date() } });
    },
    { isolationLevel: "Serializable" },
  );
}

// One answer for unknown, used, revoked and expired links.
const invalidLink = () =>
  new HttpError(
    400,
    ApiErrorCode.INVALID_TOKEN,
    "This invitation link is invalid or has expired. Ask for a new one.",
  );

const usable = (token: string) =>
  ({
    tokenHash: hashToken(token),
    ...open,
    expiresAt: { gt: new Date() },
    tenant: { status: "ACTIVE" },
  }) satisfies Prisma.InvitationWhereInput;

async function findUsable(token: string) {
  const invitation = await db().invitation.findFirst({
    where: usable(token),
    include: { tenant: true, role: true, branch: true },
  });
  if (!invitation) throw invalidLink();
  const user = await db().user.findUnique({ where: { email: invitation.email } });
  if (user?.status === "DISABLED") throw invalidLink();
  return { invitation, user };
}

export async function previewInvitation(token: string): Promise<InvitationPreview> {
  const { invitation, user } = await findUsable(token);
  return {
    companyName: invitation.tenant.name,
    email: invitation.email,
    fullName: invitation.fullName,
    roleName: invitation.role.name,
    branchName: invitation.branch?.isActive ? invitation.branch.name : null,
    accountExists: Boolean(user?.passwordHash),
  };
}

/** Joins the company and signs in. An existing account must prove itself first. */
export async function acceptInvitation(data: AcceptInvitationData, userAgent?: string) {
  const { invitation, user } = await findUsable(data.token);

  let passwordHash: string | undefined;
  if (user?.passwordHash) {
    if (!(await verifyPassword(user.passwordHash, data.password))) {
      const message = "Incorrect password";
      // 400, not 401: this is not a lapsed session the client should try to renew.
      throw new HttpError(400, ApiErrorCode.INVALID_CREDENTIALS, message, [
        { path: "body.password", message },
      ]);
    }
  } else {
    const checked = newPasswordSchema.safeParse(data.password);
    if (!checked.success) {
      throw HttpError.validation([
        { path: "body.password", message: checked.error.issues[0]!.message },
      ]);
    }
    passwordHash = await hashPassword(data.password);
  }

  const { tenantId, roleId } = invitation;
  const result = await db().$transaction(
    async (tx) => {
      // Conditional update, so a link cannot be used twice.
      const { count } = await tx.invitation.updateMany({
        where: usable(data.token),
        data: { acceptedAt: new Date() },
      });
      if (count === 0) throw invalidLink();

      const account = { passwordHash, status: "ACTIVE", lastLoginAt: new Date() } as const;
      const { id: userId } = user
        ? await tx.user.update({ where: { id: user.id }, data: account })
        : await tx.user.create({
            data: { ...account, email: invitation.email, fullName: invitation.fullName },
          });

      if (await tx.tenantMembership.findFirst({ where: { tenantId, userId } })) {
        throw HttpError.conflict("You are already a member of this company");
      }
      await tx.tenantMembership.create({
        data: {
          tenantId,
          userId,
          branchId: invitation.branch?.isActive ? invitation.branchId : null,
        },
      });
      await tx.userRole.create({ data: { tenantId, userId, roleId } });

      const session = await createSession(tx, {
        userId,
        activeTenantId: tenantId,
        remember: false,
        userAgent,
      });
      return { userId, session };
    },
    { isolationLevel: "Serializable" },
  );

  return { userId: result.userId, issued: await issue(result.userId, false, result.session) };
}
