"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { EvidenceNoteReview } from "@/components/evidence/evidence-note-review";
import { useDeleteDocumentMutation, useRetryDocumentMutation } from "@/lib/cases/queries";
import { useFolderPath, useMoveToFolder } from "@/lib/cases/folders";
import { MoveToFolderModal } from "./folder-dialogs";
import type { CaseDocument, MissingEvidenceItem } from "@/lib/types";
import { documentMeta, failureMessage, useDocumentStatus } from "../document-row";
import { ConnectedDocuments } from "../graph/connected-documents";

export function DocumentDetails({
  caseId,
  doc,
  close,
  preview,
  previewing,
  originalError,
  citeLabels,
  overview,
  gap,
}: {
  caseId: string;
  doc: CaseDocument;
  close: () => void;
  preview: () => void;
  previewing: boolean;
  originalError?: string;
  citeLabels: string[];
  overview: () => void;
  gap: MissingEvidenceItem | null;
}) {
  const site = useSite();
  const t = useT(),
    status = useDocumentStatus(doc);
  const retry = useRetryDocumentMutation(caseId),
    remove = useDeleteDocumentMutation(caseId);
  const move = useMoveToFolder(caseId);
  const [moving, setMoving] = useState(false);
  // The folder it's in, by name: the last of its breadcrumb.
  const folderName = useFolderPath(caseId, doc.folderId ?? null).data?.at(-1)?.name;
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal open onClose={close} title={doc.name} subtitle={documentMeta(doc)}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`rounded-full px-2 py-1 ${status.className}`}>{t(status.text)}</span>
        <span>{doc.folderId ? (folderName ?? "…") : t("Unfiled")}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={preview} disabled={previewing}>
          {t(previewing ? "Opening…" : "Open")}
        </Button>
        <Button
          variant="soft"
          onClick={() => {
            move.reset();
            setMoving(true);
          }}
        >
          {t("Move to folder")}
        </Button>
      </div>
      {moving && (
        <MoveToFolderModal
          caseId={caseId}
          title={t("Move {name}", { name: doc.name })}
          startFolderId={doc.folderId ?? null}
          pending={move.isPending}
          error={move.isError ? t("Could not move the document. Try again.") : null}
          onClose={() => setMoving(false)}
          onMove={(folderId) => move.mutate({ ids: [doc.id], folderId }, { onSuccess: () => setMoving(false) })}
        />
      )}
      {move.isSuccess && <p role="status">{t("Moved.")}</p>}
      {originalError && <p role="alert">{originalError}</p>}
      {doc.status === "FAILED" && (
        <div>
          <p className="mb-2 text-sm text-error">{t(failureMessage(doc))}</p>
          <Button variant="soft" disabled={retry.isPending} onClick={() => retry.mutate(doc.id)}>
            {t("Retry reading")}
          </Button>
        </div>
      )}
      {retry.error && <p role="alert">{retry.error.message}</p>}
      {doc.note && <p className="whitespace-pre-wrap break-words text-sm">{doc.note}</p>}
      {site.code === "KR" && <EvidenceNoteReview caseId={caseId} document={doc} outlined />}
      {gap && (
        <p className="text-sm">
          {t("Resolved evidence gap")}: {gap.label}
        </p>
      )}
      <div className="border-t border-line pt-3">
        <h3 className="font-semibold">{t("Cited in your overview")}</h3>
        {citeLabels.length ? (
          citeLabels.map((label, i) => (
            <button key={i} type="button" className="block min-h-11 text-left underline" onClick={overview}>
              {label}
            </button>
          ))
        ) : (
          <p className="mt-2 text-sm text-ink-2">{t("Nothing in your overview comes from this file yet.")}</p>
        )}
      </div>
      {doc.status === "READY" && <ConnectedDocuments caseId={caseId} documentId={doc.id} documentName={doc.name} />}
      <p className="text-xs text-ink-2">
        {t(
          "Only you can see this file. A lawyer sees it once you confirm them — before that, they only see an anonymised summary.",
        )}
      </p>
      {/* #410: Remove looks like a button and reads as destructive, like Delete case. */}
      {confirm ? (
        <div className="flex flex-col gap-3 rounded-xl border border-error-line bg-error-bg p-3">
          <p className="text-sm text-error-ink">{t("Remove this document? The overview will need updating.")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" autoFocus disabled={remove.isPending} onClick={() => setConfirm(false)}>
              {t("Cancel")}
            </Button>
            <Button
              variant="danger"
              className="normal-case! text-[13px]! tracking-normal"
              disabled={remove.isPending}
              onClick={() => remove.mutate(doc.id, { onSuccess: close })}
            >
              {remove.isPending ? t("Removing…") : t("Remove")}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="soft"
          className="self-start border-error-line! text-error! hover:bg-error-bg"
          onClick={() => setConfirm(true)}
        >
          <Trash2 size={15} aria-hidden />
          {t("Remove")}
        </Button>
      )}
      {remove.error && <p role="alert">{remove.error.message}</p>}
    </Modal>
  );
}

/** In place of the sheet when it fails to draw (#435): the page behind stays, and closing it and opening the file
 * again draws the sheet afresh. */
export function DocumentDetailsFailed({ name, close }: { name: string; close: () => void }) {
  const t = useT();
  return (
    <Modal open onClose={close} title={name}>
      <p role="alert" className="text-sm">
        {t("Couldn't show this file. Close and try again.")}
      </p>
      <Button variant="soft" className="self-start" onClick={close}>
        {t("Close")}
      </Button>
    </Modal>
  );
}
