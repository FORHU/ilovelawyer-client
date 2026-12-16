"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { ApiError, apiFetch } from "@/lib/api/fetch";
import { graphKeys } from "@/lib/documents/graph";
import { localTimeZone } from "@/lib/documents/graph-groups";
import type { CaseMap } from "./case-map";

/** `timeZone` is the viewer's, so the API counts a date's days left (and Needs you) from their own today. */
export function getCaseMap(caseId: string, timeZone: string = localTimeZone()) {
  return apiFetch<CaseMap>(`/api/client/cases/${caseId}/map?tz=${encodeURIComponent(timeZone)}`);
}

/** Stores this visit; answers with the one before it (null on a first visit). */
export function markMapVisit(caseId: string) {
  return apiFetch<{ previousVisitAt: string | null }>(`/api/client/cases/${caseId}/map/visit`, { method: "POST" });
}

/** Under the case's graph keys, so the graph-updated event refreshes the map too. */
export const caseMapKeys = {
  map: (userId: string | undefined, caseId: string) => [...graphKeys.case(userId, caseId), "map"] as const,
};

function retryMap(failures: number, error: unknown) {
  if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return false;
  return failures < 2;
}

export function useCaseMapQuery(caseId: string, enabled = true) {
  const userId = useSession((s) => s.user?.id);
  return useQuery({
    queryKey: caseMapKeys.map(userId, caseId),
    queryFn: () => getCaseMap(caseId),
    enabled: !!userId && enabled,
    retry: retryMap,
    staleTime: 30_000,
  });
}

/** Records the visit. The map is not read again for it: this visit's new items stay new until the page is left. */
export function useMarkMapVisit(caseId: string) {
  return useMutation({ mutationFn: () => markMapVisit(caseId) });
}

/** The case's documents as the map was last read with, per case: kept outside the tab, so an upload made on the
 * Documents tab is noticed when the Graph tab opens again. */
const documentsSeen = new Map<string, string>();

/** Reads the map again when the case's documents change (`signature` from documentsSignature), even if the
 * change came while the Graph tab was closed. */
export function useRefreshMapOnDocuments(caseId: string, signature: string) {
  const userId = useSession((s) => s.user?.id);
  const cache = useQueryClient();
  useEffect(() => {
    const before = documentsSeen.get(caseId);
    documentsSeen.set(caseId, signature);
    if (before !== undefined && before !== signature) void cache.invalidateQueries({ queryKey: caseMapKeys.map(userId, caseId) });
  }, [cache, caseId, signature, userId]);
}

/** Marks the map out of date without reading it now: the next time the Graph tab opens it reads again (after
 * Upload it or Confirm the date, which leave the tab to change the case). */
export function useMarkMapStale(caseId: string) {
  const userId = useSession((s) => s.user?.id);
  const cache = useQueryClient();
  return () => void cache.invalidateQueries({ queryKey: caseMapKeys.map(userId, caseId), refetchType: "none" });
}
