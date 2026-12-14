import { apiFetch, apiFetchBlob } from "@/lib/api/fetch";
import type { ClientBudget } from "@/lib/cases/budget";
import type { CancelMessageResponse, Case, CaseDocument, CaseIntake, ChatMessage, OtherParty, UkJurisdiction } from "@/lib/types";

// The client app's own routes (/api/client, ilovelawyer-api's client.route.ts). They only answer
// a client account, and always work in that client's personal workspace, so no organization
// header is needed.

/** A new case is free: it starts with the chat credits GET /api/client/pricing names. */
export interface NewCase {
  title: string;
  /** Case area codes, one or more. */
  areas: string[];
  /** null: outside the UK, or not known yet (see outsideUk). */
  ukJurisdiction: UkJurisdiction | null;
  /** With ukJurisdiction null: true is outside the UK, false not known yet. Always send it with a
   * null ukJurisdiction: left out, the API reads null as outside the UK, for older apps. */
  outsideUk?: boolean;
  where: string;
  side: "CLAIMANT" | "RESPONDENT" | null;
  others: Omit<OtherParty, "id">[];
  /** What happened and what the client wants. Optional. */
  notes?: string;
  /** What they can spend on a lawyer; null: "Not sure" (or, on an edit, clears it). */
  budget?: ClientBudget | null;
}

/** Any of the case's details; what's left out stays as it is (PATCH /api/client/cases/:id). */
export type CaseChanges = Partial<NewCase>;

export interface CaseMessages {
  /** The AI is still answering the last message. */
  replying: boolean;
  messages: ChatMessage[];
}

