import { Router } from "express";
import { businessTypes } from "../../controllers/tenant.controller";
import { authRoutes } from "./auth.routes";
import { bookingRoutes } from "./booking.routes";
import { branchRoutes } from "./branch.routes";
import { customerRoutes } from "./customer.routes";
import { dashboardRoutes } from "./dashboard.routes";
import { documentRoutes } from "./document.routes";
import { fulfilmentRoutes } from "./fulfilment.routes";
import { healthRoutes } from "./health.routes";
import { inventoryRoutes } from "./inventory.routes";
import { invitationRoutes } from "./invitation.routes";
import { tenantRoutes } from "./tenant.routes";

export function v1Routes(): Router {
  const router = Router();

  router.use("/health", healthRoutes);
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  router.use("/auth", authRoutes());
  router.use("/tenants", tenantRoutes());
  router.use("/branches", branchRoutes());
  router.use("/invitations", invitationRoutes());
  router.use(inventoryRoutes());
  router.use(bookingRoutes());
  router.use(dashboardRoutes());
  router.use(documentRoutes());
  router.use(fulfilmentRoutes());
  router.use("/customers", customerRoutes());
  // Public: the registration form needs it before an account exists.
  router.get("/business-types", businessTypes);

  return router;
}
