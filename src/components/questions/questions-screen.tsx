"use client";

import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUp, Loader2, Mic, Square, WifiOff, X } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { ChatBar, ChatScreen, ComposerButton, ComposerPill, QuickReplies, ReplyChip } from "@/components/mobile/chat";
import { TypingDots } from "@/components/ui/typing-dots";
import { CitationText } from "@/components/case/citation-text";
import { Waveform } from "@/components/voice/waveform";
import { appendSpoken, clock } from "@/lib/voice/live-dictation";
import { useDevice } from "@/components/device/device-provider";
import { useT } from "@/components/site/language-provider";
import { ApiError } from "@/lib/api/fetch";
import { endMessageOf, progressOf, suggestedReplies, threadOf, type ThreadTurn } from "@/lib/cases/questions";
import { CaseRail, CaseSheetButton } from "@/components/steps/case-rail";
import { StepPage, StepTopRow } from "@/components/steps/step-page";
import { cn } from "@/lib/cn";
import { useQuestions, type QuestionsController } from "./use-questions";

/** The Questions step after the story (/cases/:id/questions): the details the case still needs, one
 * at a time, each with why it's asked and answers to tap. Phone and desktop share the screen; on a
 * phone the answer bar sits at the bottom, clear of the keyboard. */
export function QuestionsScreen({ caseId }: { caseId: string }) {
  const q = useQuestions(caseId);
  const t = useT();
  const mobile = useDevice() === "mobile";
  const caseHref = `/cases/${caseId}`;

  let body: ReactNode;
  let bar: ReactNode = null;
  if (q.query.isError) {
    body = <Unavailable q={q} />;
    bar = <Finished caseId={caseId} caseHref={caseHref} />;
  } else if (!q.state) {
    bar = <Link href={`${caseHref}/evidence`} className={buttonClass("soft", "lg")}>{t("Skip to proof")}</Link>;
    body = (
      <div role="status" className="flex items-center gap-2.5 px-1 py-10 text-[15px] text-ink-2">
        <Loader2 size={18} className="text-gold motion-safe:animate-spin" aria-hidden="true" />
        {q.preparing === "reading" ? t("Still reading your story…") : t("Getting your questions ready…")}
      </div>
    );
  } else {
    body = <Thread q={q} />;
    bar = q.state.status === "DONE" && !q.state.messages ? <Finished caseId={caseId} caseHref={caseHref} /> : <AnswerBar q={q} caseHref={caseHref} />;
  }

  const header = <Header q={q} caseId={caseId} caseHref={caseHref} />;
  if (mobile) {
    return (
      <ChatScreen>
        {header}
        {/* Only the conversation scrolls, and only up and down: a long link in a reply wraps
            rather than letting the whole thread slide sideways. The reply chips scroll on their own. */}
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
          <div className="px-4 py-4">{body}</div>
        </div>
        {bar && <ChatBar>{bar}</ChatBar>}
      </ChatScreen>
    );
  }
  return (
    <StepPage header={header} bar={bar} rail={<CaseRail caseId={caseId} addProofHref={`/cases/${caseId}/evidence`} />}>
      {body}
    </StepPage>
  );
}

function Header({ q, caseId, caseHref }: { q: QuestionsController; caseId: string; caseHref: string }) {
  const t = useT();
  const mobile = useDevice() === "mobile";
  const progress = q.state && !q.state.messages ? progressOf(q.state) : null;
  return (
    <header className="flex shrink-0 flex-col gap-2.5 px-4 pt-3 pb-2 md:px-0 md:pt-6">
      <StepTopRow
        caseHref={caseHref}
        aside={
          // A phone has no room for Your case beside the questions: its progress line opens it.
          mobile ? (
            <CaseSheetButton caseId={caseId} addProofHref={`/cases/${caseId}/evidence`} />
          ) : progress &&
          progress.total > 0 && (
            <span className="text-[13.5px] font-medium text-ink-2 tabular-nums">
              {t("{done} of {total} details", { done: progress.done, total: progress.total })}
            </span>
          )
        }
      />
      <h1 className="font-display text-[26px] leading-[1.15] tracking-[-0.02em] md:text-[30px]">{q.state?.messages ? t("Your story") : t("Questions")}</h1>
      {progress && progress.total > 0 && (
        <div
          role="progressbar"
          aria-label={t("Details answered")}
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.done}
          className="h-1 overflow-hidden rounded-full bg-line"
        >
          <div className="h-full rounded-full bg-gold transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress.percent}%` }} />
        </div>
      )}
    </header>
  );
}

