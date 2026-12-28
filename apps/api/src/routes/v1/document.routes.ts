import {
  createOrderSchema,
  documentSettingsSchema,
  orderListQuerySchema,
  Permission,
  quotationListQuerySchema,
  quotationSchema,
  uuidSchema,
  type CreateOrderData,
  type DocumentSettingsData,
  type OrderListQuery,
  type QuotationData,
  type QuotationListQuery,
} from "@rental/shared";
import { Router, type Response } from "express";
import { z } from "zod";
import { handle } from "../../lib/handle";
import { requireAuth, requirePermission, tenantOf } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";
import type { TenantContext } from "../../services/context.service";
import * as settings from "../../services/document-settings.service";
import * as pdf from "../../services/pdf.service";
import * as quotations from "../../services/quotation.service";
import * as orders from "../../services/rental-order.service";

const params = z.object({ id: uuidSchema });
const pdfQuery = z.object({
  tz: z.string().max(60).default("UTC"),
  download: z.enum(["1"]).optional(),
});

function sendPdf(
  work: (
    tenant: TenantContext,
    id: string,
    timeZone: string,
  ) => Promise<{ number: string; file: Buffer }>,
) {
  return async (_req: unknown, res: Response) => {
    const input = res.locals.input as {
      params: z.infer<typeof params>;
      query: z.infer<typeof pdfQuery>;
    };
    const { number, file } = await work(tenantOf(res), input.params.id, input.query.tz);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `${input.query.download ? "attachment" : "inline"}; filename="${number}.pdf"`,
    });
    res.send(file);
  };
}

export function documentRoutes(): Router {
  const router = Router();
  const can = (...permissions: Permission[]) => [
    requireAuth,
    ...permissions.map((permission) => requirePermission(permission)),
  ];
  const read = can(Permission.QUOTATION_READ);
  const manage = can(Permission.QUOTATION_MANAGE);
  const approve = can(Permission.QUOTATION_APPROVE);

  router.get(
    "/document-settings",
    ...read,
    handle((tenant) => settings.getSettings(tenant)),
  );
  router.patch(
    "/document-settings",
    ...can(Permission.TENANT_UPDATE),
    validate({ body: documentSettingsSchema }),
    handle<DocumentSettingsData>((tenant, { body }) => settings.updateSettings(tenant, body)),
  );

  router.get(
    "/quotations",
    ...read,
    validate({ query: quotationListQuerySchema }),
    handle((tenant, { query }) =>
      quotations.listQuotations(tenant, query as unknown as QuotationListQuery),
    ),
  );
  router.post(
    "/quotations",
    ...manage,
    validate({ body: quotationSchema }),
    handle<QuotationData>((tenant, { body }) => quotations.createQuotation(tenant, body), 201),
  );
  router.get(
    "/quotations/:id",
    ...read,
    validate({ params }),
    handle((tenant, { id }) => quotations.getQuotation(tenant, id)),
  );
  router.patch(
    "/quotations/:id",
    ...manage,
    validate({ params, body: quotationSchema }),
    handle<QuotationData>((tenant, { id, body }) => quotations.updateQuotation(tenant, id, body)),
  );
  // Sending is part of preparing a quotation; the customer's answer needs approval rights.
  for (const [action, guard] of [
    ["send", manage],
    ["accept", approve],
    ["reject", approve],
  ] as const) {
    router.post(
      `/quotations/:id/${action}`,
      ...guard,
      validate({ params }),
      handle((tenant, { id }) => quotations.changeQuotationStatus(tenant, id, action)),
    );
  }
  router.post(
    "/quotations/:id/convert",
    ...can(Permission.QUOTATION_APPROVE, Permission.ORDER_MANAGE),
    validate({ params }),
    handle((tenant, { id }) => orders.convertQuotation(tenant, id), 201),
  );
  router.get(
    "/quotations/:id/pdf",
    ...read,
    validate({ params, query: pdfQuery }),
    sendPdf(pdf.quotationPdf),
  );

  const readOrders = can(Permission.ORDER_READ);
  const manageOrders = can(Permission.ORDER_MANAGE);
  router.get(
    "/rental-orders",
    ...readOrders,
    validate({ query: orderListQuerySchema }),
    handle((tenant, { query }) => orders.listOrders(tenant, query as unknown as OrderListQuery)),
  );
  router.post(
    "/rental-orders",
    ...manageOrders,
    validate({ body: createOrderSchema }),
    handle<CreateOrderData>((tenant, { body }) => orders.createOrder(tenant, body), 201),
  );
  router.get(
    "/rental-orders/:id",
    ...readOrders,
    validate({ params }),
    handle((tenant, { id }) => orders.getOrder(tenant, id)),
  );
  router.post(
    "/rental-orders/:id/cancel",
    ...manageOrders,
    validate({ params }),
    handle((tenant, { id }) => orders.cancelOrder(tenant, id)),
  );
  router.get(
    "/rental-orders/:id/pdf",
    ...readOrders,
    validate({ params, query: pdfQuery }),
    sendPdf(pdf.orderPdf),
  );

  return router;
}
