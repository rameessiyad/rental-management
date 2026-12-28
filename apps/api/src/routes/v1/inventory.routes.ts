import {
  adjustmentSchema,
  categorySchema,
  equipmentSchema,
  equipmentStatusSchema,
  maintenanceSchema,
  maintenanceStatusSchema,
  Permission,
  TRACKING_TYPES,
  unitSchema,
  unitStatusSchema,
  updateCategorySchema,
  updateEquipmentSchema,
  updateMaintenanceSchema,
  updateUnitSchema,
  uuidSchema,
} from "@rental/shared";
import { Router } from "express";
import { z } from "zod";
import { category, inventory, item, repair } from "../../controllers/inventory.controller";
import { requireAuth, requirePermission } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";

const params = z.object({ id: uuidSchema });
const byEquipment = z.object({ equipmentId: uuidSchema.optional() });
const overviewQuery = byEquipment.extend({
  branchId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  trackingType: z.enum(TRACKING_TYPES).optional(),
  status: z.enum(["active", "inactive"]).optional(),
});

export function inventoryRoutes(): Router {
  const router = Router();
  const read = [requireAuth, requirePermission(Permission.EQUIPMENT_READ)];
  const manage = [requireAuth, requirePermission(Permission.EQUIPMENT_MANAGE)];
  const adjust = [requireAuth, requirePermission(Permission.INVENTORY_ADJUST)];
  const maintain = [requireAuth, requirePermission(Permission.MAINTENANCE_MANAGE)];
  const byId = validate({ params });

  const categories = "/equipment-categories";
  router.get(categories, ...read, category.list);
  router.get(`${categories}/:id`, ...read, byId, category.detail);
  router.post(categories, ...manage, validate({ body: categorySchema }), category.create);
  router.patch(
    `${categories}/:id`,
    ...manage,
    validate({ params, body: updateCategorySchema }),
    category.update,
  );
  router.delete(`${categories}/:id`, ...manage, byId, category.remove);

  router.get("/equipment", ...read, item.list);
  router.get("/equipment/:id", ...read, byId, item.detail);
  router.post("/equipment", ...manage, validate({ body: equipmentSchema }), item.create);
  router.patch(
    "/equipment/:id",
    ...manage,
    validate({ params, body: updateEquipmentSchema }),
    item.update,
  );
  router.patch(
    "/equipment/:id/status",
    ...manage,
    validate({ params, body: equipmentStatusSchema }),
    item.update,
  );
  router.get("/equipment/:id/units", ...read, byId, item.units);
  router.post(
    "/equipment/:id/units",
    ...manage,
    validate({ params, body: unitSchema }),
    item.addUnit,
  );
  router.patch(
    "/equipment-units/:id",
    ...manage,
    validate({ params, body: updateUnitSchema }),
    item.updateUnit,
  );
  router.patch(
    "/equipment-units/:id/status",
    ...manage,
    validate({ params, body: unitStatusSchema }),
    item.unitStatus,
  );

  router.get(
    "/inventory/overview",
    ...read,
    validate({ query: overviewQuery }),
    inventory.overview,
  );
  router.get(
    "/inventory/movements",
    ...read,
    validate({ query: byEquipment }),
    inventory.movements,
  );
  router.post(
    "/inventory/adjustments",
    ...adjust,
    validate({ body: adjustmentSchema }),
    inventory.adjust,
  );

  router.get("/maintenance", ...read, validate({ query: byEquipment }), repair.list);
  router.get("/maintenance/damaged-units", ...read, repair.damaged);
  router.get("/maintenance/:id", ...read, byId, repair.detail);
  router.post("/maintenance", ...maintain, validate({ body: maintenanceSchema }), repair.create);
  router.patch(
    "/maintenance/:id",
    ...maintain,
    validate({ params, body: updateMaintenanceSchema }),
    repair.update,
  );
  router.patch(
    "/maintenance/:id/status",
    ...maintain,
    validate({ params, body: maintenanceStatusSchema }),
    repair.status,
  );

  return router;
}
