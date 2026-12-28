"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type Dispatch, type SetStateAction } from "react";
import { ArrowUp, MessageCircle, Plus, Square, X } from "lucide-react";
import { AiMark } from "@/components/ui/misc";
import { FilePicker } from "@/components/ui/file-picker";
import { ResidentNumberWarning } from "@/components/ui/resident-number-warning";
import { SensitiveInfoNotice } from "@/components/consent/sensitive-info-notice";
import { CitationText } from "@/components/case/citation-text";
import { useT } from "@/components/site/language-provider";
import { aboutOf, canAsk, itemChips, withoutAbout, type AskTarget } from "@/lib/cases/chat-items";
import { CHAT_DROP_ATTR } from "./chat-drop";
import type { Case, ChatMessage } from "@/lib/types";
import { FailedAnswer, OffCaseNote, RecordedNote } from "../message-notes";
import { isRecordedNote } from "@/lib/cases/recorded-note";
import { useConsultation, type Consultation } from "../use-consultation";

/** Set on the stage while the chat bar shows: how far up the bar reaches, plus the gap the legend keeps. */
export const CHAT_REACH_VAR = "--graph-chat-reach";
/** The bar's own 0.75rem from the bottom, and 1.75rem clear above it (5.25rem in all for an empty box). */
const CHAT_REACH_GAP = 40;

interface GraphChatProps {
  c: Case;
  /** Every item on the map, for the chips under each message. */
  items: readonly AskTarget[];
  /** The item the next question is about, shown as a chip in the box. */
  target: AskTarget | null;
  onTargetChange: Dispatch<SetStateAction<AskTarget | null>>;
  /** Whether the assistant panel is open on the right. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A chip under a message: picks its item on the map, which opens its panel in place of this one. */
  onPick: (key: string) => void;
  /** The item panel is open, so the bar centres on what's left of the canvas. */
  shifted?: boolean;
  /** Words put in the box for the client to read, change and send themselves (the reply pack's "Draft it
   * with the assistant"); a new object puts them in again. Never sent by itself. */
  prefill?: { text: string } | null;
}

/** The Graph tab's chat: a bar at the bottom of the map, and the assistant panel it opens. It is the
 * case's own chat (the Interview tab's), so the same messages, consent step and limits apply. */
export function GraphChat(props: GraphChatProps) {
  const { c, open, onOpenChange } = props;
  const t = useT();
  const consultation = useConsultation(c);
  const { setInput } = consultation;
  const prefill = props.prefill;
  useEffect(() => {
    if (prefill) setInput(prefill.text);
  }, [prefill, setInput]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // How far the bar reaches up the stage, for the legend above it: a chip or a file in the box makes it
  // taller, and the legend moves up with it rather than going under it.
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = bar.current;
    const stage = element?.parentElement;
    if (!element || !stage) return;
    const reach = () => stage.style.setProperty(CHAT_REACH_VAR, `${element.offsetHeight + CHAT_REACH_GAP}px`);
    reach();
    const observer = new ResizeObserver(reach);
    observer.observe(element);
    return () => {
      observer.disconnect();
      stage.style.removeProperty(CHAT_REACH_VAR);
    };
  }, [open]);

  if (open) return <AssistantPanel {...props} consultation={consultation} />;

  // Beside the item panel, the bar centres on (and fits) what's left of the canvas.
  const place = props.shifted
    ? "left-1/2 min-[760px]:left-[calc((100%-460px)/2)] min-[760px]:w-[min(560px,calc(100%-460px-1.5rem))]"
    : "left-1/2";
  return (
    <>
      <div ref={bar} data-graph-chrome="bottom" className={`absolute bottom-3 z-10 hidden w-[min(560px,calc(100%-1.5rem))] -translate-x-1/2 transition-[left] duration-500 sm:block ${place}`}>
        <Composer {...props} consultation={consultation} />
      </div>
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        aria-label={t("Ask about your case")}
        title={t("Ask about your case")}
        data-graph-chrome="bottom"
        className="absolute bottom-3 right-3 z-10 grid size-12 place-items-center rounded-full bg-ink text-surface shadow-lg hover:bg-ink-soft sm:hidden"
      >
        <MessageCircle aria-hidden className="size-5" />
      </button>
    </>
  );
}

