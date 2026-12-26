"use client";

import type { HealthStatus } from "@rental/shared";
import { CircleCheck, CircleDashed, CircleX, Database } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { apiGet } from "@/lib/api-client";

type State = HealthStatus | "checking" | "offline";

function describe(state: State): { tone: StatusTone; icon: typeof CircleX; label: string } {
  if (state === "checking") return { tone: "neutral", icon: CircleDashed, label: "Checking API" };
  if (state === "offline") return { tone: "danger", icon: CircleX, label: "API offline" };
  if (state.database === "connected") {
    return { tone: "success", icon: CircleCheck, label: "API and database online" };
  }
  if (state.database === "not_configured") {
    return { tone: "warning", icon: Database, label: "API online · no database" };
  }
  return { tone: "danger", icon: Database, label: "Database unreachable" };
}

export function ApiStatus() {
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    const controller = new AbortController();

    apiGet<HealthStatus>("/health", { signal: controller.signal })
      .then((response) => setState(response.success ? response.data : "offline"))
      .catch(() => {
        if (!controller.signal.aborted) setState("offline");
      });

    return () => controller.abort();
  }, []);

  const { tone, icon, label } = describe(state);

  return (
    <span role="status">
      <StatusBadge tone={tone} icon={icon}>
        {label}
      </StatusBadge>
    </span>
  );
}
