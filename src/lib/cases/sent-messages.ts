import { create } from "zustand";
import type { ChatMessage } from "@/lib/types";

// The words of the messages sent from this page. The API saves a message empty until its answer has
// been written, and leaves it empty when the answer is stopped or fails, so the chat shows them from
// here meanwhile. In memory only: what a client writes about their case is not kept in the browser.

export interface SentMessage {
  /** Its own id here, until the API gives the message one. */
  key: string;
  text: string;
  documentIds: string[];
  createdAt: string;
  /** The API's id for it, once the API has taken it. */
  messageId: string | null;
  /** The chat has been refetched since, so the API's list decides whether it is in it. */
  settled: boolean;
}

interface SentMessagesState {
  byCase: Record<string, SentMessage[]>;
  /** Keeps a message as it is sent; returns its key. */
  add: (caseId: string, message: { text: string; documentIds?: string[] }) => string;
  update: (caseId: string, key: string, change: Partial<Pick<SentMessage, "messageId" | "settled">>) => void;
  /** Puts back the words of a message the API has the id of but failed to answer, unless they are here. */
  restore: (caseId: string, message: { messageId: string; text: string; documentIds?: string[] }) => void;
  /** It did not go. */
  remove: (caseId: string, key: string) => void;
  /** Drops the copies of messages the API now has the words of. */
  dropSaved: (caseId: string, messages: ChatMessage[]) => void;
  /** Signed out: nothing of this account stays. */
  clear: () => void;
}

const NONE: SentMessage[] = [];

export const useSentMessages = create<SentMessagesState>()((set) => {
  const change = (caseId: string, next: (sent: SentMessage[]) => SentMessage[]) =>
    set((s) => ({ byCase: { ...s.byCase, [caseId]: next(s.byCase[caseId] ?? NONE) } }));
  return {
    byCase: {},
    add: (caseId, { text, documentIds = [] }) => {
      const key = `sent-${crypto.randomUUID()}`;
      change(caseId, (sent) => [...sent, { key, text, documentIds, createdAt: new Date().toISOString(), messageId: null, settled: false }]);
      return key;
    },
    update: (caseId, key, changes) => change(caseId, (sent) => sent.map((m) => (m.key === key ? { ...m, ...changes } : m))),
    restore: (caseId, { messageId, text, documentIds = [] }) =>
      change(caseId, (sent) =>
        // One still without its id is this one: the API can say it failed before its reply to Send arrives.
        sent.some((m) => m.messageId === messageId || (!m.messageId && !m.settled))
          ? sent
          : [...sent, { key: `sent-${messageId}`, text, documentIds, createdAt: new Date().toISOString(), messageId, settled: true }],
      ),
    remove: (caseId, key) => change(caseId, (sent) => sent.filter((m) => m.key !== key)),
    dropSaved: (caseId, messages) =>
      set((s) => {
        const saved = new Set(messages.filter((m) => m.text.trim()).map((m) => m.id));
        const sent = s.byCase[caseId] ?? NONE;
        const kept = sent.filter((m) => !m.messageId || !saved.has(m.messageId));
        return kept.length === sent.length ? s : { byCase: { ...s.byCase, [caseId]: kept } };
      }),
    clear: () => set({ byCase: {} }),
  };
});

/** What was sent from here on this case. */
export const useSentOnCase = (caseId: string) => useSentMessages((s) => s.byCase[caseId] ?? NONE);

/** The chat with the client's words on every message the API lists without them, and what was just
 * sent at the end until the list has it. The API's own words always win. */
export function withSentText(messages: ChatMessage[], sent: SentMessage[]): ChatMessage[] {
  if (!sent.length) return messages;
  const listed = new Set<SentMessage>();
  const shown = messages.map((m) => {
    if (m.role !== "user") return m;
    const copy =
      sent.find((s) => s.messageId === m.id) ??
      // Only one message is ever waiting for its answer, so an empty one that is must be the one
      // being sent, before the API's reply has given its id.
      (m.replyStatus === "PENDING" && !m.text.trim() ? sent.find((s) => !s.messageId) : undefined);
    if (!copy) return m;
    listed.add(copy);
    return m.text.trim() ? m : { ...m, text: copy.text, documentIds: m.documentIds?.length ? m.documentIds : copy.documentIds };
  });
  const onTheWay = sent
    .filter((s) => !s.settled && !listed.has(s))
    .map((s): ChatMessage => ({ id: s.messageId ?? s.key, role: "user", text: s.text, replyStatus: "PENDING", documentIds: s.documentIds, createdAt: s.createdAt }));
  return [...shown, ...onTheWay];
}

/** The client's message with no words, files or recording to show (sent before the page was
 * reloaded, and not answered): no bubble. A stopped one still says that it was. */
export function hasNothingToShow(m: ChatMessage): boolean {
  return m.role === "user" && !m.text.trim() && !m.audioUrl && !m.documentIds?.length && m.replyStatus !== "CANCELLED";
}
