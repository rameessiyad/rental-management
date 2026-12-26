import {
  assignRoleSchema,
  Permission,
  switchTenantSchema,
  updateTenantSchema,
  uuidSchema,
  workspaceSchema,
} from "@rental/shared";
import { Router } from "express";
import { z } from "zod";
import * as controller from "../../controllers/tenant.controller";
import { requireAuth, requirePermission } from "../../middleware/authenticate";
import { limitByIp } from "../../middleware/rate-limit";
import { validate } from "../../middleware/validate";

export function tenantRoutes(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", controller.list);
  router.post("/", limitByIp(), validate({ body: workspaceSchema }), controller.create);
  router.post("/switch", validate({ body: switchTenantSchema }), controller.switchActive);

  router.get("/current", requirePermission(Permission.TENANT_READ), controller.current);
  router.patch(
    "/current",
    requirePermission(Permission.TENANT_UPDATE),
    validate({ body: updateTenantSchema }),
    controller.update,
  );

  router.get("/current/members", requirePermission(Permission.MEMBER_READ), controller.listMembers);
  router.get("/current/roles", requirePermission(Permission.ROLE_READ), controller.listRoles);
  router.put(
    "/current/members/:membershipId/role",
    requirePermission(Permission.ROLE_ASSIGN),
    validate({ params: z.object({ membershipId: uuidSchema }), body: assignRoleSchema }),
    controller.assignRole,
  );

  return router;
}
