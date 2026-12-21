"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useSite } from "@/components/site/site-provider";
import { useArchivedCasesQuery, useCasesQuery, usePendingCases } from "@/lib/cases/queries";

const FirstCaseContext = createContext(false);

/**
 * A new client's first case: New case (/cases/new) on a story site, for an account with no case yet.
 * The page is shown in focus, without the sidebar or the app header, so the story is the only thing
 * on screen (AppShell). Once on, it stays on for this visit to New case: the story makes the case
 * part-way through, and the screen shouldn't change around it. While the cases are still being
 * counted it's on too, so a new client never sees the sidebar flash in and out.
 */
export function FirstCaseProvider({ children }: { children: ReactNode }) {
  const onNewCase = usePathname() === "/cases/new";
  const story = useSite().storyIntake === "open";
  const cases = useCasesQuery();
  const [latched, setLatched] = useState(false);

  // Nothing active isn't enough: a client who archived or deleted every case they had has made one
  // before, and New case from their empty list is not their first (#393). The other two lists say
  // so, and are asked for only when there is nothing active to go on.
  const noneActive = cases.data?.length === 0;
  const elsewhere = onNewCase && story && noneActive;
  const archived = useArchivedCasesQuery(elsewhere);
  const pending = usePendingCases(elsewhere);
  const none = noneActive && archived.data?.length === 0 && pending.data?.length === 0;
  // Set during render, React's way of keeping a value from an earlier render.
  if (onNewCase && story && none && !latched) setLatched(true);
  if (!onNewCase && latched) setLatched(false);

  const counting = cases.isPending || (elsewhere && (archived.isPending || pending.isPending));
  const first = onNewCase && story && (latched || counting);
  return <FirstCaseContext.Provider value={first}>{children}</FirstCaseContext.Provider>;
}

export function useFirstCase() {
  return useContext(FirstCaseContext);
}
