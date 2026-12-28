"use client";

import { useSyncExternalStore } from "react";

/** Which sidebar groups are folded away, remembered in this browser. */
const KEY = "rental.sidebar.closed-groups";
const listeners = new Set<() => void>();
let closed: string | null = null;

function read() {
  if (closed === null) {
    try {
      closed = localStorage.getItem(KEY) ?? "";
    } catch {
      closed = "";
    }
  }
  return closed;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useNavGroups() {
  const value = useSyncExternalStore(subscribe, read, () => "");
  const titles = value ? value.split("|") : [];

  function toggle(title: string) {
    const next = titles.includes(title)
      ? titles.filter((entry) => entry !== title)
      : [...titles, title];
    closed = next.join("|");
    try {
      localStorage.setItem(KEY, closed);
    } catch {
      // Private browsing: the choice lasts for this visit only.
    }
    listeners.forEach((listener) => listener());
  }

  return { isOpen: (title: string) => !titles.includes(title), toggle };
}
