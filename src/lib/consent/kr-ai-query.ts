"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchKrAiTransferNotice, krAiNoticeKey, krEvidenceAiAllowed } from "./kr-ai";
import { useConsents } from "./consents";

export function useKrEvidenceAiAllowed() {
  const consents = useConsents();
  const notice = useKrAiTransferNotice();
  return krEvidenceAiAllowed(consents.data, notice.data);
}

export function useKrAiTransferNotice(enabled = true) {
  return useQuery({
    queryKey: krAiNoticeKey,
    queryFn: fetchKrAiTransferNotice,
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
