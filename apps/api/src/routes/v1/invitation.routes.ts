import { acceptInvitationSchema, invitationTokenSchema } from "@rental/shared";
import { Router } from "express";
import * as controller from "../../controllers/invitation.controller";
import { limitByIp, limitInvitationAttempts } from "../../middleware/rate-limit";
import { validate } from "../../middleware/validate";

/**
 * Public: the token is the credential. It travels in the body so that it never appears in a
 * URL, and therefore never in an access log.
 */
export function invitationRoutes(): Router {
  const router = Router();
  const ipLimit = limitByIp();

  router.post("/lookup", ipLimit, validate({ body: invitationTokenSchema }), controller.lookup);
  router.post(
    "/accept",
    ipLimit,
    validate({ body: acceptInvitationSchema }),
    limitInvitationAttempts(),
    controller.accept,
  );

  return router;
}
