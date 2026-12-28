"use client";

import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import {
  useAddMessageMutation,
  useCancelMessageMutation,
  useDeleteMessageMutation,
  useIntakeQuery,
  useMessagesQuery,
  useSendMessageMutation,
  useUploadDocumentsMutation,
} from "@/lib/cases/queries";
import { canDeleteMessage, pendingTurnId, stopNotice } from "@/lib/cases/chat-actions";
import { withOffCase } from "@/lib/cases/off-case-messages";
import { isRecordedNote } from "@/lib/cases/recorded-note";
import { useSentMessages, useSentOnCase, withSentText } from "@/lib/cases/sent-messages";
import { askAbout as askAboutItem, documentsToSend, unreadTarget, type AskTarget } from "@/lib/cases/chat-items";
import { useRefreshConsents } from "@/lib/consent/consents";
import { isSensitiveInfoConsentError, useSensitiveInfoGate } from "@/lib/consent/sensitive-info";
import { checkFiles, useLimitsQuery } from "@/lib/cases/limits";
import { tr } from "@/lib/i18n/translate";
import { ApiError } from "@/lib/api/fetch";
import { useDictation } from "@/lib/voice/use-dictation";
import { useOpenLawyerRequestQuery } from "@/lib/lawyer-requests/api";
import { useSocketConnected } from "@/lib/socket";
import { useQuestionsUnderway } from "@/lib/cases/questions";
import { msg } from "@/lib/i18n/msg";
import { useSite } from "@/components/site/site-provider";
import type { Case, ChatMessage, IntakeGap } from "@/lib/types";

export const PROMPTS = [
  msg("Tell you what happened"),
  msg("Add a date or event"),
  msg("Add someone involved"),
  msg("I have a question for a lawyer"),
];

const NOT_AGREED = msg("The AI can’t read your message until you agree to how sensitive information is handled. You can change this in Settings under AI use.");

/** Up to this many of the case's own documents can go with one message (the API's own cap). */
const MAX_ATTACHED_DOCUMENTS = 5;

/** The Graph tab's chat bar sends a question about a map item. */
export interface SendOptions {
  /** The item asked about: a document goes with the message, anything else is named in it. */
  about?: AskTarget | null;
  /** Called when the message did not go, so the bar can put its item back. */
  onFailed?: () => void;
}

/** Everything the Interview chat does, shared by its desktop and mobile views: messages, sending,
 * attachments and voice messages. The views only decide how it is laid out. */
