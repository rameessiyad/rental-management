export const APP_NAME = "Rental";
export const API_PREFIX = "/api/v1";

export const AUTH_COOKIES = {
  access: "rental_at",
  refresh: "rental_rt",
  /** Holds no secret: only says "this browser has a session". */
  marker: "rental_session",
} as const;
