import { apiFetch } from "@/lib/api/fetch";
import type { GmailCaseImport } from "@/lib/gmail/api";
import { contentTypeOf, putDocumentBytes } from "./api";

export interface EvidenceDraft {
  id: string;
  name: string;
  source: "FILE" | "GMAIL";
  suggestionId: string | null;
}
const path = (caseId: string) => `/api/client/cases/${encodeURIComponent(caseId)}/evidence/drafts`;
const post = <T>(url: string, body?: unknown) => apiFetch<T>(url, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
export const listDrafts = (caseId: string) => apiFetch<EvidenceDraft[]>(path(caseId));
export const removeDraft = (caseId: string, id: string) => apiFetch<void>(`${path(caseId)}/${id}`, { method: "DELETE" });
export const confirmDraft = (caseId: string, id: string) => post<{ id: string }>(`${path(caseId)}/${id}/confirm`);
export const stageEmail = (caseId: string, input: GmailCaseImport) => post<{ count: number }>(`${path(caseId)}/gmail`, input);

export async function stageFile(caseId: string, file: File, suggestionId?: string) {
  const contentType = contentTypeOf(file);
  const grant = await post<{ id: string; uploadUrl: string }>(path(caseId), { filename: file.name, fileSize: file.size, contentType, suggestionId });
  try {
    await putDocumentBytes(grant.uploadUrl, file, contentType);
    return await post<EvidenceDraft>(`${path(caseId)}/${grant.id}/uploaded`);
  } catch (err) {
    await removeDraft(caseId, grant.id).catch(() => undefined);
    throw err;
  }
}