export function useConsultation(c: Case) {
  const { data: openRequest } = useOpenLawyerRequestQuery(c.id);
  const { data, error: loadError } = useMessagesQuery(c.id);
  const { data: intake } = useIntakeQuery(c.id, c.documents.some((d) => d.status === "PENDING"));
  const sendMessage = useSendMessageMutation(c.id);
  const upload = useUploadDocumentsMutation(c.id);
  const limits = useLimitsQuery().data;
  const cancel = useCancelMessageMutation(c.id);
  const add = useAddMessageMutation(c.id);
  const remove = useDeleteMessageMutation(c.id);
  // The reply arrives over the socket, so while it's down the wait is the connection's, not the AI's.
  const connected = useSocketConnected();
  // Sensitive information is agreed to before anything reaches the AI (#173).
  const ensureAgreed = useSensitiveInfoGate();
  const refreshConsents = useRefreshConsents();
  const asking = useRef(false);

  const [input, setInput] = useState("");
  const [notice, setNotice] = useState("");
  const [attachedIds, setAttachedIds] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  // The message asking "delete this?" — one at a time.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const dragCounter = useRef(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // The mic records, transcribes, and sends straight away as a normal text message — no audio
  // message, no editable review step, no AI voice reply (there's no voice turn to reply to).
  const recorder = useDictation({ onText: (text) => send(text) });

  // The API lists the client's message empty until it is answered: their words come from what was sent.
  // What was kept off the case comes back with the rest, where it was said.
  const saved = useMemo(() => data && withOffCase(data.messages, data.accountMessages), [data]);
  const sent = useSentOnCase(c.id);
  const messages = useMemo(() => withSentText(saved ?? [], sent), [saved, sent]);
  useEffect(() => {
    if (saved) useSentMessages.getState().dropSaved(c.id, saved);
  }, [saved, c.id]);
  const documentById = new Map(c.documents.map((d) => [d.id, d]));
  const thinking = sendMessage.isPending || !!data?.replying || sent.some((m) => !m.settled);
  const lastFailed = messages.at(-1)?.replyStatus === "FAILED";
  // The case's own: the lawyer check is asked again after each, and a reply kept off the case tells it nothing.
  // A recorded note isn't an answer (api #926).
  const latestAnswer = messages.findLast((m) => m.role === "ai" && !m.offCase && !isRecordedNote(m));
  // Just after Send, before the API's message is in the list, there's nothing to stop yet. One press
  // per answer: after it succeeds the button stays off until the refetch drops `thinking` (send()
  // resets it for the next answer).
  const pendingId = pendingTurnId(saved ?? []);
  const canStop = thinking && !!pendingId && !cancel.isPending && !cancel.isSuccess;
  // #157: the Overview's open gaps, in full (not just the count) — kept here as the list rather
  // than re-deriving it in each view, and alongside `missing` for the places that only need the
  // number (the banner text is unchanged).
  const missingGaps: IntakeGap[] = intake?.missing ?? [];
  // While the questions are under way, their count is the one shown (questions banner): the AI's
  // own list of gaps would be a second, different number.
  const questionsUnderway = useQuestionsUnderway(c.id, useSite().storyIntake === "open");
  const missing = questionsUnderway ? 0 : missingGaps.length;
  // #158: the current question's suggested replies, if CW sent any — only meaningful on the
  // latest AI turn while waiting for an answer, never while a reply is in flight.
  const lastMessage = messages.at(-1);
  const suggestions = !thinking && lastMessage?.role === "ai" ? lastMessage.suggestions ?? [] : [];
  // A just-dropped/pasted file is attached right away but may still be reading; sending before
  // that finishes would just bounce off the API's READY check.
  const attachmentPending = attachedIds.some((id) => documentById.get(id)?.status === "PENDING");
  // A document whose extraction ends FAILED can never become READY — excluded from what's
  // actually sent (rather than blocking Send and "Uploading…" forever), but still shown as its
  // own removable chip so it isn't just silently dropped with no explanation. Derived at render
  // time, not synced into state via an effect, so a chip disappears the moment its status changes
  // instead of waiting a tick.
  const failedAttachedIds = attachedIds.filter((id) => documentById.get(id)?.status === "FAILED");
  const sendableAttachedIds = attachedIds.filter((id) => !failedAttachedIds.includes(id));

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, thinking]);

  // Grows with what's typed, up to a cap (then scrolls inside itself) — so a long message stays
  // readable instead of scrolling sideways in a single line.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [input]);

  const removeAttached = (id: string) => setAttachedIds((prev) => prev.filter((x) => x !== id));

  // #157: puts a missing-gap's question in the composer to answer it, rather than sending it
  // straight away — it's a prompt for what to say, not an answer on the client's behalf.
  const askAbout = (gap: IntakeGap) => {
    setInput(gap.question);
    textareaRef.current?.focus();
  };

  /** What to say when a message did not go. */
  const sendFailure = (err: unknown): string => {
    if (isSensitiveInfoConsentError(err)) {
      // The API says it hasn't been agreed to: read the answer again, so the next send asks.
      void refreshConsents();
      return tr("The AI can’t read your message until you agree to how sensitive information is handled. Try sending again.");
    }
    // The chat is free, so the API bounds it by a rate limit instead (#291).
    if (err instanceof ApiError && err.code === "CHAT_RATE_LIMITED") {
      return tr("You've sent a lot of messages just now. Wait a few minutes and try again.");
    }
    return err instanceof Error ? err.message : tr("Couldn't send that. Try again.");
  };

  /** Sends what was typed; true once it is on its way (it can still fail, see `onFailed`). */
  const send = async (raw: string, { about = null, onFailed }: SendOptions = {}): Promise<boolean> => {
    const text = raw.trim();
    const asked = askAboutItem(about, raw);
    if (thinking || attachmentPending || asking.current) return false;
    // The API only takes documents that have been read, so a question about one that isn't waits.
    const unread = unreadTarget(about, new Map(c.documents.map((d) => [d.id, d.status])));
    if (unread) {
      setNotice(
        unread === "PENDING"
          ? tr("{name} is still being read. You can ask about it once it's ready.", { name: about?.title ?? "" })
          : tr("We couldn't read {name}, so the AI can't use it. Try uploading it again.", { name: about?.title ?? "" }),
      );
      return false;
    }
    // The item asked about goes first; over the cap, nothing is dropped without the client knowing.
    const documentIds = documentsToSend(asked.documentIds, sendableAttachedIds, MAX_ATTACHED_DOCUMENTS);
    if (!documentIds) {
      setNotice(tr("You can send up to {count} documents with one message. Remove one to ask about this.", { count: String(MAX_ATTACHED_DOCUMENTS) }));
      return false;
    }
    if (!asked.text && documentIds.length === 0) return false;
    // The step that asks, if the client hasn't agreed yet. Sending is what the answer is needed for, so
    // it asks again after a decline too; what was typed stays in the box until they have.
    asking.current = true;
    const agreed = await ensureAgreed({ askAgain: true }).finally(() => {
      asking.current = false;
    });
    if (!agreed) {
      setNotice(tr(NOT_AGREED));
      onFailed?.();
      return false;
    }
    // Restored in full on error below, including a failed attachment that was still showing as
    // its own chip — not just what was actually sendable.
    const allAttachedIds = attachedIds;
    // Dropping/pasting a file in with nothing typed still needs something for the API to accept
    // (it requires non-empty text) and for the AI to read. This must not read as something the
    // client said — it ends up verbatim in the transcript, the lawyer brief and the intake
    // extraction as a quote, so it names the actual files rather than putting words in anyone's
    // mouth ("Here's a document." reads exactly like the client wrote it).
    const body =
      asked.text ||
      `[Attached: ${documentIds
        .map((id) => documentById.get(id)?.name ?? "a document")
        .join(", ")}]`;
    setInput("");
    setNotice("");
    setAttachedIds([]);
    cancel.reset();
    sendMessage.mutate(
      { text: body, documentIds: documentIds.length ? documentIds : undefined },
      {
        onError: (err) => {
          setInput(text);
          setAttachedIds(allAttachedIds);
          onFailed?.();
          setNotice(sendFailure(err));
        },
      },
    );
    return true;
  };

  // The last message failed and its words are still here to send again.
  const failed = lastFailed && lastMessage?.text.trim() ? lastMessage : null;
  /** Sends it again as it was: what is being typed now stays in the box. */
  const resend = async ({ id: messageId, text, documentIds }: ChatMessage) => {
    if (thinking || asking.current) return;
    asking.current = true;
    const agreed = await ensureAgreed({ askAgain: true }).finally(() => {
      asking.current = false;
    });
    if (!agreed) {
      setNotice(tr(NOT_AGREED));
      return;
    }
    setNotice("");
    cancel.reset();
    // Only documents still on the case and read: the API refuses the message over any other.
    const ready = documentIds.filter((id) => documentById.get(id)?.status === "READY");
    // The new one takes the failed one's place in the chat.
    const store = useSentMessages.getState();
    const old = sent.find((m) => m.messageId === messageId);
    if (old) store.remove(c.id, old.key);
    sendMessage.mutate(
      { text, documentIds: ready.length ? ready : undefined },
      {
        onError: (err) => {
          store.restore(c.id, { messageId, text, documentIds });
          setNotice(sendFailure(err));
        },
      },
    );
  };

  /** The Stop button: the API keeps what was written so far. */
  const stop = () => {
    if (!pendingId || cancel.isPending) return;
    setNotice("");
    cancel.mutate(pendingId, {
      onSuccess: (res) => setNotice(stopNotice(res)),
      onError: (err) => setNotice(err instanceof Error ? err.message : tr("Couldn't stop it. Try again.")),
    });
  };

  /** "Add to my case" under a message kept off it. The AI reads it into the Overview, so it asks as Send does. */
  const addToCase = async (id: string) => {
    if (thinking || add.isPending || asking.current) return;
    asking.current = true;
    const agreed = await ensureAgreed({ askAgain: true }).finally(() => {
      asking.current = false;
    });
    if (!agreed) {
      setNotice(tr(NOT_AGREED));
      return;
    }
    setNotice("");
    add.mutate(id, {
      onError: (err) => {
        if (isSensitiveInfoConsentError(err)) {
          void refreshConsents();
          setNotice(tr(NOT_AGREED));
        } else {
          // Refused: the API says why, and trying again may not help.
          const refused = err instanceof ApiError && err.status >= 400 && err.status < 500;
          setNotice(refused ? sendFailure(err) : tr("Couldn't add that to your case. Try again."));
        }
      },
    });
  };

  const removeMessage = (id: string) => {
    setNotice("");
    remove.mutate(id, {
      onSuccess: () => setConfirmingId(null),
      onError: (err) => {
        setConfirmingId(null);
        setNotice(err instanceof Error ? err.message : tr("Couldn't delete that. Try again."));
      },
    });
  };

  const canDelete = (m: ChatMessage) => canDeleteMessage(m, thinking);

  const attach = async (files: File[]) => {
    if (!files.length) return;
    setNotice("");
    // The same file types as the intake form and the Documents tab: anything else is turned away
    // here, before it uploads, whether it came from the paperclip, a drop or a paste.
    const { accepted, rejected } = checkFiles(files, limits);
    if (!accepted.length) {
      setNotice(rejected.join(" "));
      return;
    }
    // Asked once, before the first file would reach the AI. Without agreeing the file is still added;
    // it waits, unread, until they do.
    await ensureAgreed();
    upload.mutate(accepted, {
      onSuccess: ({ added, failed, awaitingConfirmation }) => {
        const parts: string[] = [];
        if (added.length) {
          const names = added.map((d) => d.name).join(", ");
          parts.push(
            added.length === 1
              ? tr("Added {names}. The AI will use it once it's read.", { names })
              : tr("Added {names}. The AI will use them once they're read.", { names }),
          );
          // Attached and ready to send without an extra click — up to the existing cap.
          setAttachedIds((prev) => [...new Set([...prev, ...added.map((d) => d.id)])].slice(0, MAX_ATTACHED_DOCUMENTS));
        }
        if (rejected.length) parts.push(rejected.join(" "));
        if (failed.length) parts.push(failed.map((f) => f.reason).join(" "));
        if (awaitingConfirmation?.length) parts.push(tr("Upload confirmation pending"));
        setNotice(parts.join(" "));
      },
    });
  };

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    dragCounter.current = 0;
    setDragging(false);
    attach(Array.from(e.dataTransfer.files ?? []));
  };

  const onDragEnter = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (!e.dataTransfer.types.includes("Files")) return;
    dragCounter.current += 1;
    setDragging(true);
  };

  const onDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) setDragging(false);
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.items ?? [])
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);
    if (!files.length) return;
    e.preventDefault();
    attach(files);
  };

  return {
    openRequest, loadError, sendMessage, upload, connected,
    input, setInput, notice, attachedIds, dragging, scroller, textareaRef, recorder,
    messages, documentById, thinking, lastFailed, latestAnswer, missing, missingGaps, suggestions,
    attachmentPending, failedAttachedIds, sendableAttachedIds,
    removeAttached, send, attach, onDrop, onDragEnter, onDragLeave, onPaste, askAbout,
    stop, canStop, retry: failed ? () => void resend(failed) : null,
    confirmingId, setConfirmingId, addToCase,
    adding: add.isPending ? add.variables : null,
    removeMessage, deleting: remove.isPending, canDelete,
  };
}

/** The Interview chat, held above the per-device views so a device flip (a phone turned sideways)
 * keeps what was typed. Each view gets it as `consultation`. */
export type Consultation = ReturnType<typeof useConsultation>;
