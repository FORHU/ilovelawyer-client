"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchKrAiTransferNotice, krAiNoticeKey } from "./kr-ai";

export function useKrAiTransferNotice(enabled = true) {
  return useQuery({
    queryKey: krAiNoticeKey,
    queryFn: fetchKrAiTransferNotice,
    enabled,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}