function AiBubble({ text, why }: { text: string; why?: string }) {
  const t = useT();
  // A phone sets the reply justified, edge to edge in its column.
  const mobile = useDevice() === "mobile";
  return (
    <div className={cn("grid grid-cols-[28px_minmax(0,1fr)] items-start gap-2.5", !mobile && "pr-6")}>
      <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-full bg-gold font-display text-[15px] leading-none text-white">
        i
      </span>
      <div className={cn("min-w-0 wrap-break-word pt-0.5 text-[15.5px] leading-normal text-ink", mobile && "text-justify hyphens-auto")}>
        <span className="sr-only">{t("ilovelawyer AI:")} </span>
        <span className="whitespace-pre-line"><CitationText text={text} /></span>
        {why && (
          <span className="mt-1 block text-[13px] leading-[1.45] text-ink-2">
            {t("Why we ask:")} <CitationText text={why} />
          </span>
        )}
      </div>
    </div>
  );
}

/** The client's answer: a light bubble on the right. `live`: the words still coming in by voice,
 * with a caret after them. */
function MyBubble({ text, skipped, live }: { text: string | null; skipped: boolean; live?: boolean }) {
  const t = useT();
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-[18px_18px_4px_18px] border border-line bg-bubble px-3.5 py-2.5 text-[15px] leading-normal text-ink">
        <span className="sr-only">{t("You:")} </span>
        {skipped ? <span className="italic text-ink-2">{t("I’m not sure.")}</span> : text}
        {live && <span aria-hidden="true" className="ml-0.5 inline-block h-[1.05em] w-0.5 translate-y-[3px] bg-gold motion-safe:animate-pulse" />}
      </div>
    </div>
  );
}

function Turn({ turn }: { turn: ThreadTurn }) {
  if (turn.kind === "answer") return <MyBubble text={turn.text} skipped={turn.skipped} />;
  return <AiBubble text={turn.text} why={turn.kind === "question" ? turn.why : undefined} />;
}

/** The conversation: what's been asked and answered, the question now, the answer being saved, and
 * the closing message once done. Kept scrolled to the newest. */
function Thread({ q }: { q: QuestionsController }) {
  const t = useT();
  const state = q.state!;
  const turns = threadOf(state);
  const end = useRef<HTMLDivElement>(null);
  const listening = q.recorder.phase !== "idle";
  const spoken = listening ? appendSpoken(q.text, q.recorder.transcript).trim() : "";
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns.length, q.pending, state.status, spoken]);

  return (
    <div role="log" aria-label={q.state?.messages ? t("Your story") : t("Questions about your case")} aria-live="polite" className="flex flex-col gap-3">
      {turns.map((turn) => (
        <Turn key={turn.key} turn={turn} />
      ))}
      {q.canRetry && !q.pending && (
        // The reply couldn't be verified: sending the turn again writes it again (api#899).
        <div className="pl-9">
          <Button variant="soft" size="sm" onClick={q.retry} disabled={q.saving || !q.online}>
            {q.retrying ? t("Trying again…") : t("Try again")}
          </Button>
        </div>
      )}
      {q.pending && (
        <>
          <MyBubble text={q.pending.text} skipped={q.pending.skipped} />
          <div role="status" aria-label={t("Saving your answer")} className="flex items-center gap-1.5 pl-9">
            <TypingDots />
          </div>
        </>
      )}
      {listening && (
        // Not announced as it changes: the words are revised several times a second.
        <div aria-live="off">
          <MyBubble text={spoken || t("Listening…")} skipped={false} live={q.recorder.phase === "recording"} />
        </div>
      )}
      {state.status === "DONE" && !state.messages && <AiBubble text={t(endMessageOf(state))} />}
      <div ref={end} />
    </div>
  );
}

