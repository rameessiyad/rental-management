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

  static unauthenticated(message = "Sign in to continue") {
    return new HttpError(401, ApiErrorCode.UNAUTHENTICATED, message);
  }

  static forbidden(message = "You do not have permission to do that") {
    return new HttpError(403, ApiErrorCode.FORBIDDEN, message);
  }

  static conflict(message: string, details?: ApiFieldError[]) {
    return new HttpError(409, ApiErrorCode.CONFLICT, message, details);
  }
}
