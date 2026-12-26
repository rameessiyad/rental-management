import { createApp } from "./app";
import { env } from "./config/env";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";

const server = createApp().listen(env.PORT, (error) => {
  if (error) {
    logger.fatal({ err: error }, "Failed to start API");
    process.exit(1);
  }
  logger.info(`API listening on http://localhost:${env.PORT}`);
  if (!prisma) logger.warn("DATABASE_URL is not set; running without a database");
});

function shutdown(signal: NodeJS.Signals) {
  logger.info(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => {
    void Promise.resolve(prisma?.$disconnect()).finally(() => process.exit(0));
  });
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
