import { emailOnlySchema, loginSchema, registerSchema, resetPasswordSchema } from "@rental/shared";
import { Router } from "express";
import * as controller from "../../controllers/auth.controller";
import { requireAuth } from "../../middleware/authenticate";
import {
  limitByIp,
  limitFailedLogins,
  limitRefresh,
  limitResetEmails,
} from "../../middleware/rate-limit";
import { validate } from "../../middleware/validate";

/** A factory, so each app instance gets its own rate-limit counters. */
export function authRoutes(): Router {
  const router = Router();
  const ipLimit = limitByIp();

  router.post("/register", ipLimit, validate({ body: registerSchema }), controller.register);
  router.post("/check-email", ipLimit, validate({ body: emailOnlySchema }), controller.checkEmail);
  router.post(
    "/login",
    ipLimit,
    validate({ body: loginSchema }),
    limitFailedLogins(),
    controller.login,
  );
  router.post("/refresh", limitRefresh(), controller.refresh);
  router.post("/logout", controller.logout);
  router.post(
    "/forgot-password",
    ipLimit,
    validate({ body: emailOnlySchema }),
    limitResetEmails(),
    controller.forgotPassword,
  );
  router.post(
    "/reset-password",
    ipLimit,
    validate({ body: resetPasswordSchema }),
    controller.resetPassword,
  );
  router.get("/me", requireAuth, controller.me);

  return router;
}
