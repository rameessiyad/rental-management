import {
  acknowledgeSchema,
  dispatchListQuerySchema,
  dispatchSchema,
  incidentListQuerySchema,
  incidentSchema,
  inspectSchema,
  Permission,
  returnListQuerySchema,
  returnSchema,
  uuidSchema,
  type DispatchData,
  type DispatchListQuery,
  type IncidentData,
  type IncidentListQuery,
  type InspectData,
  type ReturnData,
  type ReturnListQuery,
} from "@rental/shared";
import { Router } from "express";
import { z } from "zod";
import { handle } from "../../lib/handle";
import { sendPdf, pdfQuery } from "../../lib/send-pdf";
import { requireAuth, requirePermission } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";
import * as dispatches from "../../services/dispatch.service";
import * as pdf from "../../services/pdf.service";
import * as returns from "../../services/return.service";

const params = z.object({ id: uuidSchema });

export function fulfilmentRoutes(): Router {
  const router = Router();
  const can = (permission: Permission) => [requireAuth, requirePermission(permission)];
  const readDispatch = can(Permission.DISPATCH_READ);
  const dispatch = can(Permission.DISPATCH_MANAGE);
  const readReturn = can(Permission.RETURN_READ);
  const receive = can(Permission.RETURN_MANAGE);

  router.get(
    "/rental-orders/:id/fulfilment",
    ...can(Permission.ORDER_READ),
    validate({ params }),
    handle((tenant, { id }) => dispatches.getFulfilment(tenant, id)),
  );
  router.post(
    "/rental-orders/:id/ready",
    ...dispatch,
    validate({ params }),
    handle((tenant, { id }) => dispatches.markReady(tenant, id)),
  );
  router.post(
    "/rental-orders/:id/complete",
    ...can(Permission.ORDER_MANAGE),
    validate({ params }),
    handle((tenant, { id }) => dispatches.closeOrder(tenant, id)),
  );

  router.get(
    "/dispatches",
    ...readDispatch,
    validate({ query: dispatchListQuerySchema }),
    handle((tenant, { query }) =>
      dispatches.listDispatches(tenant, query as unknown as DispatchListQuery),
    ),
  );
  router.post(
    "/dispatches",
    ...dispatch,
    validate({ body: dispatchSchema }),
    handle<DispatchData>((tenant, { body }) => dispatches.createDispatch(tenant, body), 201),
  );
  router.get(
    "/dispatches/:id",
    ...readDispatch,
    validate({ params }),
    handle((tenant, { id }) => dispatches.getDispatch(tenant, id)),
  );
  router.post(
    "/dispatches/:id/acknowledge",
    ...dispatch,
    validate({ params, body: acknowledgeSchema }),
    handle<{ receivedBy: string }>((tenant, { id, body }) =>
      dispatches.acknowledge(tenant, id, body.receivedBy),
    ),
  );
  router.get(
    "/dispatches/:id/pdf",
    ...readDispatch,
    validate({ params, query: pdfQuery }),
    sendPdf(pdf.dispatchPdf),
  );

  router.get(
    "/returns",
    ...readReturn,
    validate({ query: returnListQuerySchema }),
    handle((tenant, { query }) => returns.listReturns(tenant, query as unknown as ReturnListQuery)),
  );
  router.post(
    "/returns",
    ...receive,
    validate({ body: returnSchema }),
    handle<ReturnData>((tenant, { body }) => returns.createReturn(tenant, body), 201),
  );
  router.get(
    "/returns/:id",
    ...readReturn,
    validate({ params }),
    handle((tenant, { id }) => returns.getReturn(tenant, id)),
  );
  router.post(
    "/returns/:id/inspect",
    ...receive,
    validate({ params, body: inspectSchema }),
    handle<InspectData>((tenant, { id, body }) => returns.inspectReturn(tenant, id, body)),
  );
  router.get(
    "/returns/:id/pdf",
    ...readReturn,
    validate({ params, query: pdfQuery }),
    sendPdf(pdf.returnPdf),
  );

  for (const [path, kind] of [
    ["/equipment-damage", "damage"],
    ["/missing-equipment", "missing"],
  ] as const) {
    router.get(
      path,
      ...readReturn,
      validate({ query: incidentListQuerySchema }),
      handle((tenant, { query }) =>
        returns.listIncidents(tenant, kind, query as unknown as IncidentListQuery),
      ),
    );
  }
  router.patch(
    "/equipment-damage/:id",
    ...receive,
    validate({ params, body: incidentSchema }),
    handle<IncidentData>((tenant, { id, body }) => returns.updateIncident(tenant, id, body)),
  );
  // Removes stock from the books, so it needs the same right as a stock adjustment.
  router.post(
    "/missing-equipment/:id/write-off",
    ...can(Permission.INVENTORY_ADJUST),
    validate({ params }),
    handle((tenant, { id }) => returns.writeOff(tenant, id)),
  );

  return router;
}
