import type { Response } from "express";

/** The parsed values stored by `validate()`. */
export function input<Body = unknown, Params = unknown>(res: Response) {
  return res.locals.input as { body: Body; params: Params };
}
