import { Router } from "express";
import { healthRoutes } from "./health.routes";

export const v1Routes: Router = Router();

v1Routes.use("/health", healthRoutes);
