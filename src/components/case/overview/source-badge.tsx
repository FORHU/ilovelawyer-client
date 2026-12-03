"use client";

import { useT } from "@/components/site/language-provider";
import { useSite } from "@/components/site/site-provider";
import { sourceLabels } from "@/lib/documents/source-labels";
import { useState } from "react";
import { BottomSheet, SheetRow } from "@/components/mobile/bottom-sheet";
import { useDevice } from "@/components/device/device-provider";
import type { CaseDocument, IntakeSource } from "@/lib/types";

/**
 * Shows where one intake item came from — the case form you filled in, something you said in
 * the Interview, or a document — so nothing on this page reads as an established fact you never
 * actually stated. The first source is the main label; further sources (a fact confirmed in both
 * the chat and a document, say) show as "+N more" rather than repeating the whole list.
 */
export function SourceBadge({
  sources,
  documents,
  onOpenChat,
  onOpenDocument,
  tone = "default",
}: {
  tone?: "default" | "warn";
  sources: IntakeSource[];
  documents?: ReadonlyMap<string, CaseDocument>;
  onOpenChat: () => void;
  onOpenDocument: (documentId: string) => void;
}) {
  const device = useDevice();
  const requireReviewed = useSite().code === "KR";
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  if (!sources.length) return null;
  const labels = sourceLabels(t, sources, documents, requireReviewed);
  if (device === "mobile") return <SourceChip labels={labels} sources={sources} onOpenChat={onOpenChat} onOpenDocument={onOpenDocument} tone={tone} />;
  const link = `underline decoration-from-font underline-offset-2 ${tone === "warn" ? "text-warn-ink hover:text-gold-hover" : "text-gold hover:text-gold-hover"}`;
  const visible = expanded ? sources : sources.slice(0, 1);
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 text-[12px] ${tone === "warn" ? "text-warn-ink" : "text-ink-2"}`}>
      {visible.map((source, i) => {
        if (source.kind === "CASE_DETAILS" || (source.kind === "DOCUMENT" && !source.documentId)) {
          return <span key={i}>{labels[i]}</span>;
        }
        const openSource = () => {
          if (source.kind === "CLIENT") onOpenChat();
          else if (source.documentId) onOpenDocument(source.documentId);
        };
        return <button key={i} type="button" className={`break-words text-left ${link}`} onClick={openSource}>{labels[i]}</button>;
      })}
      {sources.length > 1 && (
        <button type="button" aria-expanded={expanded} className={link} onClick={() => setExpanded(!expanded)}>
          {expanded ? t("Show fewer sources") : t("+{n} more", { n: sources.length - 1 })}
        </button>
      )}
    </span>
  );
}

/** The phone's version: where it came from as one chip with a 44px tap area, and every source in a
 * sheet. A source that is
 * only the case form has nowhere to go, so it stays plain text. */
function SourceChip({
  sources,
  labels,
  onOpenChat,
  onOpenDocument,
  tone,
}: {
  sources: IntakeSource[];
  labels: string[];
  tone: "default" | "warn";
  onOpenChat: () => void;
  onOpenDocument: (documentId: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const openable = sources.filter((x) => x.kind === "CLIENT" || x.documentId);
  const color = tone === "warn" ? "text-warn-ink" : "text-ink-2";
  if (!openable.length) return <span className={`text-[12.5px] ${color}`}>{labels[0]}</span>;

  const go = (x: IntakeSource) => {
    setOpen(false);
    if (x.kind === "CLIENT") onOpenChat();
    else if (x.documentId) onOpenDocument(x.documentId);
  };

  return (
    <>
      {/* The negative margin keeps the line compact while the button is 44px to tap. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-no-tap
        className={`-my-3 inline-flex min-h-11 max-w-full items-center gap-1 self-start text-left text-[12.5px] ${tone === "warn" ? "text-warn-ink" : "text-gold"}`}
      >
        <span className="truncate underline decoration-from-font underline-offset-2">{labels[0]}</span>
        {sources.length > 1 && <span className={`shrink-0 ${color}`}>{t("+{n} more", { n: sources.length - 1 })}</span>}
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title={t("Where this came from")}>
        {sources.map((x, i) =>
          x.kind === "CLIENT" || x.documentId ? (
            <SheetRow key={i} onSelect={() => go(x)}>
              {labels[i]}
            </SheetRow>
          ) : (
            <div key={i} className="flex min-h-[52px] items-center px-3 text-[16px] text-ink-2">
              {labels[i]}
            </div>
          ),
        )}
      </BottomSheet>
    </>
  );
}
