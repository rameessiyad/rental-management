import { PrismaPg } from "@prisma/adapter-pg";
import { ApiErrorCode } from "@rental/shared";
import { env } from "../config/env";
import { PrismaClient, type Prisma } from "../generated/prisma/client";
import { HttpError } from "./http-error";

function createPrismaClient(connectionString: string) {
  const adapter = new PrismaPg({
    connectionString,
    // Neon may need a few seconds to wake a suspended compute.
    connectionTimeoutMillis: 10_000,
  });
  return new PrismaClient({
    adapter,
    // Workspace creation is many round trips; the 5 s default is tight for a distant region.
    transactionOptions: { maxWait: 10_000, timeout: 20_000 },
  });
}

/** `null` until DATABASE_URL is configured. */
export const prisma = env.DATABASE_URL ? createPrismaClient(env.DATABASE_URL) : null;

export function db(): PrismaClient {
  if (!prisma) {
    throw new HttpError(503, ApiErrorCode.SERVICE_UNAVAILABLE, "The database is not configured");
  }
  return prisma;
}

export type Transaction = Prisma.TransactionClient;
