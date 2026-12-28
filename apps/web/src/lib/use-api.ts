"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";

/** Loads a GET endpoint, or nothing while `path` is null. `reload` keeps the current data on screen while it refetches. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(() => {
    const request = ++latest.current;
    if (path === null) return Promise.resolve();
    return api<T>("GET", path).then((result) => {
      // A slower, older response (an earlier search, say) must not replace a newer one.
      if (request !== latest.current) return;
      if (result.success) setData(result.data);
      setError(result.success ? null : result.error.message);
    });
  }, [path]);
  useEffect(() => void reload(), [reload]);

  return { data, error, reload };
}
