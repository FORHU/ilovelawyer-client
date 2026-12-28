"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth/session";
import type { NewCase } from "@/lib/cases/api";
import { budgetFromDraft, type BudgetDraft } from "@/lib/cases/budget";
import { removeDraft } from "@/lib/cases/drafts";
import { composeNotes } from "@/lib/cases/notes";
import { useCreateCaseMutation, useUploadAll } from "@/lib/cases/queries";
import { useSite } from "@/components/site/site-provider";
import { krAiNoticePending } from "@/lib/consent/kr-ai";
import { useKrAiTransferNotice } from "@/lib/consent/kr-ai-query";
import { useSensitiveInfoGate } from "@/lib/consent/sensitive-info";
import { useFailedUploads } from "@/lib/failed-uploads";
import { errorKey } from "@/lib/api/fetch";
import { msg } from "@/lib/i18n/msg";
import { tr } from "@/lib/i18n/translate";
import { pendingLawyerId, useChosenLawyer } from "@/lib/lawyers/chosen-lawyer";
import { isCurrentAccount } from "@/lib/store";
import { toast } from "@/lib/toast";
import { regionFields, type CaseRegion, type OtherParty, type Side } from "@/lib/types";
import { useWizard } from "@/lib/wizard-store";

/** What the new-case wizard asks for. */
export interface CaseDraft {
  title: string;
  region: CaseRegion | "";
  where: string;
  /** Case area codes, one or more. */
  areas: string[];
  side: Side;
  others: OtherParty[];
  happened: string;
  wants: string;
  budget: BudgetDraft;
}

/** What POST /api/client/cases needs, from the wizard's answers. */
export function newCaseFromDraft(draft: CaseDraft, includeBudget = true, regionQuestion = true): NewCase {
  return {
    title: draft.title.trim(),
    areas: draft.areas,
    // No answer is "not known yet", never outside the UK (#973).
    ...(regionQuestion && draft.region ? regionFields(draft.region) : { ukJurisdiction: null, outsideUk: false }),
    where: draft.where.trim(),
    side: draft.side || null,
    others: draft.others.filter((o) => o.name.trim()).map(({ name, role }) => ({ name: name.trim(), role })),
    notes: composeNotes({ happened: draft.happened, wants: draft.wants }) || undefined,
    ...(includeBudget ? { budget: budgetFromDraft(draft.budget) } : {}),
  };
}

/**
 * Whether the screen that started a create is still showing. A create that finishes after the
 * client has moved on (another page, or a fresh New case) carries on without pulling them back.
 */
export function useStillHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return () => here.current;
}

/**
 * Creates the case from the wizard (cases are free), then uploads its files and opens it. A file
 * that didn't upload is kept for a retry on the case's Documents tab. A failed create leaves the
 * wizard as it is, so the client can press the button again.
 */
export function useCreateCaseFromWizard() {
  const router = useRouter();
  const createCase = useCreateCaseMutation();
  const uploadAll = useUploadAll();
  const site = useSite();
  const notice = useKrAiTransferNotice(site.code === "KR");
  const ensureAgreed = useSensitiveInfoGate();
  const stillHere = useStillHere();
  const [creating, setCreating] = useState(false);
  // A translation key (or the API's own text): the screen shows it with t().
  const [error, setError] = useState("");

  const create = async (mode: "chat" | "form") => {
    const userId = useSession.getState().user?.id;
    if (creating || !userId) return;
    setCreating(true);
    setError("");
    // Asked before what they wrote or attached could reach the AI (#173). Declining still makes the
    // case; the AI just doesn't read it.
    if (!krAiNoticePending(site.code, notice.data)) await ensureAgreed();
    if (!isCurrentAccount(userId)) return;
    const w = useWizard.getState();
    const { round, draftId } = w;
    let created;
    try {
      created = await createCase.mutateAsync({ ...newCaseFromDraft(w, site.code !== "KR", site.regionQuestion), chosenLawyerId: pendingLawyerId(userId) });
    } catch (err) {
      setCreating(false);
      return setError(errorKey(err, msg("We couldn't create the case. Try again.")));
    }
    if (!isCurrentAccount(userId)) return;
    // It's a case now, not a draft.
    if (draftId) removeDraft(draftId);
    // A lawyer chosen first (Find a lawyer) goes with the case.
    useChosenLawyer.getState().attach(created.id, userId, created.chosenLawyer);
    const notUploaded = await uploadAll(created.id, w.files);
    if (!isCurrentAccount(userId)) return;
    useFailedUploads.getState().set(created.id, notUploaded);
    // A New case pressed meanwhile has its own draft, which isn't this one to clear.
    if (useWizard.getState().round === round) {
      w.reset();
      useWizard.setState({ draftId: null });
    }
    if (notUploaded.length) {
      const names = notUploaded.map((file) => file.name).join(", ");
      const title = notUploaded.length === 1
        ? tr("Your case is created, but one file didn't upload.")
        : tr("Your case is created, but {n} files didn't upload.", { n: notUploaded.length });
      toast.error(title, {
        description: notUploaded.length === 1
          ? tr("{names}. You can try it again from Documents.", { names })
          : tr("{names}. You can try them again from Documents.", { names }),
        durationMs: 15_000,
      });
    } else {
      toast.success(tr("Your case is created."));
    }
    setCreating(false);
    if (stillHere()) router.push(`/cases/${created.id}`);
  };

  return { create, creating, error };
}
