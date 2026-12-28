"use client";

import { useState } from "react";
import type { FieldValues, UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import type { ApiResult } from "@/lib/api-client";
import { applyFieldErrors } from "@/lib/form-errors";

/** Shows the outcome of saving a form: a toast, or the API's messages on the form. */
export function useSubmit<T extends FieldValues>(setError: UseFormSetError<T>) {
  const [failure, setFailure] = useState<string | null>(null);

  async function send<R>(
    request: () => Promise<ApiResult<R>>,
    message: string,
    onSuccess: (data: R) => void,
  ) {
    setFailure(null);
    const result = await request();
    if (result.success) {
      toast.success(message);
      onSuccess(result.data);
    } else {
      applyFieldErrors(result, setError);
      setFailure(result.error.message);
    }
  }

  return { failure, send };
}
