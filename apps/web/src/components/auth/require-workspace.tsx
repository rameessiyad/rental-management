"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useSession } from "@/components/auth/session-provider";

/** Accounts without a company are sent to create one. */
export function RequireWorkspace({ children }: { children: ReactNode }) {
  const { tenant } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!tenant) router.replace("/onboarding/workspace" as Route);
  }, [tenant, router]);

  return tenant ? children : null;
}
