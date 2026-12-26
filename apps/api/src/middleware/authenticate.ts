import { ApiErrorCode, AUTH_COOKIES, type Permission } from "@rental/shared";
import type { RequestHandler, Response } from "express";
import { HttpError } from "../lib/http-error";
import { verifyAccessToken } from "../lib/tokens";
import { loadAuthContext, type AuthContext, type TenantContext } from "../services/context.service";

/** Requires a valid access token AND a live session behind it. */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const token: unknown = req.cookies?.[AUTH_COOKIES.access];
  const claims = typeof token === "string" ? await verifyAccessToken(token) : null;
  const context = claims ? await loadAuthContext(claims.userId, claims.sessionId) : null;

  if (!context) throw HttpError.unauthenticated();

  res.locals.auth = context;
  next();
};

export function authOf(res: Response): AuthContext {
  const auth = res.locals.auth as AuthContext | undefined;
  if (!auth) throw HttpError.unauthenticated();
  return auth;
}

/**
 * The only source of a tenant ID for tenant-scoped work: the session's active company,
 * re-checked against the user's membership. Request parameters are never consulted.
 */
export function tenantOf(res: Response): TenantContext {
  const { tenant } = authOf(res);
  if (!tenant) {
    throw new HttpError(403, ApiErrorCode.NO_WORKSPACE, "No active company workspace");
  }
  return tenant;
}

export function requirePermission(permission: Permission): RequestHandler {
  return (_req, res, next) => {
    if (!tenantOf(res).permissions.includes(permission)) throw HttpError.forbidden();
    next();
  };
}
