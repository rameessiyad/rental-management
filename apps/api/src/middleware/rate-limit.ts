import { ApiErrorCode } from "@rental/shared";
import type { RequestHandler } from "express";
import { rateLimit, type Options } from "express-rate-limit";
import { env } from "../config/env";
import { HttpError } from "../lib/http-error";

const WINDOW_MS = 15 * 60 * 1000;

// Counters live in memory: they are per API instance and reset on restart.
function limiter(limit: number, options: Partial<Options> = {}): RequestHandler {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        new HttpError(
          429,
          ApiErrorCode.RATE_LIMITED,
          "Too many attempts. Wait a few minutes and try again.",
        ),
      );
    },
    ...options,
  });
}

/** Keyed by the validated email, so it holds even if client IP addresses are spoofed. */
function perAccount(limit: number, options: Partial<Options> = {}) {
  return limiter(limit, {
    keyGenerator: (_req, res) => String(res.locals.input.body.email),
    ...options,
  });
}

/** Password guesses against one invitation. Runs after validation. */
export const limitInvitationAttempts = () =>
  limiter(10, {
    keyGenerator: (_req, res) => String(res.locals.input.body.token),
    skipSuccessfulRequests: true,
  });

export const limitByIp = () => limiter(env.AUTH_RATE_LIMIT);
export const limitRefresh = () => limiter(env.AUTH_RATE_LIMIT * 10);
export const limitFailedLogins = () => perAccount(10, { skipSuccessfulRequests: true });
export const limitResetEmails = () => perAccount(3);
