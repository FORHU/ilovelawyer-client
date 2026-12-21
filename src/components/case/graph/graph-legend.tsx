"use client";

import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { PACK_COLOR, type CaseMapStatus } from "@/lib/cases/case-map";
import { statusLabel } from "./group-by";

/** What the marks mean, placed by the map (bottom left). On the case map (`onMap`) it lists all the design's
 * statuses, and "Nothing to do" when the map shows it; else only the statuses shown. Ink is the design's #252525
 * in light mode and turns light in dark mode. */
export function GraphLegend({ statuses, onMap = false }: { statuses: ReadonlySet<CaseMapStatus>; onMap?: boolean }) {
  const t = useT();
  const mark: Record<CaseMapStatus | "pack", React.ReactNode> = {
    need: (
      <span aria-hidden className="relative grid size-3 place-items-center">
        <span className="absolute inset-0 rounded-full border border-[#c48a00]/60" />
        <span className="size-1.5 rounded-full bg-[#c48a00]" />
      </span>
    ),
    new: <span aria-hidden className="size-2 rounded-full bg-ink" />,
    seen: <span aria-hidden className="size-2 rounded-full bg-[#b5b4ad]" />,
    pack: <span aria-hidden className="size-2 rounded-full" style={{ background: PACK_COLOR }} />,
    missing: <span aria-hidden className="size-2.5 rounded-full border border-dashed border-ink-2" />,
    none: <span aria-hidden className="size-2 rounded-full bg-muted" />,
  };
  const label = (status: CaseMapStatus | "pack") =>
    status === "pack" ? t("In reply pack") : status === "missing" ? t("Suggested, still missing") : status === "new" ? t("New") : statusLabel(t, status);
  const shown: (CaseMapStatus | "pack")[] = onMap
    ? ["need", "new", "seen", "pack", "missing", ...(statuses.has("none") ? (["none"] as const) : [])]
    : (["need", "new", "seen", "missing"] as const).filter((s) => statuses.has(s));
  // On a phone the legend folds behind an info button.
  const [open, setOpen] = useState(false);
  const folded = useRef<HTMLDivElement>(null);
  // The opened list closes on a press outside it or Esc (ahead of the map's own Esc, so the selection stays).
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!folded.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  const entries = (
    <>
      {shown.map((status) => (
        <span key={status} className="flex items-center gap-1.5">
          {mark[status]}
          {label(status)}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="relative size-3">
          <span className="absolute left-0.5 top-0.5 size-2 rounded-full bg-ink-2" />
          <span className="absolute right-0 top-0 size-[3px] rounded-full bg-ink-2/60" />
          <span className="absolute bottom-0 right-0.5 size-[3px] rounded-full bg-ink-2/60" />
        </span>
        {t("Small dots are a document's pages")}
      </span>
    </>
  );
  return (
    <>
      <div ref={folded} className="relative sm:hidden">
        {/* Beside the button, not above it, so it never covers the greeting over it. */}
        {open && (
          <div className="pointer-events-auto absolute bottom-0 left-full ml-2 flex w-max max-w-[calc(100vw-4.5rem)] flex-col gap-1.5 rounded-2xl bg-surface px-3 py-2 text-xs text-ink-2 shadow-lg">{entries}</div>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? t("Hide what the marks mean") : t("What the marks mean")}
          title={t("What the marks mean")}
          className="pointer-events-auto grid size-9 place-items-center rounded-full bg-surface/90 text-ink-2 shadow-sm backdrop-blur-sm hover:text-ink focus-visible:outline-2"
        >
          <Info aria-hidden className="size-4" />
        </button>
      </div>
      <div className="pointer-events-none hidden flex-wrap items-center gap-x-4 gap-y-1 rounded-full bg-surface/90 px-3 py-1.5 text-xs text-ink-2 shadow-sm backdrop-blur-sm sm:flex">{entries}</div>
    </>
  );
}