function post<T>(path: string, body: unknown): Promise<T> {
  return apiFetch<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export function listCases(archived = false) {
  return apiFetch<Case[]>(`/api/client/cases${archived ? "?archived=true" : ""}`);
}

export function getCase(id: string) {
  return apiFetch<Case>(`/api/client/cases/${id}`);
}

export function createCase(input: NewCase) {
  return post<Case>("/api/client/cases", input);
}

export function updateCase(id: string, changes: CaseChanges) {
  return apiFetch<Case>(`/api/client/cases/${id}`, { method: "PATCH", body: JSON.stringify(changes) });
}

export function archiveCase(id: string) {
  return apiFetch<void>(`/api/client/cases/${id}/archive`, { method: "POST" });
}

export function unarchiveCase(id: string) {
  return apiFetch<Case>(`/api/client/cases/${id}/unarchive`, { method: "POST" });
}

/** Also ends any open lawyer request on the case. Refused (409 CASE_HAS_ACTIVE_ENGAGEMENT) while a
 * lawyer is confirmed or engaged. */
export function deleteCase(id: string) {
  return apiFetch<void>(`/api/client/cases/${id}`, { method: "DELETE" });
}

export function deleteCaseNow(id: string) {
  return apiFetch<void>(`/api/client/cases/${id}?now=true`, { method: "DELETE", body: JSON.stringify({ confirm: true }) });
}

export function pendingCases() {
  return apiFetch<{ id: string; caseName: string; clientPurgeAt: string; clientPurgeStarted: boolean }[]>("/api/client/cases/pending-deletion");
}

export function restorePendingCase(id: string) {
  return apiFetch<void>(`/api/client/cases/${id}/restore-deletion`, { method: "POST" });
}

export function listMessages(caseId: string) {
  return apiFetch<CaseMessages>(`/api/client/cases/${caseId}/messages`);
}

/** The Overview tab's content and status — a plain read, no AI call. */
export function getIntake(caseId: string) {
  return apiFetch<CaseIntake>(`/api/client/cases/${caseId}/intake`);
}

/** What POST /cases/story answers: the new case, the story's message, and the intake, RUNNING while
 * the AI reads the story (poll getIntake until it isn't). */
export interface StoryStarted {
  case: Case;
  messageId: string;
  intake: CaseIntake;
}

/** The story-first way in: makes a case from what the client told us and starts reading it. No
 * chat credit is spent. Needs the sensitive-information consent (403 CONSENT_REQUIRED). */
export function startStory(text: string) {
  return post<StoryStarted>("/api/client/cases/story", { text });
}

/** One fact picked out of the story ("Date" "Mar 3, 2026"), shown as a chip while it's read. */
export interface StoryFact {
  label: string;
  value: string;
}

/** The story's key facts, for the screen while the full reading runs: one small AI call, nothing
 * stored. An empty list when the AI couldn't pick any out. */
export function getStoryFacts(caseId: string) {
  return post<{ facts: StoryFact[] }>(`/api/client/cases/${caseId}/story/facts`, {});
}

/** "Something's not right": the client's fix, read together with the story. 409 INTAKE_RUNNING while
 * the story is still being read. */
export function correctStory(caseId: string, text: string) {
  return post<{ messageId: string; intake: CaseIntake }>(`/api/client/cases/${caseId}/story`, { text });
}

/** Update the intake by hand. Two quick requests start one job: the response is always the
 * current state, running or not. The intake also refreshes on its own — after a chat reply,
 * a document finishing, or an edit to the case details — so this is only for "I just told it
 * something and want the overview caught up right now". */
export function refreshIntake(caseId: string) {
  return post<CaseIntake>(`/api/client/cases/${caseId}/intake/refresh`, {});
}

/** The case summary PDF, or (format: "zip") that same PDF plus every file the client uploaded to the
 * case ("Download case files"): built by the API from the stored intake — never an AI refresh, never
 * a credit. The response is the file itself (nothing is stored), its labels in `lang`; the filename
 * comes from Content-Disposition. An empty intake is 409 INTAKE_EMPTY, one still being prepared 409
 * INTAKE_RUNNING. */
export function exportCaseSummary(caseId: string, lang: "en" | "ko" | "tl" | "story", format: "pdf" | "zip" = "pdf") {
  return apiFetchBlob(`/api/client/cases/${caseId}/export?format=${format}&lang=${lang}`);
}

/** The answer is written in the background; listMessages shows it when it's done. `documentIds`
 * are the case's documents to send with it (up to 5), each READY: one still being read gets 409
 * DOCUMENTS_NOT_READY, with a message naming it. */
export function sendMessage(caseId: string, text: string, documentIds?: string[]) {
  return post<{ messageId: string }>(`/api/client/cases/${caseId}/messages`, { text, documentIds });
}

/** The Stop button. `messageId` is the client's own message whose answer is being written. Keeps
 * what was written so far and gives the credit back, once. An answer that already ended comes back
 * with its current replyStatus and nothing changes. */
export function cancelMessage(caseId: string, messageId: string) {
  return post<CancelMessageResponse>(`/api/client/cases/${caseId}/messages/${messageId}/cancel`, {});
}

/** Deletes a message (a question takes its answer with it). 409 TURN_IN_PROGRESS while its answer
 * is being written. No credit back. */
export function deleteMessage(caseId: string, messageId: string) {
  return apiFetch<void>(`/api/client/cases/${caseId}/messages/${messageId}`, { method: "DELETE" });
}

/** Removes the document from the case for good. If it was READY, the overview turns STALE. */
export function deleteDocument(caseId: string, documentId: string) {
  return apiFetch<void>(`/api/client/cases/${caseId}/documents/${documentId}`, { method: "DELETE" });
}

export function listDocumentFolders(caseId: string) {
  return apiFetch<{ folders: string[] }>(`/api/client/cases/${caseId}/documents/folders`);
}

export function createDocumentFolder(caseId: string, name: string) {
  return post<{ name: string }>(`/api/client/cases/${caseId}/documents/folders`, { name });
}

export function moveDocuments(caseId: string, documentIds: string[], category: string | null) {
  return apiFetch<{ category: string | null; count: number }>(`/api/client/cases/${caseId}/documents/category`, {
    method: "PATCH", body: JSON.stringify({ documentIds, category }),
  });
}

/** A same-origin /files/<token> link that opens the document, good for a few minutes. Ask for a
 * new one each time it's opened. */
export function getDocumentUrl(caseId: string, documentId: string) {
  return apiFetch<{ url: string; expiresAt: string }>(`/api/client/cases/${caseId}/documents/${documentId}/url`);
}

/** Reads a document that couldn't be read (FAILED) again. Anything else gets 409 NOT_FAILED. */
export function retryDocument(caseId: string, documentId: string) {
  return post<CaseDocument>(`/api/client/cases/${caseId}/documents/${documentId}/retry`, {});
}

/** Browsers often give no type for .docx and friends; S3 still needs one to sign. */
export function contentTypeOf(file: File) {
  return file.type || "application/octet-stream";
}

/** Uploads one file to the case: the API signs an S3 URL, the browser PUTs the file straight to
 * S3, then the API records it on the case and starts reading it. */
/** `missingEvidenceId` set only when this upload is the client's direct answer to a suggested
 * evidence gap (#159's "fill this gap" action) — an explicit link, never an AI guess. */
export async function uploadDocument(caseId: string, file: File, missingEvidenceId?: string, category?: string): Promise<CaseDocument> {
  const contentType = contentTypeOf(file);
  const { uploadUrl, key } = await post<{ uploadUrl: string; key: string }>(`/api/client/cases/${caseId}/documents/presign`, {
    filename: file.name,
    contentType,
    fileSize: file.size,
  });
  await putDocumentBytes(uploadUrl, file, contentType);
  return post<CaseDocument>(`/api/client/cases/${caseId}/documents`, { key, name: file.name, contentType, fileSize: file.size, missingEvidenceId, category });
}

export async function putDocumentBytes(uploadUrl: string, file: File, contentType: string) {
  const put = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": contentType } }).catch((err: unknown) => {
    // A blocked CORS preflight (the bucket not allowing this app's origin) lands here, not as a status.
    console.error(`Upload of ${file.name} to S3 failed`, err);
    return null;
  });
  if (put && !put.ok) console.error(`Upload of ${file.name} to S3 failed with ${put.status}`);
  if (!put?.ok) throw new Error(`Couldn't upload ${file.name}. Try again.`);
}
