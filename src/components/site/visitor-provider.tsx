"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { restoreSession } from "@/lib/auth/api";
import { useSession } from "@/lib/auth/session";
import { seemsSignedIn } from "@/lib/auth/session-hint";

const HintContext = createContext(false);

/**
 * Whether a public page's visitor is signed in. `hint` is what the server read from the request's
 * session flag (lib/auth/session-hint.ts), so the first paint already has the right links; the real
 * check runs once per page load, with no request when the browser has no flag, and then decides.
 */
export function VisitorProvider({ hint, children }: { hint: boolean; children: ReactNode }) {
  useEffect(() => {
    void restoreSession();
  }, []);
  return <HintContext.Provider value={hint}>{children}</HintContext.Provider>;
}

export function useSignedInVisitor(): boolean {
  const hint = useContext(HintContext);
  const status = useSession((s) => s.status);
  return seemsSignedIn(status, hint);
}
