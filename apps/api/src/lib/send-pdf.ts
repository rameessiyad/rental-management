import type { Response } from "express";
import { z } from "zod";
import { tenantOf } from "../middleware/authenticate";
import type { TenantContext } from "../services/context.service";

export const pdfQuery = z.object({
  tz: z.string().max(60).default("UTC"),
  download: z.enum(["1"]).optional(),
});

export function sendPdf(
  work: (
    tenant: TenantContext,
    id: string,
    timeZone: string,
  ) => Promise<{ number: string; file: Buffer }>,
) {
  return async (_req: unknown, res: Response) => {
    const input = res.locals.input as {
      params: { id: string };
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
