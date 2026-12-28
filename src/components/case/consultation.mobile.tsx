"use client";

import { useState } from "react";
import { ArrowUp, FileText, Mic, Paperclip, Square, X } from "lucide-react";
import { SensitiveInfoNotice } from "@/components/consent/sensitive-info-notice";
import { ErrorBox } from "@/components/ui/banner";
import { FilePicker } from "@/components/ui/file-picker";
import { ResidentNumberWarning } from "@/components/ui/resident-number-warning";
import { AiMark } from "@/components/ui/misc";
import { PromptChip } from "@/components/ui/chip";
import { TypingDots } from "@/components/ui/typing-dots";
import { ChatBar, ChatScreen, ComposerButton, ComposerPill } from "@/components/mobile/chat";
import { AfterAnswer, isJurisdictionQuestion } from "@/components/case/after-answer";
import { CitationText } from "@/components/case/citation-text";
import { DeleteConfirm, MessageMenu, useMessageLongPress } from "@/components/case/message-actions";
import { FailedAnswer, OffCaseNote, RecordedNote } from "@/components/case/message-notes";
import { useSite } from "@/components/site/site-provider";
import { useT } from "@/components/site/language-provider";
import { hasNothingToShow } from "@/lib/cases/sent-messages";
import { isRecordedNote } from "@/lib/cases/recorded-note";
import { cn } from "@/lib/cn";
import { caseRegion, type Case, type ChatMessage } from "@/lib/types";
import { PROMPTS, type Consultation } from "./use-consultation";

