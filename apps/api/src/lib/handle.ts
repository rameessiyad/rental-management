import type { Response } from "express";
import { tenantOf } from "../middleware/authenticate";
import type { TenantContext } from "../services/context.service";

interface Input<Body> {
  body: Body;
  id: string;
  addressId: string;
  query: Record<string, string | undefined>;
}

/** A handler that is just "call a service for this company, wrap the result". */
export function handle<Body = unknown>(
  work: (tenant: TenantContext, request: Input<Body>) => Promise<unknown>,
  status = 200,
) {
  return async (_req: unknown, res: Response) => {
    const parsed = (res.locals.input ?? {}) as {
      body?: Body;
      params?: { id?: string; addressId?: string };
      query?: Record<string, string | undefined>;
    };
    const data = await work(tenantOf(res), {
      body: parsed.body as Body,
      id: parsed.params?.id ?? "",
      addressId: parsed.params?.addressId ?? "",
      query: parsed.query ?? {},
    });
    res.status(status).json({ success: true, data: data ?? null });
  };
}
