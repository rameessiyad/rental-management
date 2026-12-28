"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { get, remembered } from "@/lib/api-client";

interface Options {
  /**
   * Show the last answer straight away while asking again. For lists and lookups only: a
   * form that copies the data into its fields must wait for the current record.
   */
  cached?: boolean;
}

/** Loads a GET endpoint, or nothing while `path` is null. `reload` keeps the current data on screen while it refetches. */
export function useApi<T>(path: string | null, { cached = false }: Options = {}) {
  const [loaded, setLoaded] = useState<{ path: string; data: T } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(() => {
    const request = ++latest.current;
    if (path === null) return Promise.resolve();
    return get<T>(path, cached).then((result) => {
      // A slower, older response (an earlier search, say) must not replace a newer one.
      if (request !== latest.current) return;
      if (result.success) setLoaded({ path, data: result.data });
      setError(result.success ? null : result.error.message);
    });
  }, [path, cached]);
  useEffect(() => void reload(), [reload]);

  const known = cached && path !== null ? (remembered.get(path) as T | undefined) : undefined;
  const data = loaded?.path === path ? loaded.data : (known ?? loaded?.data ?? null);

  return { data, error, reload };
}
