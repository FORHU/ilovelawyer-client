"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { ApiError, apiFetch } from "@/lib/api/fetch";
import { graphKeys } from "@/lib/documents/graph";
import type { CaseMap } from "./case-map";

export function getCaseMap(caseId: string) {
  return apiFetch<CaseMap>(`/api/client/cases/${caseId}/map`);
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
