"use client";

import { memo, useState } from "react";
import { Link2 } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import type { GraphNodeAttributes } from "@/lib/documents/graph";
import { formatDay } from "@/lib/format";
import { documentTypeLabel } from "./labels";
import { FileIcon } from "./node-card";
import { useThumb } from "./graph-thumbs";

// A document's card on the canvas: a preview of the file itself (see graph-thumbs) over a slim strip
// with its name and facts. Images show the picture, PDFs and Word files the top of their first page,
// text files their opening lines; anything else (a spreadsheet, audio, video) or a file that won't
// load shows its icon. Shown for every document from 150% zoom, and for the clicked one at any zoom.

export const GLANCE_SIZE = { width: 260, height: 278 } as const;
const PREVIEW_HEIGHT = 200;

/** How a card stands against the dot being looked at: the one in focus, its neighbours, or the rest. */
export interface CardLook {
  selected: boolean;
  /** Hovered, dragged or selected: whose links are lit. */
  focused: boolean;
  /** Linked to the dot in focus. */
  linked: boolean;
  /** Set back: another dot is in focus, or the search leaves this one out. */
  dimmed: boolean;
}

function Placeholder({ attributes: a, color, loading }: { attributes: GraphNodeAttributes; color: string; loading: boolean }) {
  return (
    <div className={`grid size-full place-items-center bg-subtle ${loading ? "motion-safe:animate-pulse" : ""}`}>
      <span className="grid size-14 place-items-center rounded-2xl text-white [&_svg]:size-7" style={{ background: color || "var(--color-muted)" }}>
        <FileIcon mimeType={a.mimeType} name={a.name} />
      </span>
    </div>
  );
}

const FOCUSED: CardLook = { selected: true, focused: true, linked: false, dimmed: false };

function Glance({
  caseId,
  documentId,
  attributes: a,
  color,
  look = FOCUSED,
}: {
  caseId: string;
  documentId: string;
  attributes: GraphNodeAttributes;
  color: string;
  look?: CardLook;
}) {
  const t = useT();
  const thumb = useThumb(caseId, documentId, a.name);
  const [pictureFailed, setPictureFailed] = useState(false);
  const facts = [
    documentTypeLabel(t, a.mimeType, a.name),
    a.pageCount != null ? (a.pageCount === 1 ? t("1 page") : t("{count} pages", { count: String(a.pageCount) })) : null,
    a.uploadedAt ? formatDay(a.uploadedAt) : null,
  ].filter(Boolean);
  const ring = look.focused ? "var(--color-gold)" : look.linked ? "color-mix(in srgb, var(--color-gold) 55%, transparent)" : "var(--color-line)";

  let body;
  if (thumb === undefined) body = <Placeholder attributes={a} color={color} loading />;
  else if (!thumb || thumb.kind === "none" || (thumb.kind === "picture" && pictureFailed)) body = <Placeholder attributes={a} color={color} loading={false} />;
  else if (thumb.kind === "picture")
    body = (
      // eslint-disable-next-line @next/next/no-img-element -- a preview made in this browser, not an asset next/image can optimise
      <img src={thumb.src} alt="" draggable={false} decoding="async" onError={() => setPictureFailed(true)} className="size-full object-cover object-top" />
    );
  else body = <p className="h-full overflow-hidden whitespace-pre-wrap break-words bg-white p-3 text-[10px] leading-snug text-neutral-800">{thumb.text}</p>;

  return (
    <div
      className="flex size-full flex-col overflow-hidden rounded-2xl bg-surface text-left text-ink transition-[opacity,box-shadow] duration-200"
      style={{ boxShadow: `0 0 0 ${look.focused ? 2 : 1}px ${ring}, 0 18px 40px -20px rgba(0,0,0,0.6)`, opacity: look.dimmed ? 0.35 : 1 }}
    >
      <div className="relative shrink-0 overflow-hidden bg-white" style={{ height: PREVIEW_HEIGHT }}>
        {body}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2.5 border-t border-line px-3">
        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg text-white [&_svg]:size-4" style={{ background: color || "var(--color-muted)" }}>
          <FileIcon mimeType={a.mimeType} name={a.name} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{a.name}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-ink-2">
            <span className="truncate">{facts.join(" · ")}</span>
            <span className="inline-flex shrink-0 items-center gap-0.5">
              <Link2 aria-hidden className="size-3" />
              {a.degree === 1 ? t("1 link") : t("{count} links", { count: String(a.degree) })}
            </span>
          </span>
        </span>
      </div>
    </div>
  );
}

const sameLook = (a: CardLook, b: CardLook) => a.selected === b.selected && a.focused === b.focused && a.linked === b.linked && a.dimmed === b.dimmed;

/** Redrawn only when its document, colour or look changes: moving the camera never redraws a card. */
export const DocumentGlance = memo(
  Glance,
  (prev, next) =>
    prev.caseId === next.caseId &&
    prev.documentId === next.documentId &&
    prev.attributes === next.attributes &&
    prev.color === next.color &&
    sameLook(prev.look ?? FOCUSED, next.look ?? FOCUSED),
);
