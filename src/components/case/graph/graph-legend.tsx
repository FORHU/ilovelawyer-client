"use client";

import { useT } from "@/components/site/language-provider";

/** Bottom left of the map: what the marks mean. "New" shows only when something is new. Ink is the
 * design's #252525 in light mode and turns light in dark mode. */
export function GraphLegend({ hasNew }: { hasNew: boolean }) {
  const t = useT();
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-full bg-surface/90 px-3 py-1.5 text-xs text-ink-2 shadow-sm backdrop-blur-sm">
      {hasNew && (
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="relative grid size-3 place-items-center">
            <span className="absolute inset-0 rounded-full border border-ink/50" />
            <span className="size-1.5 rounded-full bg-ink" />
          </span>
          {t("New since your last visit")}
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="relative size-3">
          <span className="absolute left-0.5 top-0.5 size-2 rounded-full bg-ink-2" />
          <span className="absolute right-0 top-0 size-[3px] rounded-full bg-ink-2/60" />
          <span className="absolute bottom-0 right-0.5 size-[3px] rounded-full bg-ink-2/60" />
        </span>
        {t("Small dots are a document's pages")}
      </span>
    </div>
  );
}
