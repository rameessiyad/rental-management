"use client";

import type { TenantProfile } from "@rental/shared";
import { useApi } from "@/lib/use-api";

export const useCurrency = () => useApi<TenantProfile>("/tenants/current").data?.currency;
