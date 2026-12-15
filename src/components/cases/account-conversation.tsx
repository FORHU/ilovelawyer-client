"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, FileText, FolderOpen, Mic, Paperclip, Square, X } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { Button } from "@/components/ui/button";
import { FilePicker } from "@/components/ui/file-picker";
import { checkFiles, offeredExtensions, useLimitsQuery } from "@/lib/cases/limits";
import type { Attachment } from "@/lib/cases/conversations";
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
  focusMessage?: string | null;
  initialText?: string;
  initialFiles?: File[];
  onFirstSent?: (id: string) => void;
  onCompose?: (text: string, files: File[]) => void;
  onManual?: (text: string, files: File[]) => boolean;
};

export function AccountConversation({ id, caseId, focusMessage, initialText = "", initialFiles, onFirstSent, onCompose, onManual }: Props) {
  const t = useT();
  const { query, state, busy, error, setError, send, file, saveDraft, ensure } = useAccountConversation({ id, caseId, onFirstSent });
  const { data: limits } = useLimitsQuery();
  const [text, setText] = useState(initialText);
  const [files, setFiles] = useState<Attachment[]>(() => (initialFiles ?? []).map((file) => ({ file })));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const lastFocus = useRef<string | null>(null);
  const recorder = useLiveDictation({ onText: (words) => { setText((value) => appendSpoken(value, words)); box.current?.focus(); } });
  const recording = recorder.phase !== "idle";
  const unavailable = !!(id || caseId) && !state;
  const disabled = !!busy || unavailable;
  const messages = state?.messages;
  const documents = new Map(state?.documents.map((doc) => [doc.id, doc]));
  const usedIds = new Set([...(messages?.flatMap((m) => m.documentIds) ?? []), ...files.map((f) => f.document?.id)]);
  const unsent = state?.documents.filter((doc) => !usedIds.has(doc.id) && (!doc.caseId || doc.caseId === state.caseId)) ?? [];
  const savedIds = unsent.filter((doc) => selectedIds.includes(doc.id)).map((doc) => doc.id);
  const last = messages?.at(-1);
  const suggestions = last?.role === "assistant" ? last.suggestions : [];

  useEffect(() => {
    onCompose?.(text, files.map((attachment) => attachment.file));
  }, [text, files, onCompose]);

  useEffect(() => {
    const pane = log.current;
    if (!pane) return;
    if (focusMessage && lastFocus.current !== focusMessage) {
      const source = pane.querySelector<HTMLElement>(`#${CSS.escape(`conversation-message-${focusMessage}`)}`);
      if (source) {
        lastFocus.current = focusMessage;
        source.scrollIntoView({ block: "center" });
        source.focus({ preventScroll: true });
      }
    } else {
      pane.scrollTop = pane.scrollHeight;
    }
  }, [messages?.length, focusMessage]);

  function addFiles(picked: File[]) {
    const result = checkFiles(picked, limits);
    setRejected(result.rejected);
    if (result.accepted.length) setFiles((old) => [...old, ...result.accepted.map((file) => ({ file }))]);
  }

  const { dragging, dragProps } = useFileDrop(addFiles, disabled, (collecting) => void collecting.then((items) => addFiles(items.files.map((item) => item.file))));
  const openManual = onManual ? () => {
    if (!onManual(text, files.map((a) => a.file))) setError(t("Your text is too long for the manual form. Shorten it before switching."));
  } : undefined;

  async function submit() {
    if (disabled || recording) return;
    if (await send(text, files, openManual, savedIds)) {
      setText("");
      setFiles([]);
      setSelectedIds([]);
      setRejected([]);
      setShowSuggestions(true);
      box.current?.focus();
    }
  }

  return (
    <section {...dragProps} className={cn("mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-4 md:px-6", dragging && "rounded-card outline-2 outline-gold")}>
      {!caseId && <header className="keyboard-hide shrink-0 space-y-2 pb-2 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-sm">
          <Link href="/cases" className="flex min-h-10 items-center gap-1.5 text-ink-2 hover:underline"><ArrowLeft size={15} />{t("Cases")}</Link>
          {openManual && <button type="button" className="min-h-10 text-ink-2 underline" onClick={openManual} disabled={!!busy || recording}>{t("Use the manual form")}</button>}
        </div>
        <ConversationHistory />
      </header>}
      {state?.caseId && !caseId && <Link href={`/cases/${encodeURIComponent(state.caseId)}?tab=overview`} className="flex shrink-0 items-center gap-2 rounded-input border border-line px-4 py-2 text-sm font-medium hover:bg-subtle">
        <FolderOpen size={16} className="text-gold" />{t("Open case file")}
      </Link>}
      <div ref={log} role="log" aria-label={t("Conversation with ilovelawyer AI")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4">
        {unavailable ? <div className="py-8 text-center text-sm text-muted">
          {query.error ? <p role="alert">{query.error.message} <button type="button" className="underline" onClick={() => void query.refetch()}>{t("Try again")}</button></p> : t("Loading…")}
        </div> : !messages?.length ? (
          <div className="flex min-h-full flex-col items-start justify-center px-2 py-5 md:px-6">
            <h1 className="font-display text-3xl font-normal tracking-tight text-ink md:text-4xl">{caseId ? t("Continue your conversation") : t("How can we help?")}</h1>
            <p className="mt-3 max-w-prose text-base leading-relaxed text-ink-2">{t("Ask a question, tell us what happened, or share a document.")}</p>
          </div>
        ) : <div className="flex flex-col gap-3">
          {messages.map((m) => <ThreadMessage key={m.id} message={m} documents={documents} caseId={state?.caseId ?? null} disabled={disabled}
            onFile={(choice) => void file(choice)} onSaveDraft={(value) => saveDraft(m.id, value)} />)}
          {showSuggestions && !!suggestions.length && <div className="flex flex-wrap gap-2 px-3">
            {suggestions.map((suggestion, i) => <button type="button" key={i} disabled={disabled || recording} className="rounded-full border border-line px-3 py-2 text-left text-sm hover:bg-subtle"
              onClick={() => { setText((typed) => appendSpoken(typed, suggestion)); setShowSuggestions(false); box.current?.focus(); }}>{suggestion}</button>)}
          </div>}
        </div>}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="shrink-0 space-y-2 border-t border-line bg-surface pb-3 pt-2">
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
              className="block max-h-40 w-full resize-y border-0 bg-transparent px-2 py-1 text-base text-ink outline-none"
              onChange={(event) => setText(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); }
              }} />}
          <div className="flex items-center gap-1">
            <FilePicker accept={offeredExtensions(limits).map((ext) => "." + ext).join(",")} onPick={addFiles}>
              {(open) => <button type="button" disabled={disabled || recording} onClick={open} aria-label={t("Attach files")} title={t("Attach files")} className="flex size-11 items-center justify-center rounded-full text-ink-2 hover:bg-subtle"><Paperclip size={18} /></button>}
            </FilePicker>
            {recording
              ? <Button variant="soft" size="sm" disabled={recorder.phase === "finishing"} onClick={recorder.stop}><Square size={14} />{t("Stop recording")}</Button>
              : <button type="button" disabled={disabled} aria-label={t("Dictate a message")} title={t("Dictate a message")} className="flex size-11 items-center justify-center rounded-full text-ink-2 hover:bg-subtle"
                  onClick={() => recorder.startAfterConsent(() => ensure({ askAgain: true, onUseForm: openManual }))}><Mic size={18} /></button>}
            <button type="submit" disabled={disabled || recording || (!text.trim() && !files.length && !savedIds.length)} aria-label={t("Send message")} title={t("Send message")} className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-white disabled:opacity-40"><ArrowUp size={18} /></button>
          </div>
        </div>
      </form>
    </section>
  );
}
