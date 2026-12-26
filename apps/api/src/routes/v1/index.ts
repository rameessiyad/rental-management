import { Router } from "express";
import { businessTypes } from "../../controllers/tenant.controller";
import { authRoutes } from "./auth.routes";
import { healthRoutes } from "./health.routes";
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
  // Public: the registration form needs it before an account exists.
  router.get("/business-types", businessTypes);

  return router;
}
