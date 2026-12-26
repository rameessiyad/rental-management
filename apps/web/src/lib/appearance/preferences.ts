import { z } from "zod";

// The shape of a user's appearance settings. Colour mode is owned by next-themes.

export const accentPresets = [
  { name: "Electric Lime", value: "#d6ff62" },
  { name: "Blue", value: "#3b82f6" },
  { name: "Violet", value: "#8b5cf6" },
  { name: "Teal", value: "#14b8a6" },
  { name: "Orange", value: "#f97316" },
  { name: "Rose", value: "#f43f5e" },
] as const;

export const DEFAULT_ACCENT = accentPresets[0].value;

export const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);

const fields = {
  accent: hexColorSchema.catch(DEFAULT_ACCENT),
  density: z.enum(["comfortable", "compact"]).catch("comfortable"),
  corners: z.enum(["sharp", "soft", "round"]).catch("soft"),
  reduceMotion: z.boolean().catch(false),
  sidebarCollapsed: z.boolean().catch(false),
};

/** Each invalid or missing field falls back on its own, so old data never breaks the app. */
export const preferencesSchema = z.object(fields);

export type AppearancePreferences = z.infer<typeof preferencesSchema>;

export const defaultPreferences: AppearancePreferences = preferencesSchema.parse({});
