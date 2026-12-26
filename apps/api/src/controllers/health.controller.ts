import type { ApiSuccess, HealthStatus } from "@rental/shared";
import type { Request, Response } from "express";
import { getHealth } from "../services/health.service";

export async function healthController(_req: Request, res: Response<ApiSuccess<HealthStatus>>) {
  const health = await getHealth();
  res
    .status(health.status === "ok" ? 200 : 503)
    .set("Cache-Control", "no-store")
    .json({ success: true, data: health });
}
