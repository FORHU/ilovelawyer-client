"use client";

import { useState } from "react";
import { useCasesQuery } from "@/lib/cases/queries";
import { useMarketplaceCase } from "@/lib/lawyers/marketplace";
import { requestCaseId, useDirectoryCase } from "./case-route";

/** The case a lawyer request is for. The phone's profile holds this itself, so its footer names the
 * same case as the RequestPanel in its sheet; elsewhere the panel holds its own. */
export function useRequestCase() {
  const { data: cases = [], isPending, refetch } = useCasesQuery();
  const requestedCase = useDirectoryCase();
  const picked = useMarketplaceCase((s) => s.caseId);
  const [chosen, setChosen] = useState<string | null>(null);
  const caseId = requestCaseId({ requested: requestedCase, chosen, picked, cases });
  const theCase = cases.find((c) => c.id === caseId) ?? null;
  return { cases, isPending, refetch, requestedCase, caseId, theCase, setChosen };
}

export type RequestCase = ReturnType<typeof useRequestCase>;
