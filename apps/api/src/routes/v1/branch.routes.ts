import {
  branchSchema,
  branchStatusSchema,
  Permission,
  updateBranchSchema,
  uuidSchema,
} from "@rental/shared";
import { Router } from "express";
import { z } from "zod";
import * as controller from "../../controllers/branch.controller";
import { requireAuth, requirePermission } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";

export function branchRoutes(): Router {
  const router = Router();
  router.use(requireAuth);

  const read = requirePermission(Permission.BRANCH_READ);
  const manage = requirePermission(Permission.BRANCH_MANAGE);
  const params = z.object({ id: uuidSchema });

  router.get("/", read, controller.list);
  router.get("/:id", read, validate({ params }), controller.detail);
  router.post("/", manage, validate({ body: branchSchema }), controller.create);
  router.patch("/:id", manage, validate({ params, body: updateBranchSchema }), controller.update);
  router.patch(
    "/:id/status",
    manage,
    validate({ params, body: branchStatusSchema }),
    controller.update,
  );
  router.patch("/:id/default", manage, validate({ params }), controller.makeDefault);

  return router;
}
