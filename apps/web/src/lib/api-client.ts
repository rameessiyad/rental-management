import { API_PREFIX, type ApiFailure, type ApiResponse } from "@rental/shared";

/**
 * Calls the API on this origin. Tokens live in HttpOnly cookies, so there is nothing to
 * store or attach here; an expired access token is renewed once and the call repeated.
 */

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type ApiResult<T> = ApiResponse<T> & { status: number };

const offline: ApiFailure = {
  success: false,
  error: {
    code: "SERVICE_UNAVAILABLE",
    message: "Can’t reach Rental right now. Check your connection and try again.",
  },
};

async function send<T>(method: Method, path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`${API_PREFIX}${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { ...((await response.json()) as ApiResponse<T>), status: response.status };
  } catch {
    return { ...offline, status: 0 };
  }
}

type Renewal = "renewed" | "expired" | "unavailable";
let renewal: Promise<Renewal> | null = null;

async function renew(): Promise<Renewal> {
  // Another tab may have renewed while this one waited for the lock.
  const current = await send("GET", "/auth/me");
  if (current.success) return "renewed";
  const refreshed = await send("POST", "/auth/refresh");
  if (refreshed.success) return "renewed";
  return refreshed.status === 401 ? "expired" : "unavailable";
}

// Refresh tokens work once, so renewals are serialised within and across tabs.
function renewSession(): Promise<Renewal> {
  renewal ??= (
    navigator.locks ? navigator.locks.request("rental-session-renewal", renew) : renew()
  ).finally(() => {
    renewal = null;
  });
  return renewal;
}

/**
 * The last answer to each GET that asked to be remembered, and the GETs now in the air.
 * Any change sent to the API forgets both, so nothing from before it is shown again.
 */
export const remembered = new Map<string, unknown>();
const inFlight = new Map<string, Promise<ApiResult<unknown>>>();
let generation = 0;

function forget() {
  generation += 1;
  remembered.clear();
  inFlight.clear();
}

/** Components asking for the same thing at the same moment share one request. */
export function get<T>(path: string, remember = false): Promise<ApiResult<T>> {
  let request = inFlight.get(path) as Promise<ApiResult<T>> | undefined;
  if (!request) {
    request = call<T>("GET", path).finally(() => {
      if (inFlight.get(path) === request) inFlight.delete(path);
    });
    inFlight.set(path, request);
  }
  if (!remember) return request;
  const asked = generation;
  return request.then((result) => {
    // An answer that was on its way while something changed may already be out of date.
    if (result.success && asked === generation) remembered.set(path, result.data);
    return result;
  });
}

export async function api<T>(method: Method, path: string, body?: unknown): Promise<ApiResult<T>> {
  if (method === "GET") return call<T>(method, path, body);
  forget();
  try {
    return await call<T>(method, path, body);
  } finally {
    forget();
  }
}

async function call<T>(method: Method, path: string, body?: unknown): Promise<ApiResult<T>> {
  const first = await send<T>(method, path, body);
  // Sign-in style endpoints answer 401 for reasons a new token would not change.
  const renewable = !path.startsWith("/auth/") || path === "/auth/me";
  if (first.status !== 401 || !renewable) return first;

  const outcome = await renewSession();
  if (outcome === "renewed") return send<T>(method, path, body);
  return outcome === "expired" ? first : { ...offline, status: 0 };
}

/** Only same-site paths, so a crafted link cannot redirect elsewhere after sign-in. */
export function safeNextPath(next: string | null | undefined): string {
  return next && /^\/(?![/\\])/.test(next) ? next : "/dashboard";
}
