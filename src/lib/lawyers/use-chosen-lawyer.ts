"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useT } from "@/components/site/language-provider";
import { ApiError, errorKey } from "@/lib/api/fetch";
import { useSession } from "@/lib/auth/session";
import { chooseCaseLawyer } from "@/lib/cases/api";
import { caseKeys, useCaseQuery } from "@/lib/cases/queries";
import { msg } from "@/lib/i18n/msg";
import { toast } from "@/lib/toast";
import type { Case } from "@/lib/types";
import { useChosenLawyer, type ChosenLawyer } from "./chosen-lawyer";
import { useMarketplaceCase } from "./marketplace";

/** The lawyer the client chose for a case (Find a lawyer): the API's, or one this browser hasn't
 * handed over yet. Undefined until the case is loaded, when nobody can say there's none. */
export function useCaseLawyer(caseId: string): ChosenLawyer | null | undefined {
  const held = useChosenLawyer((s) => s.byCase[caseId]);
  const { data: theCase } = useCaseQuery(caseId);
  return theCase && (theCase.chosenLawyer ?? held ?? null);
}

/** One change at a time per case, so a hand-over still on its way can't undo the client's choice. */
function useChooseCaseLawyer(caseId: string) {
  const queryClient = useQueryClient();
  const userId = useSession((s) => s.user?.id);
  return useMutation({
    scope: { id: `chosen-lawyer:${caseId}` },
    // Offline it fails and says so, rather than wait and move the client on later.
    networkMode: "always",
    mutationFn: (lawyerId: string | null) => chooseCaseLawyer(caseId, lawyerId),
    onSuccess: (updated) => {
      queryClient.setQueryData<Case>(caseKeys.detail(userId, caseId), updated);
      useChosenLawyer.getState().forget(caseId);
      // Also stops a read that began before this, which would bring the old answer back.
      queryClient.invalidateQueries({ queryKey: caseKeys.detail(userId, caseId) });
      queryClient.invalidateQueries({ queryKey: caseKeys.list(userId) });
    },
  });
}

/** The client goes another way: the lawyer comes off the case, then they browse again, with the
 * marketplace set to this case (`pickAnother`), or `matchMe` runs. If the API can't take them off,
 * they stay, and the client is told. */
export function useDropChosenLawyer(caseId: string) {
  const t = useT();
  const router = useRouter();
  const { data: theCase } = useCaseQuery(caseId);
  const choose = useChooseCaseLawyer(caseId);
  const drop = async (then: () => void) => {
    if (choose.isPending) return;
    const page = globalThis.location?.pathname;
    try {
      // An API that predates it has nobody to take off.
      if (theCase?.chosenLawyer === undefined) useChosenLawyer.getState().forget(caseId);
      else await choose.mutateAsync(null);
    } catch (err) {
      toast.error(t(errorKey(err, msg("We couldn't change the lawyer on this case. Try again."))));
      return;
    }
    // Not if the client went to another page meanwhile.
    if (globalThis.location?.pathname === page) then();
  };
  return {
    dropping: choose.isPending,
    pickAnother: () =>
      drop(() => {
        useMarketplaceCase.getState().set(caseId);
        router.push("/lawyers");
      }),
    matchMe: (open: () => void) => drop(open),
  };
}

/** What to do with a lawyer this browser holds for a case (`kept`: who the API has on it, undefined
 * from an API that predates it or before the case is loaded). */
export function handOverStep(held: ChosenLawyer | undefined, kept: Case["chosenLawyer"]): "send" | "forget" | null {
  if (!held || kept === undefined) return null;
  return kept ? "forget" : "send";
}

/** The API won't ever take them: no longer listed, or a request is open. */
export const handOverRefused = (err: unknown) => err instanceof ApiError && (err.status === 404 || err.status === 409);

/** On the case page: a lawyer only this browser has for the case goes to the API, once per visit.
 * One the API refuses (no longer listed, or a request is open) is dropped here too. */
export function useHandOverChosenLawyer(caseId: string) {
  const held = useChosenLawyer((s) => s.byCase[caseId]);
  const kept = useCaseQuery(caseId).data?.chosenLawyer;
  const { mutateAsync } = useChooseCaseLawyer(caseId);
  const tried = useRef<string | null>(null);
  useEffect(() => {
    const step = handOverStep(held, kept);
    const { forget } = useChosenLawyer.getState();
    if (step === "forget") forget(caseId);
    if (step !== "send" || !held || tried.current === caseId) return;
    tried.current = caseId;
    mutateAsync(held.id).catch((err) => {
      if (handOverRefused(err)) forget(caseId);
    });
  }, [caseId, held, kept, mutateAsync]);
}
