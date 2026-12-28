import {
  assignRoleSchema,
  inviteStaffSchema,
  memberBranchSchema,
  memberStatusSchema,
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

  const memberParams = z.object({ membershipId: uuidSchema });
  router.patch(
    "/current/members/:membershipId/branch",
    requirePermission(Permission.MEMBER_MANAGE),
    validate({ params: memberParams, body: memberBranchSchema }),
    controller.setMemberBranch,
  );
  router.patch(
    "/current/members/:membershipId/status",
    requirePermission(Permission.MEMBER_MANAGE),
    validate({ params: memberParams, body: memberStatusSchema }),
    controller.setMemberStatus,
  );

  router.get(
    "/current/invitations",
    requirePermission(Permission.MEMBER_READ),
    controller.listInvitations,
  );
  router.post(
    "/current/invitations",
    requirePermission(Permission.MEMBER_MANAGE),
    limitByIp(),
    validate({ body: inviteStaffSchema }),
    controller.invite,
  );
  router.post(
    "/current/invitations/:invitationId/revoke",
    requirePermission(Permission.MEMBER_MANAGE),
    validate({ params: z.object({ invitationId: uuidSchema }) }),
    controller.revokeInvitation,
  );

  return router;
}
