"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";

/** Loads a GET endpoint. `reload` keeps the current data on screen while it refetches. */
export function useApi<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      api<T>("GET", path).then((result) => {
        if (result.success) setData(result.data);
        setError(result.success ? null : result.error.message);
      }),
    [path],
  );
  useEffect(() => void reload(), [reload]);

  return { data, error, reload };
}
