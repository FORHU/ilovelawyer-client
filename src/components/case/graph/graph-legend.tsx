"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import type { CaseMapStatus } from "@/lib/cases/case-map";
import { statusLabel } from "./group-by";

/** What the marks mean, for the statuses the map shows now; placed by the map (bottom left). Ink is the
 * design's #252525 in light mode and turns light in dark mode. */
export function GraphLegend({ statuses }: { statuses: ReadonlySet<CaseMapStatus> }) {
  const t = useT();
  const mark: Record<Exclude<CaseMapStatus, "none">, React.ReactNode> = {
    need: (
      <span aria-hidden className="relative grid size-3 place-items-center">
        <span className="absolute inset-0 rounded-full border border-[#c48a00]/60" />
        <span className="size-1.5 rounded-full bg-[#c48a00]" />
      </span>
    ),
    new: <span aria-hidden className="size-2 rounded-full bg-ink" />,
    seen: <span aria-hidden className="size-2 rounded-full bg-[#b5b4ad]" />,
    missing: <span aria-hidden className="size-2.5 rounded-full border border-dashed border-ink-2" />,
  };
  const shown = (["need", "new", "seen", "missing"] as const).filter((s) => statuses.has(s));
  // On a phone the legend folds behind an info button.
  const [open, setOpen] = useState(false);
  const entries = (
    <>
      {shown.map((status) => (
        <span key={status} className="flex items-center gap-1.5">
          {mark[status]}
          {statusLabel(t, status)}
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
      <div className="relative sm:hidden">
        {open && (
          <div className="absolute bottom-full left-0 mb-2 flex w-max max-w-[calc(100vw-1.5rem)] flex-col gap-1.5 rounded-2xl bg-surface px-3 py-2 text-xs text-ink-2 shadow-lg">{entries}</div>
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
