import { accentVariables } from "./colors";
import { defaultPreferences, preferencesSchema, type AppearancePreferences } from "./preferences";
import { PREFERENCES_KEY, SIDEBAR_COOKIE, SNAPSHOT_KEY } from "./storage-keys";

/**
 * Where preferences live. To move them to user profiles later, replace `load` and `save`
 * (keeping localStorage as the pre-paint cache); nothing else needs to change.
 */
const adapter = {
  load(): string {
    try {
      return localStorage.getItem(PREFERENCES_KEY) ?? "";
    } catch {
      return "";
    }
  },
  save(preferences: AppearancePreferences) {
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(toDocument(preferences)));
    } catch {
      // Storage can be blocked; the choice still applies for this visit.
    }
    document.cookie = `${SIDEBAR_COOKIE}=${preferences.sidebarCollapsed}; path=/; max-age=31536000; samesite=lax`;
  },
};

function toDocument({ accent, density, corners, reduceMotion }: AppearancePreferences) {
  return {
    vars: accentVariables(accent),
    data: { density, corners, motion: reduceMotion ? "reduced" : "full" },
  };
}

export function applyToDocument(preferences: AppearancePreferences) {
  const { vars, data } = toDocument(preferences);
  const root = document.documentElement;
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  Object.assign(root.dataset, data);
}

function parse(raw: string): AppearancePreferences {
  try {
    return preferencesSchema.parse(raw ? JSON.parse(raw) : {});
  } catch {
    return defaultPreferences;
  }
}

const listeners = new Set<() => void>();
let current: AppearancePreferences | null = null;

export function getPreferences() {
  current ??= parse(adapter.load());
  return current;
}

export function setPreferences(patch: Partial<AppearancePreferences>) {
  current = { ...getPreferences(), ...patch };
  applyToDocument(current);
  adapter.save(current);
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  // Keeps other open tabs in step.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== PREFERENCES_KEY) return;
    current = parse(event.newValue ?? "");
    applyToDocument(current);
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
