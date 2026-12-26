import { env } from "../config/env";
import { prisma } from "../lib/prisma";

if (!prisma || !env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add it to apps/api/.env first.");
  process.exit(1);
}

try {
  await prisma.$queryRaw`SELECT 1`;
  console.log(`Connected to ${new URL(env.DATABASE_URL).hostname}`);
} catch (error) {
  console.error("Connection failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
