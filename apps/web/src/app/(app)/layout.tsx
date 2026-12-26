import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { SIDEBAR_COOKIE } from "@/lib/appearance/storage-keys";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const collapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "true";

  return <AppShell defaultCollapsed={collapsed}>{children}</AppShell>;
}
