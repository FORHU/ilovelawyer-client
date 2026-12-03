import { apiFetch } from "@/lib/api/fetch";
import type { CaseDocument } from "@/lib/types";

export type NoteAction = "ACCEPT" | "EDIT" | "DECLINE" | "MANUAL";
export interface NoteReview {
  status: "NONE" | "SUGGESTED" | "ACCEPTED" | "EDITED" | "DECLINED" | "MANUAL";
  suggestionDecision: "ACCEPTED" | "EDITED" | "DECLINED" | null;
  revision: number;
  suggestion: string | null;
  sourceDocumentId: string;
}
export interface ReviewResult {
  documentId: string;
  note: string | null;
  noteBy: "AI" | "CLIENT" | null;
  noteReview: NoteReview;
}

export function reviewOf(doc: CaseDocument): NoteReview {
  if (doc.noteReview) return doc.noteReview;
  const suggestion = doc.noteBy === "AI" && doc.note ? doc.note : null;
  return { sourceDocumentId: doc.id, status: suggestion ? "SUGGESTED" : doc.noteBy === "CLIENT" ? "MANUAL" : "NONE",
    revision: 0, suggestion, suggestionDecision: null };
}

export function reviewNote(caseId: string, documentId: string, action: NoteAction, revision: number, note?: string) {
  return apiFetch<ReviewResult>(`/api/client/cases/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/note-review`, {
    method: "POST", body: JSON.stringify(action === "EDIT" || action === "MANUAL" ? { action, revision, note } : { action, revision }),
  });
}

export const NOTE_WAIT_MS = 5000;
