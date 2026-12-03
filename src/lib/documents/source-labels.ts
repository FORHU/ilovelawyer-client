import { formatBytes, formatDateTime } from "@/lib/format";
import type { T } from "@/lib/i18n/translate";
import type { CaseDocument, IntakeSource } from "@/lib/types";

/** What one source reads as: "You entered" (the case form), "You said" (opens the chat at that
 * point — the Interview tab has no per-message anchor yet, so this switches tabs only), or
 * "From {document}, p.N" (opens the original over the overview). A document whose name we don't have
 * (removed from the case since) falls back to "From a document". */
function labelFor(t: T, s: IntakeSource): string {
  if (s.kind === "CASE_DETAILS") return t("You entered");
  if (s.kind === "CLIENT") return t("You said");
  if (!s.documentName) return s.page ? t("From a document, p.{page}", { page: s.page }) : t("From a document");
  return s.page ? t("From {name}, p.{page}", { name: s.documentName, page: s.page }) : t("From {name}", { name: s.documentName });
}

/** Disambiguate equally named citations with case context. Use the record ID only when
 * the available note and file metadata still leave different originals indistinguishable. */
export function sourceLabels(t: T, sources: IntakeSource[], documents?: ReadonlyMap<string, CaseDocument>, requireReviewed = true): string[] {
  const names = sources.map((source) => labelFor(t, source));
  const duplicates = (values: string[], i: number) => sources.some((other, j) =>
    values[i] === values[j] && other.documentId && other.documentId !== sources[i].documentId);
  const labels = sources.map((source, i) => {
    const doc = source.documentId && documents?.get(source.documentId);
    if (!doc || !duplicates(names, i)) return names[i];
    // Labels accompany originals outside the review screen, where a draft could be read as fact.
    const reviewed = doc.noteReview
      ? ["ACCEPTED", "EDITED", "MANUAL"].some(status => status === doc.noteReview?.status)
      : doc.noteBy === "CLIENT";
    const note = (!requireReviewed || reviewed) && doc.note?.trim();
    if (note) return t("{source} · {note}", { source: names[i], note });
    const uploaded = t("Uploaded {date}", { date: formatDateTime(doc.uploadedAt) });
    return [names[i], uploaded, doc.size != null ? formatBytes(doc.size) : null].filter(Boolean).join(" · ");
  });
  return labels.map((label, i) => {
    const id = sources[i].documentId;
    if (!id || !duplicates(labels, i)) return label;
    const collisions = sources.filter((s, j) => labels[j] === label && s.documentId !== id);
    let length = 6;
    while (length < id.length && collisions.some((s) => s.documentId?.startsWith(id.slice(0, length)))) length++;
    return t("{source} · ID {id}", { source: label, id: id.slice(0, length) });
  });
}
