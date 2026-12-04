"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { EvidenceNoteReview } from "@/components/evidence/evidence-note-review";
import { useDeleteDocumentMutation, useMoveDocuments, useRetryDocumentMutation } from "@/lib/cases/queries";
import type { CaseDocument, MissingEvidenceItem } from "@/lib/types";
import { documentMeta, failureMessage, useDocumentStatus } from "../document-row";

export function DocumentDetails({
  caseId,
  doc,
  close,
  preview,
  previewing,
  originalError,
  citeLabels,
  overview,
  folders,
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
  folders: string[];
  gap: MissingEvidenceItem | null;
}) {
  const site = useSite();
  const t = useT(),
    status = useDocumentStatus(doc);
  const retry = useRetryDocumentMutation(caseId),
    remove = useDeleteDocumentMutation(caseId);
  const move = useMoveDocuments(caseId);
  const [destination, setDestination] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal open onClose={close} title={doc.name} subtitle={documentMeta(doc)}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`rounded-full px-2 py-1 ${status.className}`}>{t(status.text)}</span>
        <span>{doc.category || t("Unfiled")}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={preview} disabled={previewing}>
          {t(previewing ? "Opening…" : "Open")}
        </Button>
        <Button
          variant="soft"
          onClick={() => {
            move.reset();
            setDestination(doc.category ?? "");
          }}
        >
          {t("Move to folder")}
        </Button>
      </div>
      {destination !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="min-h-11 max-w-full rounded-lg border border-line-input px-2"
            aria-label={t("Destination folder")}
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
          >
            <option value="">{t("Unfiled")}</option>
            {folders.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <Button
            disabled={move.isPending || destination === (doc.category ?? "")}
            onClick={() =>
              move.mutate(
                { documentIds: [doc.id], category: destination || null },
                { onSuccess: () => setDestination(null) },
              )
            }
          >
            {t("Move")}
          </Button>
          <Button variant="quiet" disabled={move.isPending} onClick={() => setDestination(null)}>
            {t("Cancel")}
          </Button>
        </div>
      )}
      {move.isSuccess && (
        <p role="status">{t("Moved to {folder}", { folder: move.data.category || t("Unfiled") })}</p>
      )}
      {move.isError && <p role="alert">{t("Could not move the document. Try again.")}</p>}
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
      {site.code === "KR" && <EvidenceNoteReview caseId={caseId} document={doc} />}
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
      <p className="text-xs text-ink-2">
        {t(
          "Only you can see this file. A lawyer sees it once you confirm them — before that, they only see an anonymised summary.",
        )}
      </p>
      {confirm ? (
        <div>
          <p>{t("Remove this document? The overview will need updating.")}</p>
          <div className="mt-2 flex gap-2">
            <Button
              variant="soft"
              disabled={remove.isPending}
              onClick={() => remove.mutate(doc.id, { onSuccess: close })}
            >
              {t("Remove")}
            </Button>
            <Button variant="quiet" onClick={() => setConfirm(false)}>
              {t("Cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="quiet" onClick={() => setConfirm(true)}>
          {t("Remove")}
        </Button>
      )}
      {remove.error && <p role="alert">{remove.error.message}</p>}
    </Modal>
  );
}