function AnswerBar({ q, caseHref }: { q: QuestionsController; caseHref: string }) {
  const t = useT();
  const current = q.current;
  const suggestions = suggestedReplies(q.state);
  const box = useRef<HTMLTextAreaElement>(null);
  const listening = q.recorder.phase !== "idle";
  // Each new question puts the cursor in the box on a desktop. Not on a phone, where that would
  // open the keyboard over the question and its chips.
  const mobile = useDevice() === "mobile";
  const currentId = current?.id;
  useEffect(() => {
    if (!mobile && currentId) box.current?.focus({ preventScroll: true });
  }, [currentId, mobile]);
  // The box grows with the message, up to 200px (as the Interview tab's does), then scrolls. Also
  // re-measured when recording ends, since the box comes back new then.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [q.text, listening]);
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      q.sendText();
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {!q.online && (
        <p role="status" className="flex items-center gap-2 text-[13px] text-warn-ink">
          <WifiOff size={15} className="shrink-0" aria-hidden="true" />
          {t("You’re offline. You can answer when you’re back online.")}
        </p>
      )}
      {(q.error || q.recorder.error) && (
        <p role="alert" className="px-1 text-[13px] text-error">
          {q.error || t(q.recorder.error)}
        </p>
      )}
      {suggestions.length > 0 && !q.saving && !listening && (
        <QuickReplies label={t("Suggested answers")}>
          {suggestions.map((chip) => (
            <ReplyChip key={chip} onClick={() => q.tap(chip)} disabled={q.saving || !q.online} data-no-tap>
              {chip}
            </ReplyChip>
          ))}
        </QuickReplies>
      )}
      {listening ? (
        <ComposerPill>
          <ComposerButton onClick={q.recorder.cancel} aria-label={t("Cancel recording")}>
            <X size={20} aria-hidden="true" />
          </ComposerButton>
          <Waveform levels={q.recorder.levels} bars={28} className="h-11 min-w-0 flex-1 overflow-hidden" />
          <ComposerButton tone="send" onClick={q.recorder.stop} disabled={q.recorder.phase !== "recording"} aria-label={t("Stop recording")}>
            <Square size={16} className="fill-current" aria-hidden="true" />
          </ComposerButton>
        </ComposerPill>
      ) : (
        // A card: the message across its full width, growing as it's written, and the voice and
        // send buttons on a row of their own beneath it.
        <div className="flex flex-col rounded-[22px] border border-line-input bg-surface p-1.5 transition-colors focus-within:border-ink-2">
          <textarea
            ref={box}
            id="question-answer"
            rows={1}
            value={q.text}
            onChange={(e) => q.setText(e.target.value)}
            onKeyDown={onKey}
            maxLength={q.state?.messages ? 8000 : 1500}
            placeholder={q.state?.messages ? t("Message") : t("Type your answer")}
            aria-label={q.state?.messages ? t("Message") : t("Type your answer")}
            enterKeyHint="send"
            className="block min-h-11 w-full resize-none bg-transparent px-3 pt-2.5 pb-1 text-base leading-6 text-ink outline-none placeholder:text-muted"
          />
          <div className="flex items-center justify-end gap-1.5">
            <ComposerButton
              onClick={q.recorder.start}
              disabled={q.saving || !q.online}
              aria-label={t("Answer by voice")}
              className="bg-gold-soft text-gold hover:bg-chip hover:text-gold"
            >
              <Mic size={20} aria-hidden="true" />
            </ComposerButton>
            <ComposerButton tone="send" onClick={q.sendText} disabled={!q.text.trim() || q.saving || !q.online} aria-label={t("Send")}>
              <ArrowUp size={20} aria-hidden="true" />
            </ComposerButton>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
        {/* Suggestions are mentioned only when there are some to tap. */}
        {listening ? (
          <span role="status" className="flex items-center gap-2 text-[13px] text-ink-2">
            <span aria-hidden="true" className={cn("size-2 rounded-full motion-safe:animate-pulse", q.recorder.phase === "recording" ? "bg-error" : "bg-gold")} />
            {q.recorder.phase === "starting" ? t("Starting…") : q.recorder.phase === "finishing" ? t("Finishing…") : t("Listening")}
            {q.recorder.phase !== "starting" && <span className="tabular-nums">{clock(q.recorder.seconds)}</span>}
          </span>
        ) : (
          !q.state?.messages && <span className="text-[13px] text-ink-2">{current?.chips.length ? t("Talk, type, or tap a suggestion.") : t("Talk or type your answer.")}</span>
        )}
        {q.state?.messages ? <Link href={`${caseHref}/evidence`} className="text-[13.5px] underline">{t("Add your proof")}</Link> : <button
          type="button"
          onClick={q.skip}
          disabled={q.saving || !q.online || listening}
          data-no-tap
          className="min-h-11 text-[13.5px] font-medium text-ink-2 underline underline-offset-4 hover:text-ink disabled:opacity-40"
        >
          {t("I don’t know, skip")}
        </button>}
      </div>
    </div>
  );
}

function Finished({ caseId, caseHref }: { caseId: string; caseHref: string }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2.5 md:flex-row">
      {/* Next comes the evidence step, in the same flow: the proof the story and answers call for. */}
      <Link href={`/cases/${caseId}/evidence`} className={buttonClass("primary", "lg", "w-full md:w-auto")}>
        {t("Add your proof")}
      </Link>
      <Link href={caseHref} className={buttonClass("soft", "lg", "w-full md:w-auto")}>
        {t("Open my case")}
      </Link>
    </div>
  );
}

/** The questions couldn't be shown: the list couldn't be written, or the wait ran out. The case's
 * chat asks the same things freely, so it's always a way on. */
function Unavailable({ q }: { q: QuestionsController }) {
  const t = useT();
  const err = q.query.error;
  const message =
    err instanceof ApiError && err.code === "INTAKE_RUNNING"
      ? t("We’re still reading your story. Try again in a moment, or carry on in your case.")
      : t("We couldn’t prepare your questions just now. Try again, or carry on in your case, where we’ll ask as we go.");
  return (
    <div className="flex flex-col gap-4 py-6">
      <p role="alert" className="text-[15px] leading-[1.55] text-ink">
        {message}
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Button variant="primary" size="lg" onClick={() => void q.query.refetch()} disabled={q.query.isFetching}>
          {q.query.isFetching ? t("Trying again…") : t("Try again")}
        </Button>
      </div>
    </div>
  );
}
