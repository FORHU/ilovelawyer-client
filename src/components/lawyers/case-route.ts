"use client";

import { useSearchParams } from "next/navigation";

/** Retain the case even when a profile or directory link is refreshed or opened in another tab. */
export function useDirectoryCase() {
  return useSearchParams().get("caseId");
}

export function directoryHref(caseId: string | null, lawyerId?: string) {
  const path = lawyerId ? `/lawyers/${encodeURIComponent(lawyerId)}` : "/lawyers";
  return caseId ? `${path}?caseId=${encodeURIComponent(caseId)}` : path;
}

/** Which case a request is for: an explicit link stays bound to its case; independent browsing uses
 * the case chosen here, then the one picked in the directory, then the first. */
export function requestCaseId({
  requested,
  chosen,
  picked,
  cases,
}: {
  requested: string | null;
  chosen: string | null;
  picked: string | null;
  cases: readonly { id: string }[];
}): string | null {
  return requested ?? chosen ?? (cases.some((c) => c.id === picked) ? picked : null) ?? cases[0]?.id ?? null;
}
