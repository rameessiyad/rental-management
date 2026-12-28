import {
  addressSchema,
  customerListQuerySchema,
  customerLookupQuerySchema,
  customerSchema,
  customerStatusSchema,
  duplicateCheckSchema,
  Permission,
  updateAddressSchema,
  updateCustomerSchema,
  uuidSchema,
} from "@rental/shared";
import { Router } from "express";
import { z } from "zod";
import * as controller from "../../controllers/customer.controller";
import { requireAuth, requirePermission } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";

export function customerRoutes(): Router {
  const router = Router();
  router.use(requireAuth);

  const read = requirePermission(Permission.CUSTOMER_READ);
  const manage = requirePermission(Permission.CUSTOMER_MANAGE);
  const params = z.object({ id: uuidSchema });
  const addressParams = params.extend({ addressId: uuidSchema });

  router.get("/", read, validate({ query: customerListQuerySchema }), controller.list);
  router.get("/lookup", read, validate({ query: customerLookupQuerySchema }), controller.lookup);
  router.get("/next-code", manage, controller.nextCode);
  // A POST so that contact details stay out of URLs and logs.
  router.post(
    "/duplicates",
    manage,
    validate({ body: duplicateCheckSchema }),
    controller.duplicates,
  );
  router.post("/", manage, validate({ body: customerSchema }), controller.create);
  router.get("/:id", read, validate({ params }), controller.detail);
  router.patch("/:id", manage, validate({ params, body: updateCustomerSchema }), controller.update);
  router.patch(
    "/:id/status",
    manage,
    validate({ params, body: customerStatusSchema }),
    controller.update,
  );
  router.delete("/:id", manage, validate({ params }), controller.remove);

  router.get("/:id/addresses", read, validate({ params }), controller.addresses);
  router.post(
    "/:id/addresses",
    manage,
    validate({ params, body: addressSchema }),
    controller.addAddress,
  );
  router.patch(
    "/:id/addresses/:addressId",
    manage,
    validate({ params: addressParams, body: updateAddressSchema }),
    controller.updateAddress,
  );
  router.delete(
    "/:id/addresses/:addressId",
    manage,
    validate({ params: addressParams }),
    controller.removeAddress,
  );

  return router;
}
