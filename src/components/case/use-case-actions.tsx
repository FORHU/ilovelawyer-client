"use client";

import { useState, type ReactNode } from "react";
import { Archive, CircleHelp, FileDown, Scale, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { GetLawyerAction } from "./get-lawyer-action";
import { GetLawyerCard } from "./overview/overview-sections";
import { InviteOwnLawyerCard } from "./overview/invite-own-lawyer-card";
import { RemoveCaseModal, type RemoveMode } from "@/components/case/remove-case-modal";
import { useTour } from "@/lib/tour/store";
import type { Case } from "@/lib/types";
import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { offersDelete } from "@/lib/cases/removal";
import { useCaseSummaryDownload } from "./use-case-summary-download";

export interface CaseAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  /** Not available right now (its request is already running). */
  disabled?: boolean;
}

/** What the case header's "More actions" menu offers, and the modal that Archive and Delete open,
 * shared by the desktop and mobile headers so a new action is added once. */
export function useCaseActions(c: Case): { items: CaseAction[]; modal: ReactNode } {
  const [lawyers, setLawyers] = useState(false);
  const [removing, setRemoving] = useState<RemoveMode | null>(null);
  const bundle = useCaseSummaryDownload(c, { format: "zip" });
  const t = useT();
  const { archiveBeforeDelete, clientRequests, code } = useSite();
  return {
    items: [
      { label: t("Guide"), icon: <CircleHelp size={14} />, onSelect: () => useTour.getState().setGuideOpen(true) },
      ...(clientRequests === "open" || code === "KR"
        ? [{ label: t("Lawyer options"), icon: <Scale size={14} />, onSelect: () => setLawyers(true) }]
        : []),
      ...(bundle.available
        ? [{ label: t("Download case files"), icon: <FileDown size={14} />, onSelect: bundle.start, disabled: bundle.pending }]
        : []),
      { label: t("Archive case"), icon: <Archive size={14} />, onSelect: () => setRemoving("archive") },
      // The case page shows an active case: an archive-first site (KR) deletes only from Archived.
      ...(offersDelete(archiveBeforeDelete, "ACTIVE")
        ? [{ label: t("Delete case"), icon: <Trash2 size={14} />, onSelect: () => setRemoving("delete"), danger: true }]
        : []),
    ],
    modal: lawyers ? <Modal open onClose={() => setLawyers(false)} title={t("Lawyer options")}>
      <GetLawyerAction caseId={c.id} />
      <GetLawyerCard caseId={c.id} />
      <InviteOwnLawyerCard caseId={c.id} />
    </Modal> : removing ? <RemoveCaseModal c={c} mode={removing} onClose={() => setRemoving(null)} /> : null,
  };
}
