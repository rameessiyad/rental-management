import type { ApiFailure } from "@rental/shared";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

/** Puts the API's per-field messages ("body.code") under the matching inputs. */
export function applyFieldErrors<T extends FieldValues>(
  failure: ApiFailure,
  setError: UseFormSetError<T>,
) {
  for (const detail of failure.error.details ?? []) {
    setError(detail.path.replace(/^body\./, "") as Path<T>, { message: detail.message });
  }
}
