import { apiFetch } from "@/lib/api/fetch";
import { contentTypeOf, putDocumentBytes } from "./api";

export type ConversationDocument = { id: string; name: string; ragStatus: string; caseId?: string | null };
export type ConversationMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  suggestions: string[];
  documentIds: string[];
  draft?: string | null;
  filingPending?: boolean;
  replyNeedsRetry?: boolean;
  replyToId?: string;
};
export type ConversationSummary = { id: string; caseId: string | null; title: string | null; updatedAt: string };
export type Conversation = ConversationSummary & { messages: ConversationMessage[]; accountMessages?: ConversationMessage[]; documents: ConversationDocument[] };
export type Filing = { turnId: string; destination: "current" | "new" | "unfiled" | "existing"; caseId?: string };
export type IntakeMap = {
  nodes: { id: string; kind: string; label: string }[];
  edges: { from: string; to: string; label: string }[];
  sources: { nodeId: string; messageId?: string; documentId?: string; page?: number; quote?: string }[];
};

const base = "/api/client/conversations";
const path = (id: string) => `${base}/${encodeURIComponent(id)}`;
const scope = (viewCaseId?: string) => viewCaseId ? `?viewCaseId=${encodeURIComponent(viewCaseId)}` : "";
function write<T>(url: string, body: unknown, method = "POST") {
  return apiFetch<T>(url, { method, body: JSON.stringify(body) });
}

export const conversationKeys = {
  list: (userId?: string) => ["conversations", userId, "list"] as const,
  detail: (userId?: string, id?: string) => ["conversations", userId, "detail", id] as const,
  forCase: (userId?: string, caseId?: string) => ["conversations", userId, "case", caseId] as const,
  map: (userId?: string, caseId?: string) => ["intake-map", userId, caseId] as const,
};

export function listConversations() {
  return apiFetch<{ conversations: ConversationSummary[] }>(base);
}

export function openConversation(id: string, caseId?: string) {
  return write<Conversation>(base, { id, caseId });
}

export function getConversation(id: string, viewCaseId?: string) {
  return apiFetch<Conversation>(path(id) + scope(viewCaseId));
}

export type ConversationTurn = { id: string; text?: string; documentIds?: string[]; language?: string };

export function sendTurn(id: string, turn: ConversationTurn, viewCaseId?: string) {
  return write<Conversation>(`${path(id)}/turns${scope(viewCaseId)}`, turn);
}

export function fileTurn(id: string, filing: Filing, viewCaseId?: string) {
  return write<Conversation>(`${path(id)}/filings${scope(viewCaseId)}`, filing);
}

export function saveMessageDraft(id: string, messageId: string, draft: string, viewCaseId?: string) {
  return write<Conversation>(`${path(id)}/messages/${encodeURIComponent(messageId)}/draft${scope(viewCaseId)}`, { draft }, "PATCH");
}

export function getIntakeMap(caseId: string) {
  return apiFetch<IntakeMap>(`/api/client/cases/${encodeURIComponent(caseId)}/intake-map`);
}

export function getIntakeSource(caseId: string, messageId: string) {
  return apiFetch<Pick<ConversationMessage, "id" | "role" | "text" | "documentIds">>(
    `/api/client/cases/${encodeURIComponent(caseId)}/intake-sources/${encodeURIComponent(messageId)}`,
  );
}

// randomUUID is restricted to secure contexts. getRandomValues also works on a phone
// opening the development server over local HTTP.
export function conversationUuid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export type Attachment = { file: File; key?: string; document?: ConversationDocument };

// Retain the key after PUT and the document after confirmation. Retrying a batch
// reuses its uploaded bytes and confirmed documents.
export async function uploadConversationFile(id: string, attachment: Attachment, assertOwner: () => void) {
  if (attachment.document) return attachment.document;
  const { file } = attachment;
  const meta = { contentType: contentTypeOf(file), fileSize: file.size };
  const uploads = `${path(id)}/uploads`;
  if (!attachment.key) {
    assertOwner();
    const { uploadUrl, key } = await write<{ uploadUrl: string; key: string }>(`${uploads}/presign`, { filename: file.name, ...meta });
    assertOwner();
    await putDocumentBytes(uploadUrl, file, meta.contentType);
    attachment.key = key;
  }
  assertOwner();
  attachment.document = await write<ConversationDocument>(`${uploads}/confirm`, { key: attachment.key, name: file.name, ...meta });
  return attachment.document;
}

export function conversationHref(conversation: ConversationSummary) {
  return `/cases/new?conversation=${encodeURIComponent(conversation.id)}`;
}
