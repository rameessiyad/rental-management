import type { RequestHandler } from "express";
import { env } from "../config/env";
import { HttpError } from "../lib/http-error";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const allowed = new Set(env.CORS_ORIGINS.map((origin) => new URL(origin).origin));

/**
 * CSRF defence on top of SameSite cookies: browsers always send Origin with cross-origin
 * writes, so a write carrying a foreign one is refused.
 */
export const verifyOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (!SAFE_METHODS.has(req.method) && origin && !allowed.has(origin)) {
    throw HttpError.forbidden("Requests from this origin are not allowed");
  }
  next();
};
