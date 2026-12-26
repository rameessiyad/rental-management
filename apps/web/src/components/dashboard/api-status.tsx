"use client";

import type { HealthStatus } from "@rental/shared";
import { CircleCheck, CircleDashed, CircleX, Database, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { StatusBadge, type StatusTone } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { apiGet } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type Result = HealthStatus | "offline";
type State = Result | "checking";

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

async function fetchHealth(signal?: AbortSignal): Promise<Result> {
  try {
    const response = await apiGet<HealthStatus>("/health", { signal });
    return response.success ? response.data : "offline";
  } catch {
    return "offline";
  }
}

export function ApiStatus() {
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    const controller = new AbortController();
    void fetchHealth(controller.signal).then((result) => {
      if (!controller.signal.aborted) setState(result);
    });
    return () => controller.abort();
  }, []);

  const recheck = useCallback(async () => {
    setState("checking");
    const result = await fetchHealth();
    setState(result);

    const { tone, label } = describe(result);
    const notify = { success: toast.success, warning: toast.warning, danger: toast.error };
    notify[tone as keyof typeof notify](label);
  }, []);

  const { tone, icon, label } = describe(state);

  return (
    <div className="flex items-center gap-1">
      <span role="status">
        <StatusBadge tone={tone} icon={icon}>
          {label}
        </StatusBadge>
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Check API status again"
            onClick={() => void recheck()}
            disabled={state === "checking"}
          >
            <RefreshCw className={cn(state === "checking" && "animate-spin")} />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Check again</TooltipContent>
      </Tooltip>
    </div>
  );
}
