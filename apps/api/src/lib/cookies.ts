import { API_PREFIX, AUTH_COOKIES } from "@rental/shared";
import type { CookieOptions, Response } from "express";
import { env } from "../config/env";

const base: CookieOptions = { httpOnly: true, secure: env.NODE_ENV === "production" };

// The access token reaches only the API, the refresh token only the auth endpoints. The
// marker holds no secret; it lets the web server redirect signed-out visitors early.
const options = {
  access: { ...base, sameSite: "lax", path: API_PREFIX },
  refresh: { ...base, sameSite: "strict", path: `${API_PREFIX}/auth` },
  marker: { ...base, sameSite: "lax", path: "/" },
} satisfies Record<string, CookieOptions>;

export function setAccessCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIES.access, token, {
    ...options.access,
    maxAge: env.ACCESS_TOKEN_TTL_SECONDS * 1000,
  });
}

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  remember: boolean;
  expiresAt: Date;
}

export function setSessionCookies(res: Response, session: IssuedSession) {
  // Without "remember me" these are browser-session cookies.
  const lifetime = session.remember ? { expires: session.expiresAt } : {};
  setAccessCookie(res, session.accessToken);
  res.cookie(AUTH_COOKIES.refresh, session.refreshToken, { ...options.refresh, ...lifetime });
  res.cookie(AUTH_COOKIES.marker, "1", { ...options.marker, ...lifetime });
}

export function clearSessionCookies(res: Response) {
  res.clearCookie(AUTH_COOKIES.access, options.access);
  res.clearCookie(AUTH_COOKIES.refresh, options.refresh);
  res.clearCookie(AUTH_COOKIES.marker, options.marker);
}
