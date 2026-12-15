"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, ArrowUp, FileText, FolderOpen, Mic, Paperclip, Square, X } from "lucide-react";
import { OnboardingHeading } from "@/components/onboarding/onboarding-frame";
import { useT } from "@/components/site/language-provider";
import { STEP_COLUMN } from "@/components/steps/step-page";
import { StoryStartChoices } from "@/components/story/story-start-choices";
import { Button } from "@/components/ui/button";
import { FilePicker } from "@/components/ui/file-picker";
import { checkFiles, offeredExtensions, useLimitsQuery } from "@/lib/cases/limits";
import type { Attachment, ConversationMessage } from "@/lib/cases/conversations";
import { useFileDrop } from "@/lib/use-file-drop";
import { appendSpoken } from "@/lib/voice/live-dictation";
import { useLiveDictation } from "@/lib/voice/use-live-dictation";
import { cn } from "@/lib/cn";
import { ConversationHistory } from "./conversation-history";
import { ThreadMessage } from "./conversation-message";
import { LiveDictationStatus } from "./live-dictation-status";
import { useAccountConversation } from "./use-account-conversation";

type Props = {
  id?: string;
  caseId?: string;
  initialText?: string;
  initialFiles?: File[];
  resumeDraft?: boolean;
  onFirstSent?: (id: string) => void;
  onCompose?: (text: string, files: File[]) => void;
  onManual?: (text: string, files: File[]) => boolean;
};

