type Blanked<T> = { [K in keyof T]: T[K] | null };

/**
 * Forms send "" for an emptied field; the database stores that as NULL. Pass only optional
 * fields: required ones are validated as non-empty and are never blank.
 */
export function blankToNull<T extends object>(data: T): Blanked<T> {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, value === "" ? null : value]),
  ) as Blanked<T>;
}
