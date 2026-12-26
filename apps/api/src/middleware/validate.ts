import type { RequestHandler, Response } from "express";
import type { z } from "zod";
import { HttpError } from "../lib/http-error";

type RequestPart = "body" | "query" | "params";
type RequestSchemas = Partial<Record<RequestPart, z.ZodType>>;

/**
 * Validates request parts and stores the parsed values on `res.locals.input`.
 * (`req.query` is read-only in Express 5, so parsed data is not written back to `req`.)
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, res: Response, next) => {
    const input: Partial<Record<RequestPart, unknown>> = {};

    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        next(
          HttpError.validation(
            result.error.issues.map((issue) => ({
              path: [part, ...issue.path.map(String)].join("."),
              message: issue.message,
            })),
          ),
        );
        return;
      }
      input[part] = result.data;
    }

    res.locals.input = input;
    next();
  };
}
