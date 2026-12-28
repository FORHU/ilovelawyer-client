"use client";

import { useState, type ReactNode } from "react";
import { Archive, CircleHelp, FileDown, Pencil, Trash2 } from "lucide-react";
import { EditCaseModal } from "@/components/case/edit-case-modal";
import { RemoveCaseModal, type RemoveMode } from "@/components/case/remove-case-modal";
import { useTour } from "@/lib/tour/store";
import type { Case } from "@/lib/types";
import { useT } from "@/components/site/language-provider";
import { useCaseSummaryDownload } from "./use-case-summary-download";

export interface CaseAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  /** Not available right now (its request is already running). */
  disabled?: boolean;
}

/** What the case header's "More actions" menu offers, and the modal that Edit, Archive and Delete open,
 * shared by the desktop and mobile headers so a new action is added once. */
export function useCaseActions(c: Case): { items: CaseAction[]; modal: ReactNode } {
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState<RemoveMode | null>(null);
  const bundle = useCaseSummaryDownload(c, { format: "zip" });
  const t = useT();
  return {
    items: [
      { label: t("Guide"), icon: <CircleHelp size={14} />, onSelect: () => useTour.getState().setGuideOpen(true) },
      { label: t("Edit details"), icon: <Pencil size={14} />, onSelect: () => setEditing(true) },
      ...(bundle.available
        ? [{ label: t("Download case files"), icon: <FileDown size={14} />, onSelect: bundle.start, disabled: bundle.pending }]
        : []),
      { label: t("Archive case"), icon: <Archive size={14} />, onSelect: () => setRemoving("archive") },
      // Delete is offered on every tenant, with no need to archive the case first (#902).
      { label: t("Delete case"), icon: <Trash2 size={14} />, onSelect: () => setRemoving("delete"), danger: true },
    ],
    modal: editing ? (
      <EditCaseModal c={c} onClose={() => setEditing(false)} />
    ) : removing ? (
      <RemoveCaseModal c={c} mode={removing} onClose={() => setRemoving(null)} />
    ) : null,
  };
}
