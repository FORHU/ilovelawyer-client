"use client";

import { useId } from "react";
import { useT } from "@/components/site/language-provider";
import { cn } from "@/lib/cn";
import { msg } from "@/lib/i18n/msg";
import type { ChatMessage, OffCaseReason } from "@/lib/types";
import type { Consultation } from "./use-consultation";

const WHY: Record<OffCaseReason, string> = {
  general: msg("Not added to your case. It looked like a general question."),
  private: msg("Not added to your case, because you asked to keep it out."),
  unsure: msg("Not added to your case. We weren't sure it was about this case."),
  partial: msg("Only part of this message was added to your case."),
};

/** Under a message of the client's that no lawyer sees on the case, or sees only a part of: why, and
 * a way to add all of it (#927). Its files are the case's own either way. */
export function OffCaseNote({ m, consultation }: { m: ChatMessage; consultation: Consultation }) {
  const t = useT();
  const whyId = useId();
  const { thinking, adding, addToCase, documentById } = consultation;
  const why = m.offCaseReason;
  // An API older than this app gives no reason, and has no way to add it.
  if (!why) return m.offCase && m.role === "user" ? <p className="text-[12.5px] text-muted">{t("Not added to your case.")}</p> : null;
  const partial = why === "partial";
  const filesStay = !partial && m.documentIds.some((id) => documentById.has(id));
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-right text-[12.5px] text-muted">
      <p id={whyId} className="min-w-0 wrap-break-word">
        {t(WHY[why])}
        {/* What the button would add: they may have asked to keep it out. */}
        {partial && m.leftOut && <> {t("Left out: “{text}”", { text: m.leftOut })}</>}
        {filesStay && <> {t("The files you sent with it are still in your case.")}</>}
      </p>
      {(!partial || m.leftOut !== undefined) && <button
        type="button"
        onClick={() => void addToCase(m.id)}
        disabled={thinking || !!adding}
        aria-describedby={whyId}
        data-no-tap
        className="min-h-11 shrink-0 rounded-full border border-line px-4 text-[13px] font-medium text-ink hover:border-gold disabled:opacity-60 md:min-h-8 md:px-3"
      >
        {adding === m.id ? t("Adding…") : partial ? t("Add all of it") : t("Add to my case")}
      </button>}
    </div>
  );
}

/** No reply could be written (isRecordedNote): the API's short note that the client's message was
 * recorded, as a muted line under their message. No bubble, no menu and no Try again. */
export function RecordedNote({ m, className }: { m: ChatMessage; className?: string }) {
  return <p className={cn("self-end text-right text-[12.5px] leading-[1.45] text-muted", className)}>{m.text}</p>;
}

/** The answer failed: says so, and sends the same words again while the page still has them. */
export function FailedAnswer({ consultation, className }: { consultation: Consultation; className?: string }) {
  const t = useT();
  const { lastFailed, thinking, retry } = consultation;
  if (!lastFailed || thinking) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-error", className)}>
      <span>{t("That didn't go through. Try asking again.")}</span>
      {retry && (
        <button
          type="button"
          onClick={retry}
          data-no-tap
          className="min-h-11 rounded-full border border-line px-4 text-[13px] font-medium text-ink hover:border-gold md:min-h-8 md:px-3"
        >
          {t("Try again")}
        </button>
      )}
    </div>
  );
}
