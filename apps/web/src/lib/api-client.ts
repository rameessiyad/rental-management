import { API_PREFIX, type ApiResponse } from "@rental/shared";
import { publicEnv } from "@/lib/env";

export async function apiGet<T>(path: string, init?: RequestInit): Promise<ApiResponse<T>> {
  const url = new URL(`${API_PREFIX}${path}`, publicEnv.NEXT_PUBLIC_API_URL);
  const response = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  });
  return (await response.json()) as ApiResponse<T>;
}
