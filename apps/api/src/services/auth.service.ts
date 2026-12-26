import type { LoginData, RegisterData, ResetPasswordData } from "@rental/shared";
import { ApiErrorCode } from "@rental/shared";
import { env } from "../config/env";
import { HttpError } from "../lib/http-error";
import { sendMail } from "../lib/mailer";
import { hashPassword, verifyPassword } from "../lib/password";
import { db } from "../lib/prisma";
import { createOpaqueToken, hashToken } from "../lib/tokens";
import { usableMembership } from "./context.service";
import { createSession, issue } from "./session.service";
import { createWorkspace } from "./workspace.service";

const RESET_TOKEN_MINUTES = 30;

const emailTaken = () =>
  HttpError.conflict("An account with this email already exists", [
    { path: "body.email", message: "An account with this email already exists" },
  ]);

export async function isEmailAvailable(email: string) {
  return !(await db().user.findUnique({ where: { email }, select: { id: true } }));
}

/** Account, company (when supplied) and session are created together or not at all. */
export async function register(data: RegisterData, userAgent?: string) {
  if (!(await isEmailAvailable(data.email))) throw emailTaken();
  const passwordHash = await hashPassword(data.password);

  try {
    const result = await db().$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email,
          fullName: data.fullName,
          passwordHash,
          status: "ACTIVE",
          lastLoginAt: new Date(),
        },
      });
      const tenant = data.workspace ? await createWorkspace(tx, user.id, data.workspace) : null;
      const session = await createSession(tx, {
        userId: user.id,
        activeTenantId: tenant?.id ?? null,
        remember: false,
        userAgent,
      });
      return { userId: user.id, session };
    });
    return { userId: result.userId, issued: await issue(result.userId, false, result.session) };
  } catch (error) {
    // Lost a race for the same address.
    const duplicate = (error as { code?: string }).code === "P2002";
    if (duplicate && !(await isEmailAvailable(data.email))) throw emailTaken();
    throw error;
  }
}

export async function login(data: LoginData, userAgent?: string) {
  const user = await db().user.findUnique({ where: { email: data.email } });
  const valid = await verifyPassword(user?.passwordHash, data.password);

  // One message for every failure, so accounts cannot be probed.
  if (!user || !valid || user.status !== "ACTIVE") {
    throw new HttpError(401, ApiErrorCode.INVALID_CREDENTIALS, "Incorrect email or password");
  }

  const session = await db().$transaction(async (tx) => {
    // Return to the company used last, if the user may still access it.
    const previous = await tx.session.findFirst({
      where: { userId: user.id, activeMembership: { is: usableMembership } },
      orderBy: { createdAt: "desc" },
      select: { activeTenantId: true },
    });
    const fallback =
      previous ??
      (await tx.tenantMembership
        .findFirst({
          where: { userId: user.id, ...usableMembership },
          orderBy: { createdAt: "asc" },
          select: { tenantId: true },
        })
        .then((membership) => membership && { activeTenantId: membership.tenantId }));

    await tx.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return createSession(tx, {
      userId: user.id,
      activeTenantId: fallback?.activeTenantId ?? null,
      remember: data.remember,
      userAgent,
    });
  });

  return { userId: user.id, issued: await issue(user.id, data.remember, session) };
}

/** Behaves identically whether or not the account exists. */
export async function requestPasswordReset(email: string) {
  const user = await db().user.findUnique({ where: { email } });
  if (!user || !user.passwordHash || user.status !== "ACTIVE") return;

  const token = createOpaqueToken();
  await db().$transaction([
    // Only the newest link works.
    db().passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    }),
    db().passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000),
      },
    }),
  ]);

  // In the fragment, the token is never sent to a web server or written to its logs.
  const link = new URL(`/reset-password#token=${token}`, env.APP_URL);
  sendMail({
    to: user.email,
    subject: "Reset your Rental password",
    text: `Use this link to choose a new password. It works once and expires in ${RESET_TOKEN_MINUTES} minutes.\n\n${link}\n\nIf you did not ask for this, ignore this message.`,
  });
}

/** Changes the password and signs the user out everywhere. */
export async function resetPassword(data: ResetPasswordData) {
  const passwordHash = await hashPassword(data.password);
  const tokenHash = hashToken(data.token);

  await db().$transaction(async (tx) => {
    const now = new Date();
    const { count } = await tx.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (count === 0) {
      throw new HttpError(
        400,
        ApiErrorCode.INVALID_TOKEN,
        "This reset link is invalid or has expired",
      );
    }
    const { userId } = await tx.passwordResetToken.findUniqueOrThrow({ where: { tokenHash } });
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  });
}
