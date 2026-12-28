import { apiFetch, ApiError } from "@/lib/api/fetch";
import type { GmailCaseImport } from "@/lib/gmail/api";
import { contentTypeOf, putDocumentBytes } from "./api";

export interface ProofDate {
  date: string;
  purpose: string;
}

export interface EvidenceDraft {
  /** The one date found, from an API that offers no more. */
  dateSuggestion?: ProofDate | null;
  /** Every clear date found in the file, in its order. */
  dateSuggestions?: ProofDate[];
  id: string;
  name: string;
  source: "FILE" | "GMAIL";
  suggestionId: string | null;
  note?: string | null;
}
/** The dates a waiting file offers for the timeline. */
export const datesOf = (draft: EvidenceDraft): ProofDate[] => draft.dateSuggestions ?? (draft.dateSuggestion ? [draft.dateSuggestion] : []);
export const sameDate = (a: ProofDate, b: ProofDate) => a.date === b.date && a.purpose === b.purpose;

const path = (caseId: string) => `/api/client/cases/${encodeURIComponent(caseId)}/evidence/drafts`;
const post = <T>(url: string, body?: unknown) => apiFetch<T>(url, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
export const saveDraftNote = (caseId: string, id: string, note: string) =>
  apiFetch<void>(`${path(caseId)}/${encodeURIComponent(id)}/note`, { method: "PATCH", body: JSON.stringify({ note }) });
export const listDrafts = (caseId: string) => apiFetch<EvidenceDraft[]>(path(caseId));
export const removeDraft = (caseId: string, id: string) => apiFetch<void>(`${path(caseId)}/${id}`, { method: "DELETE" });
export const confirmDraft = (caseId: string, id: string, dates: ProofDate[] = []) =>
  post<{ id: string }>(`${path(caseId)}/${encodeURIComponent(id)}/confirm`,
    // One date goes the older way too, for an API that takes no more.
    dates.length ? { events: dates, ...(dates.length === 1 && { eventDate: dates[0].date, eventPurpose: dates[0].purpose }) } : undefined);
export const stageEmail = (caseId: string, input: GmailCaseImport) => post<{ count: number }>(`${path(caseId)}/gmail`, input);

/** Once the bytes are stored, retries only acknowledge this same draft. A lost HTTP response
 * can mean the server already staged it. Creating another grant could duplicate the original. */
export class DraftAcknowledgementError extends Error {
  constructor(readonly draftId: string, cause: unknown) {
    super(cause instanceof Error ? cause.message : "Upload confirmation interrupted", { cause });
  }
}

export async function acknowledgeDraft(caseId: string, id: string) {
  try {
    return await post<EvidenceDraft>(`${path(caseId)}/${id}/uploaded`);
  } catch (cause) {
    if (cause instanceof ApiError && cause.code === "EVIDENCE_DRAFT_UNAVAILABLE") throw cause;
    throw new DraftAcknowledgementError(id, cause);
  }
}

export async function stageFile(caseId: string, file: File, suggestionId?: string) {
  const contentType = contentTypeOf(file);
  const grant = await post<{ id: string; uploadUrl: string }>(path(caseId), { filename: file.name, fileSize: file.size, contentType, suggestionId });
  try {
    await putDocumentBytes(grant.uploadUrl, file, contentType);
  } catch (err) {
    await removeDraft(caseId, grant.id).catch(() => undefined);
    throw err;
  }
  return acknowledgeDraft(caseId, grant.id);
}
