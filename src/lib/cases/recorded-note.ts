import type { ChatMessage } from "@/lib/types";

/** The AI message the API sends when no reply could be written to the client's message: only a short
 * note that their message (and its files) was recorded, in the conversation's language (ilovelawyer-api
 * #926). It's never an answer: the chat shows it as a muted line under their message, and it doesn't
 * count as the latest answer. */
export function isRecordedNote(m: Pick<ChatMessage, "role" | "replyUnavailable">): boolean {
  return m.role === "ai" && m.replyUnavailable === true;
}
