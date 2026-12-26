"use client";

import { useSyncExternalStore } from "react";
import { getPreferences, setPreferences, subscribe } from "./store";

/** `preferences` is null during server rendering and hydration. */
export function useAppearance() {
  const preferences = useSyncExternalStore(subscribe, getPreferences, () => null);
  return { preferences, setPreferences };
}
