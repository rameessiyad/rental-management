import { ApiErrorCode, type ApiFieldError } from "@rental/shared";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: ApiFieldError[],
  ) {
    super(message);
    this.name = "HttpError";
  }

  static notFound(message = "Resource not found") {
    return new HttpError(404, ApiErrorCode.NOT_FOUND, message);
  }

  static validation(details: ApiFieldError[]) {
    return new HttpError(400, ApiErrorCode.VALIDATION_ERROR, "Request validation failed", details);
  }
}
