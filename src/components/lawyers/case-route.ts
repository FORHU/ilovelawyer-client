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