export function ConsultationMobile({ c, consultation }: { c: Case; consultation: Consultation }) {
  const t = useT();
  const {
    recorder, thinking, messages, documentById, scroller, missing, missingGaps, suggestions, openRequest, latestAnswer, connected, loadError, notice, attachedIds, failedAttachedIds, removeAttached, input, setInput, onPaste, textareaRef, attach, upload, attachmentPending, sendableAttachedIds, send, stop, canStop, askAbout,
  } = consultation;
  const [showMissing, setShowMissing] = useState(false);
  // See consultation.desktop.tsx's identical note: RegionPrompt only shows while the case has no
  // region AND the AI's latest message is actually the jurisdiction question; #158's chips are
  // suppressed only for that exact collision, not whenever the region happens to be unset.
  const { regionQuestion } = useSite();
  const regionPromptShowing = regionQuestion && caseRegion(c) === "" && isJurisdictionQuestion(suggestions);

  return (
    <ChatScreen>
      {messages.length === 0 && !thinking ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-6 text-center">
          <h2 className="text-balance font-display text-[26px] font-normal leading-[1.15] tracking-[-0.02em]">{t("Tell me about your situation")}</h2>
          <p className="mt-2.5 max-w-[320px] text-[15px] leading-[1.5] text-ink-2">
            {t("I’ll ask a few questions, put what you tell me in order, and help you get it in front of a lawyer.")}
          </p>
        </div>
      ) : (
        <div ref={scroller} role="log" aria-label={t("Interview")} aria-live="polite" className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex flex-col gap-4 px-4 py-4">
            {missing > 0 && !thinking && (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMissing((v) => !v)}
                  aria-expanded={showMissing}
                  data-no-tap
                  className="self-center rounded-full bg-chip px-3 py-1.5 text-center text-[12.5px] leading-[1.35] text-ink-2"
                >
                  {missing === 1 ? t("1 thing still to cover. See the Overview tab, or tap to ask here") : t("{n} things still to cover. See the Overview tab, or tap to ask here", { n: missing })}
                </button>
                {showMissing && (
                  <div role="group" aria-label={t("Still to cover")} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
                    {missingGaps.map((gap) => (
                      <button
                        key={gap.id}
                        type="button"
                        onClick={() => askAbout(gap)}
                        data-no-tap
                        className="shrink-0 whitespace-nowrap rounded-full border border-dashed border-line-input bg-white px-3.5 py-1.5 text-[12.5px] text-ink active:bg-chip"
                      >
                        {gap.question}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {messages.map((m) =>
              hasNothingToShow(m) ? null : isRecordedNote(m) ? (
                <RecordedNote key={m.id} m={m} className="-mt-2 max-w-[92%] text-[13px]" />
              ) : m.role === "user" ? (
                <UserMessage key={m.id} m={m} consultation={consultation} />
              ) : (
                <AnswerMessage key={m.id} m={m} consultation={consultation} />
              ),
            )}
            <FailedAnswer consultation={consultation} className="ml-[38px] text-[14px]" />
            {latestAnswer && !thinking && !openRequest && (
              <AfterAnswer c={c} latestAnswerId={latestAnswer.id} suggestions={suggestions} onAnswered={send} />
            )}
            {/* #158: CW's suggested replies for the question just asked, in the thread itself
               rather than pinned to the composer — tap to send as-is, or type/speak a different
               answer instead. Suppressed while RegionPrompt is showing: that card already covers
               this exact question. */}
            {suggestions.length > 0 && !thinking && !regionPromptShowing && (
              <div role="group" aria-label={t("Suggested replies")} className="ml-[38px] flex flex-wrap gap-1.5">
                {suggestions.map((s, i) => (
                  <PromptChip key={`${s}-${i}`} onClick={() => send(s)} data-no-tap className="shrink-0 whitespace-nowrap">
                    {s}
                  </PromptChip>
                ))}
              </div>
            )}
            {thinking && (
              <div className="flex gap-2.5" role="status" aria-label={t("The assistant is typing")}>
                <AiMark size={28} />
                <div className="flex items-center gap-1 py-2.5">
                  <TypingDots />
                  {!connected && <span className="ml-2 text-[13px] text-muted">{t("Reconnecting…")}</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ChatBar>
        <ResidentNumberWarning />
        {/* Starters sit right above the composer, small, in a row that scrolls sideways. */}
        {messages.length === 0 && !thinking && (
          <div role="group" aria-label={t("Ways to start")} className="no-scrollbar -mx-3 mb-2 flex gap-1.5 overflow-x-auto px-3">
            {PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => send(t(p))}
                data-no-tap
                className="min-h-9 shrink-0 whitespace-nowrap rounded-full border border-line-chip bg-subtle px-3.5 text-[13px] font-medium text-ink active:bg-chip disabled:opacity-40"
              >
                {t(p)}
              </button>
            ))}
          </div>
        )}
        {loadError && <ErrorBox message={loadError.message} />}
        <div className="mb-2 empty:hidden">
          <SensitiveInfoNotice />
        </div>
        {notice && <div className="mb-2 px-1 text-[13px] leading-[1.4] text-ink-2">{notice}</div>}
        {attachedIds.length > 0 && (
          <div className="no-scrollbar -mx-3 mb-2 flex gap-1.5 overflow-x-auto px-3">
            {attachedIds.map((id) => {
              const d = documentById.get(id);
              const failed = failedAttachedIds.includes(id);
              return (
                <span
                  key={id}
                  className={cn(
                    "inline-flex min-h-9 max-w-[75%] shrink-0 items-center gap-1.5 rounded-full border pl-3 pr-1 text-[13px] font-medium",
                    failed ? "border-error/40 bg-error/10 text-error" : "border-ink bg-ink text-white",
                  )}
                >
                  <FileText size={13} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{failed ? t("Couldn't read {name}", { name: d?.name ?? t("document") }) : (d?.name ?? t("Document"))}</span>
                  <button
                    type="button"
                    aria-label={t("Remove {name}", { name: d?.name ?? t("document") })}
                    onClick={() => removeAttached(id)}
                    data-no-tap
                    className="flex size-9 shrink-0 items-center justify-center rounded-full opacity-80 active:opacity-100"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </span>
              );
            })}
          </div>
        )}
        {recorder.error && (
          <div role="alert" className="mb-2 px-1 text-[13px] text-error">
            {t(recorder.error)}
          </div>
        )}
        <form
          data-tour="composer"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <ComposerPill>
            {recorder.phase === "recording" ? (
              <>
                <ComposerButton onClick={recorder.cancel} aria-label={t("Cancel recording")}>
                  <X size={20} aria-hidden="true" />
                </ComposerButton>
                <div role="status" aria-label={t("Recording")} className="flex min-h-11 flex-1 items-center justify-center gap-2.5 text-[14px]">
                  <span aria-hidden className="size-2.5 rounded-full bg-error motion-safe:animate-pulse" />
                  <span className="text-ink-2">{t("Recording")}</span>
                </div>
                <ComposerButton tone="send" onClick={recorder.stop} aria-label={t("Stop and send recording")}>
                  <Square size={16} className="fill-current" aria-hidden="true" />
                </ComposerButton>
              </>
            ) : (
              <>
                <FilePicker onPick={attach}>
                  {(open) => (
                    <ComposerButton onClick={open} disabled={upload.isPending} aria-label={t("Attach a document")}>
                      <Paperclip size={20} aria-hidden="true" />
                    </ComposerButton>
                  )}
                </FilePicker>
                <textarea
                  ref={textareaRef}
                  value={input}
                  rows={1}
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={onPaste}
                  placeholder={t("Tell me what's going on…")}
                  aria-label={t("Tell me what's going on")}
                  enterKeyHint="enter"
                  // 24px of text + 10px above and below = 44px, the height of the round buttons beside it.
                  className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-1 py-2.5 text-base leading-6 text-ink outline-none placeholder:text-muted"
                />
                <ComposerButton
                  onClick={recorder.start}
                  disabled={thinking || upload.isPending || recorder.phase === "transcribing"}
                  aria-label={t("Record a voice message")}
                >
                  <Mic size={20} aria-hidden="true" />
                </ComposerButton>
                {thinking ? (
                  <ComposerButton key="stop" tone="send" onClick={stop} disabled={!canStop} aria-label={t("Stop the answer")}>
                    <Square size={16} className="fill-current" aria-hidden="true" />
                  </ComposerButton>
                ) : (
                  <ComposerButton
                    key="send"
                    type="submit"
                    tone="send"
                    aria-label={t("Send")}
                    disabled={attachmentPending || (!input.trim() && sendableAttachedIds.length === 0)}
                  >
                    <ArrowUp size={20} aria-hidden="true" />
                  </ComposerButton>
                )}
              </>
            )}
          </ComposerPill>
        </form>
        <p className="mt-2 text-center text-[11.5px] leading-[1.4] text-muted">
          {recorder.phase === "recording"
            ? t("Recording…")
            : recorder.phase === "transcribing"
              ? t("Transcribing…")
              : upload.isPending || attachmentPending
                ? t("Uploading…")
                : null}{" "}
          {t("I’m not a lawyer and can’t give legal advice.")}
        </p>
      </ChatBar>
    </ChatScreen>
  );
}

/** The client's own message. On a phone there's no "…" to tap: a long press on the bubble opens its
 * menu (#425). The "…" stays in the DOM, hidden, for screen readers and keyboards. A message with no
 * text (a voice note or documents only) has no bubble, so the long press is on what it does show. */
function UserMessage({ m, consultation }: { m: ChatMessage; consultation: Consultation }) {
  const t = useT();
  const { documentById } = consultation;
  const { anchor, bind, pressedClass, menu } = useMessageLongPress(!m.offCase);
  const hasText = m.text.trim() !== "";
  return (
    <div className="group flex flex-col gap-2">
      <div
        ref={hasText ? undefined : anchor}
        {...(hasText ? {} : bind)}
        className={cn("flex max-w-[92%] flex-col items-end gap-1.5 self-end", !hasText && pressedClass)}
      >
        <div className="flex items-center">
          <MessageMenu m={m} consultation={consultation} longPress={menu} />
          {hasText && (
            <div
              ref={anchor}
              {...bind}
              className={cn(
                "min-w-0 whitespace-pre-wrap break-words rounded-[18px_18px_4px_18px] border border-line bg-bubble px-3.5 py-2.5 text-[15px] leading-[1.5]",
                pressedClass,
              )}
            >
              <span className="sr-only">{t("You: ")}</span>
              {m.text}
            </div>
          )}
        </div>
        {m.audioUrl && <audio controls src={m.audioUrl} className="h-8 w-56" />}
        {(m.documentIds ?? []).length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5">
            {(m.documentIds ?? []).map((id) => (
              <span key={id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-chip px-2.5 py-1 text-[12px] text-ink-2">
                <FileText size={11} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{documentById.get(id)?.name ?? t("Document")}</span>
              </span>
            ))}
          </div>
        )}
        {m.replyStatus === "CANCELLED" && <div className="text-[13px] text-muted">{t("You stopped this answer.")}</div>}
        <OffCaseNote m={m} />
      </div>
      <DeleteConfirm m={m} consultation={consultation} />
    </div>
  );
}

/** One of the AI's answers: a long press on its text opens the menu, like the client's own messages. */
function AnswerMessage({ m, consultation }: { m: ChatMessage; consultation: Consultation }) {
  const { anchor, bind, pressedClass, menu } = useMessageLongPress(!m.offCase);
  return (
    <div className="group flex flex-col gap-2">
      <div className="flex gap-2.5">
        <AiMark size={28} />
        <div className="flex min-w-0 flex-1 flex-col gap-1 break-words text-[15px] leading-[1.6]">
          <span className="sr-only">ilovelawyer AI: </span>
          <div ref={anchor} {...bind} className={cn("whitespace-pre-line", pressedClass)}>
            <CitationText text={m.text} />
          </div>
          {m.audioUrl && <audio controls src={m.audioUrl} className="h-8 w-56" />}
          <OffCaseNote m={m} />
          <MessageMenu m={m} consultation={consultation} longPress={menu} className="self-end" />
        </div>
      </div>
      <div className="pl-[38px]">
        <DeleteConfirm m={m} consultation={consultation} />
      </div>
    </div>
  );
}