export function AccountConversation({ id, caseId, initialText = "", initialFiles, resumeDraft, onFirstSent, onCompose, onManual }: Props) {
  const t = useT();
  const { query, state, accountMessages, sentDocuments, busy, error, setError, send, retry, retryPayload, file, saveDraft, ensure } = useAccountConversation({ id, caseId, onFirstSent });
  const { data: limits } = useLimitsQuery();
  const [text, setText] = useState(initialText);
  const [composing, setComposing] = useState(!!initialText || !!initialFiles?.length || !!resumeDraft);
  const [files, setFiles] = useState<Attachment[]>(() => (initialFiles ?? []).map((file) => ({ file })));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const recorder = useLiveDictation({ onText: (words) => {
    setText((value) => appendSpoken(value, words));
    setComposing(true);
    box.current?.focus();
  } });
  const recording = recorder.phase !== "idle";
  const firstTurn = !id && !caseId;
  const unavailable = !!(id || caseId) && !state;
  const disabled = !!busy || unavailable;
  const messages = state?.messages;
  const documents = new Map(state?.documents.map((doc) => [doc.id, doc]));
  const usedIds = new Set([...(messages?.flatMap((m) => m.documentIds) ?? []), ...files.map((f) => f.document?.id)]);
  const unsent = state?.documents.filter((doc) => !usedIds.has(doc.id) && (!doc.caseId || doc.caseId === state.caseId)) ?? [];
  const savedIds = unsent.filter((doc) => selectedIds.includes(doc.id)).map((doc) => doc.id);
  const canSend = !disabled && !recording && !!(text.trim() || files.length || savedIds.length);
  const last = accountMessages.at(-1) ?? messages?.at(-1);
  const suggestions = last?.role === "assistant" ? last.suggestions : [];

  useEffect(() => {
    onCompose?.(text, files.map((attachment) => attachment.file));
  }, [text, files, onCompose]);

  useEffect(() => {
    const pane = log.current;
    if (!pane) return;
    pane.scrollTop = pane.scrollHeight;
  }, [messages?.length, accountMessages.length]);

  function addFiles(picked: File[]) {
    const result = checkFiles(picked, limits);
    setRejected(result.rejected);
    if (result.accepted.length) {
      setFiles((old) => [...old, ...result.accepted.map((file) => ({ file }))]);
      setComposing(true);
    }
  }

  const { dragging, dragProps } = useFileDrop(addFiles, disabled, (collecting) => void collecting.then((items) => addFiles(items.files.map((item) => item.file))));
  const openManual = onManual ? () => {
    if (!onManual(text, files.map((a) => a.file))) setError(t("Your text is too long for the manual form. Shorten it before switching."));
  } : undefined;
  const startTalking = () => recorder.startAfterConsent(() => ensure({ askAgain: true, onUseForm: openManual }));
  const acceptedTypes = offeredExtensions(limits).map((ext) => "." + ext).join(",");

  function startTyping(starter?: string) {
    // Focus during the tap so a phone can open its keyboard when the editor appears.
    flushSync(() => {
      recorder.clearError();
      if (starter) setText(starter);
      setComposing(true);
    });
    const input = box.current;
    input?.focus();
    if (input) input.setSelectionRange(input.value.length, input.value.length);
  }

  async function submit() {
    if (!canSend) return;
    recorder.clearError();
    if (await send(text, files, openManual, savedIds)) {
      setText("");
      setFiles([]);
      setSelectedIds([]);
      setRejected([]);
      setShowSuggestions(true);
      box.current?.focus();
    }
  }

  function renderMessage(message: ConversationMessage, accountOnly = false) {
    const turn = retryPayload(message, accountOnly);
    const retryReply = !message.replyNeedsRetry ? undefined : turn
      ? <Button variant="soft" size="sm" disabled={disabled} onClick={() => void retry(turn)}>{t("Retry reply")}</Button>
      : caseId && state && <Link className="text-sm underline" href={`/cases/new?conversation=${encodeURIComponent(state.id)}`}>{t("Open account conversation to retry")}</Link>;
    return <ThreadMessage key={message.id} message={message} documents={accountOnly ? new Map([...sentDocuments, ...documents]) : documents} caseId={state?.caseId ?? null} disabled={disabled}
      retryReply={retryReply} onFile={(choice) => void file(choice)} onSaveDraft={(value) => saveDraft(message.id, value)} />;
  }

  const dragOutline = dragging && "rounded-card outline-2 outline-gold";
  const casesLink = <Link href="/cases" className="flex min-h-10 items-center gap-1.5 text-sm text-ink-2 hover:underline"><ArrowLeft size={15} />{t("Cases")}</Link>;
  if (firstTurn && !composing && !recording) {
    return (
      <section {...dragProps} className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", dragOutline)}>
        <div className={cn(STEP_COLUMN, "flex flex-col gap-5 py-8 max-md:px-4 max-md:py-5")}>
          <div className="md:hidden">{casesLink}</div>
          <StoryStartChoices onTalk={startTalking} onType={startTyping} onPick={startTyping} onUseForm={openManual} error={recorder.error} />
          <FilePicker accept={acceptedTypes} onPick={addFiles}>
            {(open) => <Button variant="soft" className="self-start" onClick={open}>{t("Attach files (optional)")}</Button>}
          </FilePicker>
          {!!rejected.length && <p role="alert" className="whitespace-pre-line text-sm text-error">{rejected.join("\n")}</p>}
          <ConversationHistory />
        </div>
      </section>
    );
  }

  return (
    <section {...dragProps} className={cn(firstTurn
      ? cn(STEP_COLUMN, "flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto py-8 max-md:px-4 max-md:py-5")
      : "mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-4 md:px-6", dragOutline)}>
      {!caseId && !firstTurn && <header className="keyboard-hide shrink-0 space-y-2 pb-2 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
          {casesLink}
          {openManual && <button type="button" className="min-h-10 text-ink-2 underline" onClick={openManual} disabled={!!busy || recording}>{t("Use the manual form")}</button>}
        </div>
        <ConversationHistory />
      </header>}
      {state?.caseId && !caseId && <Link href={`/cases/${encodeURIComponent(state.caseId)}?tab=overview`} className="flex shrink-0 items-center gap-2 rounded-input border border-line px-4 py-2 text-sm font-medium hover:bg-subtle">
        <FolderOpen size={16} className="text-gold" />{t("Open case file")}
      </Link>}
      {firstTurn ? <OnboardingHeading eyebrow={t("Your message")} title={t("What would you like help with?")}>
        {t("Ask a question, tell us what happened, or share a document.")}
      </OnboardingHeading> : <div ref={log} role="log" aria-label={t("Conversation with ilovelawyer AI")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4">
        {unavailable ? <div className="py-8 text-center text-sm text-muted">
          {query.error ? <p role="alert">{query.error.message} <button type="button" className="underline" onClick={() => void query.refetch()}>{t("Try again")}</button></p> : t("Loading…")}
        </div> : !messages?.length && !accountMessages.length ? (
          <div className="flex min-h-full flex-col items-start justify-center px-2 py-5 md:px-6">
            <h1 className="font-display text-3xl font-normal tracking-tight text-ink md:text-4xl">{caseId ? t("Continue your conversation") : t("How can we help?")}</h1>
            <p className="mt-3 max-w-prose text-base leading-relaxed text-ink-2">{t("Ask a question, tell us what happened, or share a document.")}</p>
          </div>
        ) : <div className="flex flex-col gap-3">
          {messages?.map((m) => renderMessage(m))}
          {!!accountMessages.length && <section aria-label={t("Only in your account conversation")} className="space-y-3 border-t border-line pt-3">
            <h2 className="text-xs font-semibold text-ink-2">{t("Only in your account conversation")}</h2>
            {accountMessages.map((m) => renderMessage(m, true))}
            {state && <Link className="block text-sm underline" href={`/cases/new?conversation=${encodeURIComponent(state.id)}`}>{t("Open account conversation")}</Link>}
          </section>}
          {showSuggestions && !!suggestions.length && <div className="flex flex-wrap gap-2 px-3">
            {suggestions.map((suggestion, i) => <button type="button" key={i} disabled={disabled || recording} className="rounded-full border border-line px-3 py-2 text-left text-sm hover:bg-subtle"
              onClick={() => { setText((typed) => appendSpoken(typed, suggestion)); setShowSuggestions(false); box.current?.focus(); }}>{suggestion}</button>)}
          </div>}
        </div>}
      </div>}
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className={cn("shrink-0 space-y-2 bg-surface pb-3", !firstTurn && "border-t border-line pt-2")}>
        {!!unsent.length && <fieldset disabled={disabled || recording} className="max-h-28 overflow-y-auto rounded-input border border-line px-3">
          <legend className="px-1 text-xs font-medium">{t("Attach a saved file")}</legend>
          {unsent.map((doc) => <label key={doc.id} className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={selectedIds.includes(doc.id)} onChange={(event) => {
              const checked = event.target.checked;
              setSelectedIds((ids) => checked ? [...ids, doc.id] : ids.filter((id) => id !== doc.id));
            }} /><span className="break-all">{doc.name}</span>
          </label>)}
        </fieldset>}
        {!!files.length && <ul className="flex max-h-24 flex-wrap gap-2 overflow-y-auto">{files.map((a, i) =>
          <li key={i} className="flex max-w-full items-center gap-1 rounded-full border border-line pl-3 text-sm">
            <FileText size={14} className="shrink-0" /><span className="truncate">{a.file.name}</span>
            <button type="button" disabled={disabled} aria-label={t("Remove {name}", { name: a.file.name })} className="flex size-9 shrink-0 items-center justify-center"
              onClick={() => setFiles((old) => old.filter((_, index) => index !== i))}><X size={14} /></button>
          </li>)}</ul>}
        {(error || recorder.error || rejected.length > 0) && <p role="alert" className="max-h-20 overflow-y-auto whitespace-pre-line text-sm text-error">{[error, recorder.error && t(recorder.error), ...rejected].filter(Boolean).join("\n")}</p>}
        {busy && <p role="status" className="text-sm text-muted">{busy}</p>}
        <div data-tour="composer" className="rounded-card border border-line-input bg-surface p-2 shadow-sm focus-within:border-gold">
          {recording ? <LiveDictationStatus phase={recorder.phase} seconds={recorder.seconds} transcript={recorder.transcript} before={text} />
            : <textarea ref={box} value={text} disabled={disabled} aria-label={t("Your message")} placeholder={t("Write a message…")} rows={2}
              className={cn("block max-h-40 w-full resize-y border-0 bg-transparent px-2 py-1 text-base text-ink outline-none", firstTurn && "min-h-40")}
              onChange={(event) => setText(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); }
              }} />}
          <div className="flex items-center gap-1">
            <FilePicker accept={acceptedTypes} onPick={addFiles}>
              {(open) => <button type="button" disabled={disabled || recording} onClick={open} aria-label={t("Attach files")} title={t("Attach files")} className="flex size-11 items-center justify-center rounded-full text-ink-2 hover:bg-subtle"><Paperclip size={18} /></button>}
            </FilePicker>
            {recording
              ? <Button variant="soft" size="sm" disabled={recorder.phase === "finishing"} onClick={recorder.stop}><Square size={14} />{t("Stop recording")}</Button>
              : <button type="button" disabled={disabled} aria-label={t("Dictate a message")} title={t("Dictate a message")} className="flex size-11 items-center justify-center rounded-full text-ink-2 hover:bg-subtle"
                  onClick={startTalking}><Mic size={18} /></button>}
            <Button type="submit" variant={canSend ? "primary" : "soft"} disabled={!canSend}
              aria-label={t("Send message")} className="ml-auto shrink-0 !normal-case !tracking-normal disabled:bg-chip disabled:text-ink-2 disabled:opacity-100">
              <ArrowUp size={18} aria-hidden />{t("Send")}
            </Button>
          </div>
        </div>
      </form>
      {firstTurn && <>
        {openManual && <button type="button" disabled={disabled || recording} onClick={openManual} className="self-start text-sm text-ink-2 underline">{t("Use the manual form")}</button>}
        <ConversationHistory />
      </>}
    </section>
  );
}
