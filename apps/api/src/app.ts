import { API_PREFIX } from "@rental/shared";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/error-handler";
import { notFoundHandler } from "./middleware/not-found";
import { requestLogger } from "./middleware/request-logger";
import { verifyOrigin } from "./middleware/verify-origin";
import { v1Routes } from "./routes/v1";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);
  app.use(requestLogger);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(verifyOrigin);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.use(API_PREFIX, v1Routes());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
