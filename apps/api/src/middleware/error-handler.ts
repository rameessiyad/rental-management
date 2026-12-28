import { ApiErrorCode, type ApiFailure } from "@rental/shared";
import type { ErrorRequestHandler } from "express";
import { HttpError } from "../lib/http-error";

/** Errors raised by Express's body parser carry `type` and `status`. */
function fromBodyParser(error: unknown): HttpError | null {
  if (typeof error !== "object" || error === null || !("type" in error)) return null;

  if (error.type === "entity.parse.failed") {
    return new HttpError(400, ApiErrorCode.BAD_REQUEST, "Request body is not valid JSON");
  }
  if (error.type === "entity.too.large") {
    return new HttpError(413, ApiErrorCode.PAYLOAD_TOO_LARGE, "Request body is too large");
  }
  return null;
}

/** Two serializable transactions collided (Prisma P2034). The caller can simply retry. */
function fromWriteConflict(error: unknown): HttpError | null {
  if ((error as { code?: unknown } | null)?.code !== "P2034") return null;
  return HttpError.conflict("Someone else changed this at the same time. Try again.");
}

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const known =
    error instanceof HttpError ? error : (fromBodyParser(error) ?? fromWriteConflict(error));

  // Unknown errors are logged in full but never described to the client.
  if (!known) req.log.error({ err: error }, "Unhandled error");

  const body: ApiFailure = {
    success: false,
    error: {
      code: known?.code ?? ApiErrorCode.INTERNAL_ERROR,
      message: known?.message ?? "Something went wrong",
      details: known?.details,
      requestId: String(req.id),
    },
  };

  res.status(known?.status ?? 500).json(body);
};
