import { useEffect, useState } from "react";
import { failureMessage } from "@/lib/cases/document-failure";
import { msg } from "@/lib/i18n/msg";
import type { T } from "@/lib/i18n/translate";
import { toast } from "@/lib/toast";

/** A file on the case that won't reach the lawyer: it couldn't be read (#193), or it's still being
 * read (PENDING) and may not be ready when the request is sent. Only ACTIVE files are listed. */
export interface ExcludedDocument {
  id: string;
  name: string;
  reason: "CORRUPTED" | "UNSUPPORTED" | "PROCESSING_FAILED" | "PENDING";
}

/** The files to name. FAILED files can't be chosen, so they're always listed. A PENDING file can be
 * chosen, so it's listed only when it is: a file the client left out isn't theirs to worry about.
 * `selectedIds` undefined means every file is sent (PH). */
export function excludedToNotify(excluded: readonly ExcludedDocument[] | undefined, selectedIds?: readonly string[]) {
  return (excluded ?? []).filter((d) => d.reason !== "PENDING" || !selectedIds || selectedIds.includes(d.id));
}

/** Why one file won't reach the lawyer, as a translation key. Corrupted and unsupported read as on
 * the Documents tab; a processing failure may be retried or the file uploaded again there (a missing
 * file can't be retried, only replaced). */
export function excludedReason(reason: ExcludedDocument["reason"]) {
  if (reason === "PENDING") return msg("Still being read. It may not be sent.");
  if (reason === "PROCESSING_FAILED") return msg("We couldn't process this file. Try again or upload it again from Documents.");
  return failureMessage({ failureReason: reason });
}

export const EXCLUDED_TOAST_KEY = "excluded-documents";

/** Shows the notice for `excluded`, replacing the one already up, or takes it down when there's
 * nothing to name. It has no timer; sending is still allowed. */
export function showExcludedDocumentsToast(
  t: T,
  caseId: string,
  excluded: readonly ExcludedDocument[],
  onOpenDocuments?: () => void,
) {
  if (!excluded.length) {
    toast.dismiss(EXCLUDED_TOAST_KEY);
    return;
  }
  // Only files still being read: they may yet be sent, so don't say they can't be read.
  const stillReading = excluded.every((d) => d.reason === "PENDING");
  toast.warning(stillReading
    ? t("Some of your uploaded documents are still being read and may not be sent to the lawyer.")
    : t("Some of your uploaded documents cannot be read and will not be sent to the lawyer."), {
    key: EXCLUDED_TOAST_KEY,
    durationMs: null,
    description: t("Please upload a supported file format or replace the affected documents if you want the lawyer to review them."),
    items: excluded.map((d) => ({ label: d.name, detail: t(excludedReason(d.reason)) })),
    link: { href: `/cases/${encodeURIComponent(caseId)}?tab=docs`, label: t("Go to Documents"), onClick: onOpenDocuments },
  });
}

/** One form's notice: shown the first time the list loads (the form opening) and again whenever the
 * files, their reasons or the language change, but not when a refetch brings back the same list.
 * `excluded` undefined means it hasn't loaded yet: nothing is shown or taken down until it has. */
export function createExcludedNotice() {
  let last: string | null = null;
  const notify = (t: T, caseId: string, excluded: readonly ExcludedDocument[] | undefined, onOpenDocuments?: () => void) => {
    if (!excluded) return;
    // As the client reads it, so a language switch shows it again in the new language.
    const signature = `${caseId}#${excluded.map((d) => `${d.id}:${d.name}:${t(excludedReason(d.reason))}`).join("|")}`;
    if (signature === last) return;
    last = signature;
    showExcludedDocumentsToast(t, caseId, excluded, onOpenDocuments);
  };
  /** The form closed: take its notice down, and show it afresh if the form opens again. */
  notify.close = () => {
    last = null;
    toast.dismiss(EXCLUDED_TOAST_KEY);
  };
  return notify;
}

/** The notice on a request form (lawyer-request-modal.tsx, scoped-consultation-form.tsx). It stays
 * until the client dismisses it or closes the form (cancelled or sent), so it never outlives the
 * request it's about. */
export function useExcludedDocumentsToast(
  t: T,
  caseId: string,
  excluded: readonly ExcludedDocument[] | undefined,
  onOpenDocuments?: () => void,
) {
  const [notice] = useState(createExcludedNotice);
  // No dependency list on purpose: the notice compares the list itself, so a render with the same
  // files does nothing.
  useEffect(() => notice(t, caseId, excluded, onOpenDocuments));
  useEffect(() => notice.close, [notice]);
}