/** The box: the item chip, "+" to add a file, the question and Send (or Stop while it answers). */
function Composer({ consultation, target, onTargetChange, onOpenChange }: GraphChatProps & { consultation: Consultation }) {
  const t = useT();
  const {
    input, setInput, send, attach, upload, thinking, canStop, stop, textareaRef, attachedIds, sendableAttachedIds, attachmentPending, documentById, removeAttached,
  } = consultation;
  // A map item waits for its question; a file still being read holds Send back, as in the Interview tab.
  const ready = canAsk({ text: input, target, attachedCount: sendableAttachedIds.length, attachmentPending });

  // "Ask about this" puts the item here: the question is typed next.
  useEffect(() => {
    if (target) textareaRef.current?.focus();
  }, [target, textareaRef]);

  const submit = async () => {
    // Enter sends too: the same rule as the button.
    if (!ready) return;
    const about = target;
    // If it fails, the item comes back, unless another one was picked meanwhile.
    const sent = await send(input, { about, onFailed: () => onTargetChange((now) => now ?? about) });
    if (!sent) return;
    onTargetChange(null);
    onOpenChange(true);
  };

  const chips = [
    ...(target ? [{ key: target.key, label: target.title, remove: () => onTargetChange(null) }] : []),
    ...attachedIds.map((id) => ({ key: id, label: documentById.get(id)?.name ?? t("Document"), remove: () => removeAttached(id) })),
  ];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      {...{ [CHAT_DROP_ATTR]: "" }}
      // A dot or card dragged from the map lights the box (graph-canvas sets data-drop-over while it's over it).
      className={`group/drop flex flex-col gap-1.5 rounded-[22px] border border-line bg-surface p-1.5 shadow-[0_12px_30px_-16px_rgba(0,0,0,0.45)] transition-shadow data-[drop-over]:border-gold data-[drop-over]:ring-2 data-[drop-over]:ring-gold`}
    >
      <p aria-hidden className="hidden px-3 pt-1 text-xs font-semibold text-ink group-data-[drop-over]/drop:block">
        {t("Let go to ask about this item")}
      </p>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-1.5 pt-1">
          {chips.map((chip) => (
            <span key={chip.key} className="inline-flex max-w-full items-center gap-1 rounded-full bg-ink py-1 pl-3 pr-1 text-xs font-medium text-surface">
              <span className="truncate">{chip.label}</span>
              <button
                type="button"
                onClick={chip.remove}
                aria-label={t("Remove {name}", { name: chip.label })}
                className="grid size-5 shrink-0 place-items-center rounded-full opacity-80 hover:opacity-100"
              >
                <X aria-hidden className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex items-end gap-1.5">
        <FilePicker onPick={attach}>
          {(pickFile) => (
            <button
              type="button"
              onClick={pickFile}
              disabled={upload.isPending}
              aria-label={t("Add a file")}
              title={t("Add a file")}
              className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-ink-2 hover:border-gold disabled:opacity-60"
            >
              <Plus aria-hidden className="size-4" />
            </button>
          )}
        </FilePicker>
        <textarea
          ref={textareaRef}
          value={input}
          rows={1}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            // Enter while an IME is composing confirms the character instead of sending.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={target ? t("Type a question about this item") : t("Ask about your case")}
          aria-label={t("Ask about your case")}
          className="my-1.5 min-w-0 flex-1 resize-none bg-transparent px-2 text-[15px] leading-normal text-ink outline-none"
        />
        {canStop ? (
          <button
            type="button"
            onClick={stop}
            aria-label={t("Stop")}
            title={t("Stop")}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-surface"
          >
            <Square aria-hidden className="size-3.5" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!ready || thinking}
            aria-label={t("Send")}
            title={t("Send")}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-surface hover:bg-ink-soft disabled:opacity-40"
          >
            <ArrowUp aria-hidden className="size-4" />
          </button>
        )}
      </div>
    </form>
  );
}

/** 380px on the right: the case's chat, with each message's items as chips that pick them on the map. */
function AssistantPanel(props: GraphChatProps & { consultation: Consultation }) {
  const t = useT();
  const { items, onPick, onOpenChange, consultation } = props;
  const { messages, thinking, notice, scroller } = consultation;
  const chipsOf = useMemo(() => new Map(messages.map((m) => [m.id, itemChips(m, items)])), [messages, items]);

  // Opens on the latest message.
  useEffect(() => {
    const el = scroller.current;
    el?.scrollTo({ top: el.scrollHeight });
  }, [scroller]);

  return (
    <aside
      role="dialog"
      aria-label={t("Ask about your case")}
      className="absolute inset-x-0 bottom-0 z-30 flex h-[78%] w-full flex-col rounded-t-2xl border-t border-line bg-surface shadow-2xl motion-safe:animate-[graph-sheet-in_200ms_ease-out] min-[760px]:inset-x-auto min-[760px]:inset-y-0 min-[760px]:right-0 min-[760px]:h-auto min-[760px]:w-[380px] min-[760px]:rounded-none min-[760px]:border-l min-[760px]:border-t-0 min-[760px]:motion-safe:animate-[graph-panel-in_180ms_ease-out]"
    >
      <div className="flex items-center gap-2 border-b border-line p-4">
        <h2 className="min-w-0 flex-1 truncate font-display text-lg">{t("Ask about your case")}</h2>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          aria-label={t("Close")}
          title={t("Close")}
          className="grid size-9 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-subtle hover:text-ink"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
        {messages.length === 0 && !thinking ? (
          <p className="text-sm leading-relaxed text-ink-2">
            {t("Ask anything about your case. To ask about one item, pick it on the map and press Ask about this, or drag it into the box.")}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((m) => (
              <Message key={m.id} m={m} chips={chipsOf.get(m.id) ?? []} onPick={onPick} />
            ))}
            {thinking && (
              <div className="flex items-center gap-2 text-sm text-ink-2">
                <AiMark size={22} />
                {t("Thinking…")}
              </div>
            )}
            <FailedAnswer consultation={consultation} className="text-[13px]" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2 border-t border-line p-3">
        <SensitiveInfoNotice />
        {notice && <p className="text-center text-[12.5px] text-ink-2">{notice}</p>}
        <ResidentNumberWarning />
        <Composer {...props} />
      </div>
    </aside>
  );
}

function Message({ m, chips, onPick }: { m: ChatMessage; chips: AskTarget[]; onPick: (key: string) => void }) {
  if (isRecordedNote(m)) return <RecordedNote m={m} className="-mt-2 max-w-[85%] text-xs" />;
  const chipRow = chips.length > 0 && (
    <div className={`flex flex-wrap gap-1.5 ${m.role === "user" ? "justify-end" : "pl-8"}`}>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => onPick(chip.key)}
          className="max-w-full truncate rounded-full border border-line bg-subtle px-2.5 py-1 text-xs font-medium text-ink hover:border-gold"
        >
          {chip.title}
        </button>
      ))}
    </div>
  );
  if (m.role === "user") {
    // Nothing left of it to show (see sent-messages.ts).
    if (!m.text.trim() && !chipRow) return null;
    // The item it was about, when no chip can stand for it (two items share its title, or it left the map).
    const about = aboutOf(m.text);
    const aboutShown = !about || chips.some((chip) => chip.title.trim().replace(/\[/g, "(").replace(/\]/g, ")").toLowerCase() === about.toLowerCase());
    return (
      <div className="flex flex-col items-end gap-1.5">
        {!aboutShown && <span className="max-w-full truncate rounded-full bg-chip px-2.5 py-1 text-xs text-ink-2">{about}</span>}
        {m.text.trim() && <div className="max-w-[85%] whitespace-pre-line wrap-break-word rounded-[18px_18px_4px_18px] border border-line bg-bubble px-3.5 py-2.5 text-sm leading-relaxed">{withoutAbout(m.text)}</div>}
        {chipRow}
        <OffCaseNote m={m} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2.5">
        <AiMark size={22} />
        <div className="min-w-0 flex-1 whitespace-pre-line wrap-break-word text-sm leading-relaxed">
          <CitationText text={m.text} />
        </div>
      </div>
      {chipRow}
      {m.offCase && (
        <div className="pl-8">
          <OffCaseNote m={m} />
        </div>
      )}
    </div>
  );
}
