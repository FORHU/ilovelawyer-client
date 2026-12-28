"use client";

import { memo } from "react";
import { CalendarDays, FileQuestion } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import type { CaseMapItem } from "@/lib/cases/case-map";
import { NEED_COLOR } from "@/lib/cases/case-map";
import { cardContent } from "@/lib/cases/card-content";
import { formatDay } from "@/lib/format";
import type { CardLook } from "./graph-glance";

// The card of a case map item that isn't a file: a date (a hearing, a deadline) or something missing from
// the case. Same size as a document's card, so the clusters lay out alike. Its action lives in the
// selection pill under the bar, since the card itself is a button on the canvas.

const FOCUSED: CardLook = { selected: true, focused: true, linked: false, dimmed: false };

function Card({ item, look = FOCUSED, now }: { item: CaseMapItem; look?: CardLook; now: number }) {
  const t = useT();
  const card = cardContent(item, new Date(now));
  const ring = look.focused ? "var(--color-gold)" : look.linked ? "color-mix(in srgb, var(--color-gold) 55%, transparent)" : "var(--color-line)";
  const countdown =
    card.daysLeft == null ? null : card.daysLeft === 0 ? t("Today") : card.daysLeft === 1 ? t("1 day left") : t("{count} days left", { count: String(card.daysLeft) });
  const missing = card.tone === "missing";
  return (
    <div
      className={`flex size-full flex-col gap-3 overflow-hidden rounded-2xl p-4 text-left text-ink transition-[opacity,box-shadow] duration-200 ${missing ? "border-2 border-dashed border-line-input bg-subtle" : "bg-surface"}`}
      style={{ boxShadow: `0 0 0 ${look.focused ? 2 : 1}px ${ring}, 0 18px 40px -20px rgba(0,0,0,0.6)`, opacity: look.dimmed ? 0.45 : 1 }}
    >
      <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-2">
        {missing ? <FileQuestion aria-hidden className="size-4" /> : <CalendarDays aria-hidden className="size-4" />}
        {missing ? t("Missing") : t("Date")}
      </span>
      {/* The rest sits in the middle of the card, so a date with no quote doesn't leave the bottom half empty. */}
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-2">
        <span className="line-clamp-3 text-lg font-semibold leading-snug">{card.title}</span>
        {card.date && !missing && <span className="text-2xl font-semibold tabular-nums">{formatDay(card.date)}</span>}
        {countdown && (
          <span className="w-fit rounded-full px-2.5 py-1 text-xs font-semibold" style={card.tone === "due" ? { background: NEED_COLOR, color: "#fff" } : undefined}>
            {countdown}
          </span>
        )}
        {card.quote && <span className="line-clamp-4 text-sm text-ink-2">{card.quote}</span>}
      </div>
    </div>
  );
}

/** Redrawn only when its item or look changes (and once a day for the countdown). */
export const ItemCard = memo(
  Card,
  (prev, next) =>
    prev.item === next.item &&
    prev.now === next.now &&
    (prev.look ?? FOCUSED).selected === (next.look ?? FOCUSED).selected &&
    (prev.look ?? FOCUSED).focused === (next.look ?? FOCUSED).focused &&
    (prev.look ?? FOCUSED).linked === (next.look ?? FOCUSED).linked &&
    (prev.look ?? FOCUSED).dimmed === (next.look ?? FOCUSED).dimmed,
);
