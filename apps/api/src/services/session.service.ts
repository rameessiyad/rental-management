import type { IssuedSession } from "../lib/cookies";
import { HttpError } from "../lib/http-error";
import { logger } from "../lib/logger";
import { db, type Transaction } from "../lib/prisma";
import { createOpaqueToken, hashToken, signAccessToken } from "../lib/tokens";

const DAY_MS = 24 * 60 * 60 * 1000;
// Absolute lifetimes: rotating a refresh token does not extend the session.
const REMEMBERED_DAYS = 30;
const DEFAULT_DAYS = 1;

export interface NewSession {
  userId: string;
  activeTenantId: string | null;
  remember: boolean;
  userAgent?: string;
}

export async function createSession(tx: Transaction, data: NewSession) {
  const days = data.remember ? REMEMBERED_DAYS : DEFAULT_DAYS;
  const refreshToken = createOpaqueToken();
  const session = await tx.session.create({
    data: {
      ...data,
      userAgent: data.userAgent?.slice(0, 300),
      expiresAt: new Date(Date.now() + days * DAY_MS),
      refreshTokens: { create: { tokenHash: hashToken(refreshToken) } },
    },
  });
  return { sessionId: session.id, refreshToken, expiresAt: session.expiresAt };
}

export async function issue(
  userId: string,
  remember: boolean,
  created: Awaited<ReturnType<typeof createSession>>,
): Promise<IssuedSession> {
  return {
    accessToken: await signAccessToken(userId, created.sessionId),
    refreshToken: created.refreshToken,
    remember,
    expiresAt: created.expiresAt,
  };
}

export async function revokeSession(sessionId: string) {
  await db().session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/**
 * Exchanges a refresh token for a new pair. Each token works once: presenting a used one
 * means two parties hold it, so the whole session is revoked.
 */
export async function rotateSession(presented: string) {
  const token = await db().refreshToken.findUnique({
    where: { tokenHash: hashToken(presented) },
    include: { session: { include: { user: { select: { status: true } } } } },
  });
  const expired = () => HttpError.unauthenticated("Your session has ended. Sign in again.");

  if (!token) throw expired();
  const { session } = token;
  if (session.revokedAt || session.expiresAt <= new Date() || session.user.status !== "ACTIVE") {
    throw expired();
  }

  const refreshToken = createOpaqueToken();
  const rotated = await db().$transaction(async (tx) => {
    // Conditional update, so two concurrent uses cannot both succeed.
    const { count } = await tx.refreshToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (count === 0) return false;
    await tx.refreshToken.create({
      data: { sessionId: session.id, tokenHash: hashToken(refreshToken) },
    });
    return true;
  });

  if (!rotated) {
    logger.warn({ sessionId: session.id }, "Refresh token reuse detected; session revoked");
    await revokeSession(session.id);
    throw expired();
  }

  return {
    userId: session.userId,
    issued: await issue(session.userId, session.remember, {
      sessionId: session.id,
      refreshToken,
      expiresAt: session.expiresAt,
    }),
  };
}

export async function findSessionIdByRefreshToken(presented: string) {
  const token = await db().refreshToken.findUnique({
    where: { tokenHash: hashToken(presented) },
    select: { sessionId: true },
  });
  return token?.sessionId ?? null;
}
