"use client";

import { useOpenDocument } from "../document-row";
import { ErrorBox } from "@/components/ui/banner";
import { useT } from "@/components/site/language-provider";
import { Responsive } from "@/components/device/responsive";
import type { Case } from "@/lib/types";
import { OverviewDesktop } from "./overview.desktop";
import { OverviewMobile } from "./overview.mobile";

export interface OverviewProps {
  c: Case;
  onOpenDocument: (documentId: string) => void;
  onOpenChat: () => void;
  /** To the Lawyer tab, once a request is with a lawyer (ChosenLawyerCard). */
  onOpenLawyer?: () => void;
}

/** What the AI has gathered about the case: one view per device, one hook (use-overview). */
export function Overview(props: OverviewProps) {
  const t = useT();
  const { open, modal, openingId, failure } = useOpenDocument(props.c.id, props.c.documents);
  return (
    <>
      {modal}
      {openingId && <span role="status" className="sr-only">{t("Opening…")}</span>}
      {failure && (
        <div className="flex items-center gap-3 p-2">
          <ErrorBox message={failure.message} />
          {props.c.documents.some((doc) => doc.id === failure.id) && (
            <button type="button" onClick={() => props.onOpenDocument(failure.id)} className="underline">
              {t("Show in Documents")}
            </button>
          )}
        </div>
      )}
      <Responsive desktop={<OverviewDesktop {...props} onOpenDocument={open} />} mobile={<OverviewMobile {...props} onOpenDocument={open} />} />
    </>
  );
}
