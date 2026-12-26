import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../config/env";
import { PrismaClient } from "../generated/prisma/client";

function createPrismaClient(connectionString: string) {
  const adapter = new PrismaPg({
    connectionString,
    // Neon may need a few seconds to wake a suspended compute.
    connectionTimeoutMillis: 10_000,
  });
  return new PrismaClient({ adapter });
}

/** `null` until DATABASE_URL is configured. */
export const prisma = env.DATABASE_URL ? createPrismaClient(env.DATABASE_URL) : null;
