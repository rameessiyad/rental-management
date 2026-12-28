"use client";

import type { TenantProfile } from "@rental/shared";
import { useApi } from "@/lib/use-api";

export const useCurrency = () =>
  useApi<TenantProfile>("/tenants/current", { cached: true }).data?.currency;
