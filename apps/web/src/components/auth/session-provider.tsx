"use client";

import type { SessionContext } from "@rental/shared";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";

const Context = createContext<SessionContext | null>(null);
const RefreshContext = createContext<() => Promise<void>>(async () => {});

/** Re-reads who is signed in, after something shown from the session has changed. */
export const useRefreshSession = () => useContext(RefreshContext);

export function useSession(): SessionContext {
  const session = useContext(Context);
  if (!session) throw new Error("useSession must be used inside SessionProvider");
  return session;
}

/** Ends the session on the server, then reloads so no signed-in state remains. */
export async function logout(): Promise<boolean> {
  const result = await api("POST", "/auth/logout");
  if (result.success) window.location.assign("/login");
  return result.success;
}

// Notices revoked sessions, role changes and company switches made elsewhere.
const RECHECK_MS = 5 * 60 * 1000;

/** Renders its children only once the API has confirmed who is signed in. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionContext | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const tenantId = useRef<string | undefined>(undefined);

  const load = useCallback(async () => {
    const result = await api<SessionContext>("GET", "/auth/me");
    if (result.success) {
      setFailure(null);
      // Never leave one company's screens up under another company's session.
      if (tenantId.current && tenantId.current !== result.data.tenant?.id) {
        window.location.assign("/dashboard");
        return;
      }
      tenantId.current = result.data.tenant?.id;
      setSession(result.data);
    } else if (result.status === 401) {
      const next = `${window.location.pathname}${window.location.search}`;
      // The failed renewal cleared the cookies, so the login page will not bounce back.
      window.location.assign(`/login?expired=1&next=${encodeURIComponent(next)}`);
    } else {
      setFailure(result.error.message);
    }
  }, []);

  useEffect(() => {
    const recheck = () => {
      // Deferred: state is only set once the request comes back.
      if (document.visibilityState === "visible") void Promise.resolve().then(load);
    };
    recheck();
    document.addEventListener("visibilitychange", recheck);
    const timer = window.setInterval(recheck, RECHECK_MS);
    return () => {
      document.removeEventListener("visibilitychange", recheck);
      window.clearInterval(timer);
    };
  }, [load]);

  if (session) {
    return (
      <RefreshContext.Provider value={load}>
        <Context.Provider value={session}>{children}</Context.Provider>
      </RefreshContext.Provider>
    );
  }

  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      {failure ? (
        <div role="alert" className="space-y-4">
          <p className="type-section">{failure}</p>
          <Button onClick={() => void load()}>Try again</Button>
        </div>
      ) : (
        <div role="status" className="animate-pulse">
          <Logo />
          <span className="sr-only">Loading your workspace</span>
        </div>
      )}
    </div>
  );
}
