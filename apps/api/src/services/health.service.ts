import type { DatabaseHealth, HealthStatus } from "@rental/shared";
import packageJson from "../../package.json" with { type: "json" };
import { env } from "../config/env";
import { logger } from "../lib/logger";
import { prisma } from "../lib/prisma";

async function checkDatabase(): Promise<DatabaseHealth> {
  if (!prisma) return "not_configured";
  try {
    await prisma.$queryRaw`SELECT 1`;
    return "connected";
  } catch (error) {
    logger.warn({ err: error }, "Database health check failed");
    return "unreachable";
  }
}

export async function getHealth(): Promise<HealthStatus> {
  const database = await checkDatabase();
  return {
    status: database === "unreachable" ? "degraded" : "ok",
    service: "rental-api",
    version: packageJson.version,
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database,
  };
}
