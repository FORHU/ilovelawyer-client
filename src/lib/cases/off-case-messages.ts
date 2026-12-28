import type { AccountMessage, ChatMessage } from "@/lib/types";

/** The chat with what the API kept off the case put back where it was said (ilovelawyer-api #908): a
 * general, private or undecided message and its reply, or just the reply to a message only part of
 * which was added. Why is said once, on the client's own message (#927). */
export function withOffCase(messages: ChatMessage[], accountMessages: AccountMessage[] | undefined): ChatMessage[] {
  if (!accountMessages?.length) return messages;
  const offCase = new Set(accountMessages.map((m) => m.id));
  // An older API gives the reply no reason, but only its message being partly added leaves it alone here.
  const partly = new Map(
    accountMessages.filter((m) => m.role === "assistant" && (m.offCaseReason === "partial" || m.offCaseReason === undefined)).map((m) => [m.replyToId, m.leftOut]),
  );
  return [
    // Still listed as waiting when it was filed between the API's two reads: the filed one is newer.
    ...messages.filter((m) => !offCase.has(m.id)).map((m) => (partly.has(m.id) ? { ...m, offCaseReason: "partial" as const, leftOut: partly.get(m.id) } : m)),
    ...accountMessages.map((m): ChatMessage => ({
      id: m.id,
      role: m.role === "user" ? "user" : "ai",
      text: m.text,
      replyStatus: m.role === "user" ? "DONE" : null,
      documentIds: m.documentIds ?? [],
      audioUrl: m.audioUrl ?? null,
      suggestions: m.suggestions ?? [],
      createdAt: m.createdAt,
      offCase: true,
      ...(m.role === "user" && m.offCaseReason && { offCaseReason: m.offCaseReason }),
      ...(m.replyUnavailable && { replyUnavailable: true }),
    })),
  ].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}
