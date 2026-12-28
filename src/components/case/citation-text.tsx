import { ArrowUpRight } from "lucide-react";
import { citationSegments } from "@/lib/chat/citation-segments";

/** An assistant reply's markdown-style citation links, rendered as pill-styled external links.
 * No internal Library lookup here (unlike ilovelawyer-app's CitationLink): the client app sends
 * people to the citation's own external page, not a resolved internal document. */
const PILL_CLASS =
  "mx-0.5 inline-flex items-center gap-0.5 whitespace-normal rounded-full bg-chip px-2 py-0.5 align-[-2px] " +
  "text-[13px] font-medium text-ink hover:bg-chip/70";

/** Only inline elements are used so the caller controls how line breaks are displayed. */
export function CitationText({ text }: { text: string }) {
  return (
    <>
      {citationSegments(text).map((seg, i) =>
        seg.kind === "text" ? (
          seg.text
        ) : seg.kind === "strong" ? (
          <strong key={i}><CitationText text={seg.text} /></strong>
        ) : (
          <a key={i} href={seg.href} target="_blank" rel="noopener noreferrer" className={PILL_CLASS}>
            <CitationText text={seg.label} />
            <ArrowUpRight size={11} className="shrink-0" />
          </a>
        ),
      )}
    </>
  );
}
