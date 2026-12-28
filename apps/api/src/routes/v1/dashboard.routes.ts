import { Router } from "express";
import { handle } from "../../lib/handle";
import { requireAuth } from "../../middleware/authenticate";
import { getDashboard } from "../../services/dashboard.service";

/** One request for the whole dashboard. Permissions are applied section by section. */
export function dashboardRoutes(): Router {
  const router = Router();
  router.get(
    "/dashboard",
    requireAuth,
    handle((tenant) => getDashboard(tenant)),
  );
  return router;
}
