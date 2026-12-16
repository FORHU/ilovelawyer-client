"use client";

import { useT } from "@/components/site/language-provider";
import type { MapFilters } from "@/lib/cases/case-map";

const PILL = "flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium focus-visible:outline-2";

/** Needs you and Today, in the graph's bar: each sets back what it leaves out. Both on, an item stays only if
 * it passes both. */
export function MapFilterToggles({ filters, onChange }: { filters: MapFilters; onChange: (filters: MapFilters) => void }) {
  const t = useT();
  const look = (on: boolean) => (on ? "bg-ink text-surface hover:bg-ink-soft" : "text-ink-2 hover:bg-subtle hover:text-ink");
  return (
    <>
      <button
        type="button"
        aria-pressed={filters.needsYou}
        onClick={() => onChange({ ...filters, needsYou: !filters.needsYou })}
        title={t("Show only what needs you")}
        className={`${PILL} ${look(filters.needsYou)}`}
      >
        <span aria-hidden className="size-2 rounded-full bg-[#c48a00]" />
        <span className="hidden sm:inline">{t("Needs you")}</span>
        <span className="sr-only sm:hidden">{t("Needs you")}</span>
      </button>
      <button
        type="button"
        aria-pressed={filters.today}
        onClick={() => onChange({ ...filters, today: !filters.today })}
        title={t("Show only what's dated this week")}
        className={`${PILL} ${look(filters.today)}`}
      >
        {t("Today")}
      </button>
    </>
  );
}
