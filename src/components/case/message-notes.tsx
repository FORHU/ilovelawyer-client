"use client";

import { useT } from "@/components/site/language-provider";
import { cn } from "@/lib/cn";
import type { ChatMessage } from "@/lib/types";
import type { Consultation } from "./use-consultation";

/** Under a message or reply that stays in the client's account: no lawyer sees it on the case. */
export function OffCaseNote({ m }: { m: ChatMessage }) {
  const t = useT();
  if (!m.offCase) return null;
  return <p className="text-[12.5px] text-muted">{t("Not added to your case.")}</p>;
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
