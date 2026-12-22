import type { CancelMessageResponse, ChatMessage } from "@/lib/types";
import { tr } from "@/lib/i18n/translate";

/** The client's message whose answer is still being written, if any: what Stop stops. */
export function pendingTurnId(messages: ChatMessage[]): string | null {
  return messages.findLast((m) => m.role === "user" && m.replyStatus === "PENDING")?.id ?? null;
}

/** Whether a message can be deleted right now. Nothing can be while the AI is answering, and what
 * isn't on the case can't be deleted from it. */
export function canDeleteMessage(m: ChatMessage, thinking: boolean): boolean {
  return !thinking && !m.offCase && !(m.role === "user" && m.replyStatus === "PENDING");
}

/** What to tell the client after Stop. Empty when it simply worked: the chat shows that itself. */
export function stopNotice(res: CancelMessageResponse): string {
  if (res.replyStatus === "DONE") return tr("That answer had already finished.");
  if (res.replyStatus === "FAILED") return tr("That answer had already failed.");
  return "";
}

/** The confirm question for deleting `m`. */
export function deleteQuestion(m: ChatMessage): string {
  return m.role === "user"
    ? tr("Delete this message and its answer? This can't be undone.")
    : tr("Delete this answer? This can't be undone.");
}
