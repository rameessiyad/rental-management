import {
  AUTH_COOKIES,
  type LoginData,
  type RegisterData,
  type ResetPasswordData,
} from "@rental/shared";
import type { Request, Response } from "express";
import { clearSessionCookies, setSessionCookies, type IssuedSession } from "../lib/cookies";
import { HttpError } from "../lib/http-error";
import { input } from "../lib/request";
import { verifyAccessToken } from "../lib/tokens";
import { authOf } from "../middleware/authenticate";
import * as auth from "../services/auth.service";
import { loadAuthContext, toSessionContext } from "../services/context.service";
import * as sessions from "../services/session.service";

export async function respondSignedIn(
  res: Response,
  status: number,
  userId: string,
  issued: IssuedSession,
) {
  const claims = await verifyAccessToken(issued.accessToken);
  const context = claims && (await loadAuthContext(userId, claims.sessionId));
  if (!context) throw HttpError.unauthenticated();

  setSessionCookies(res, issued);
  res.status(status).json({ success: true, data: await toSessionContext(context) });
}

function refreshCookie(req: Request): string | null {
  const token: unknown = req.cookies?.[AUTH_COOKIES.refresh];
  return typeof token === "string" && token ? token : null;
}

export async function register(req: Request, res: Response) {
  const { userId, issued } = await auth.register(
    input<RegisterData>(res).body,
    req.get("user-agent"),
  );
  await respondSignedIn(res, 201, userId, issued);
}

export async function checkEmail(_req: Request, res: Response) {
  const available = await auth.isEmailAvailable(input<{ email: string }>(res).body.email);
  res.json({ success: true, data: { available } });
}

export async function login(req: Request, res: Response) {
  const { userId, issued } = await auth.login(input<LoginData>(res).body, req.get("user-agent"));
  await respondSignedIn(res, 200, userId, issued);
}

export async function refresh(req: Request, res: Response) {
  const token = refreshCookie(req);
  try {
    if (!token) throw HttpError.unauthenticated("Your session has ended. Sign in again.");
    const { userId, issued } = await sessions.rotateSession(token);
    await respondSignedIn(res, 200, userId, issued);
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) clearSessionCookies(res);
    throw error;
  }
}

export async function logout(req: Request, res: Response) {
  const token = refreshCookie(req);
  const access: unknown = req.cookies?.[AUTH_COOKIES.access];
  const sessionId =
    (token && (await sessions.findSessionIdByRefreshToken(token))) ??
    (typeof access === "string" ? (await verifyAccessToken(access))?.sessionId : null);
  if (sessionId) await sessions.revokeSession(sessionId);

  clearSessionCookies(res);
  res.json({ success: true, data: null });
}

export async function forgotPassword(_req: Request, res: Response) {
  await auth.requestPasswordReset(input<{ email: string }>(res).body.email);
  res.json({ success: true, data: null });
}

export async function resetPassword(_req: Request, res: Response) {
  await auth.resetPassword(input<ResetPasswordData>(res).body);
  clearSessionCookies(res);
  res.json({ success: true, data: null });
}

export async function me(_req: Request, res: Response) {
  res.json({ success: true, data: await toSessionContext(authOf(res)) });
}
