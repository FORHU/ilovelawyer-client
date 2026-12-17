"use client";

import { useEffect, useRef, useState } from "react";
import { Play, X } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import { greetingPart } from "@/lib/cases/briefing";
import { firstName, formatDayLocal } from "@/lib/format";

/** "JR" from "Joel Ralph", "J" from "Joel"; null with no name. */
function initialsOf(name: string | null): string | null {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (!words.length) return null;
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function useGreeting(name: string | null, now: Date, count: number) {
  const t = useT();
  const first = firstName(name);
  const part = greetingPart(now);
  const hello =
    part === "morning"
      ? first
        ? t("Good morning, {name}", { name: first })
        : t("Good morning")
      : part === "afternoon"
        ? first
          ? t("Good afternoon, {name}", { name: first })
          : t("Good afternoon")
        : first
          ? t("Good evening, {name}", { name: first })
          : t("Good evening");
  const summary =
    count === 0 ? t("Nothing needs you this week") : count === 1 ? t("1 thing needs you this week") : t("{count} things need you this week", { count: String(count) });
  return { hello, summary, day: formatDayLocal(now.toISOString()), initials: initialsOf(name) };
}

function PlayButton({ onPlay, label }: { onPlay: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-ink pl-3 pr-4 text-sm font-semibold text-surface hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <Play aria-hidden className="size-3.5 fill-current" />
      {label}
    </button>
  );
}

function Avatar({ initials }: { initials: string | null }) {
  if (!initials) return null;
  return (
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-xs font-semibold text-ink-2">
      {initials}
    </span>
  );
}

/**
 * The greeting over the map's top left: today's date, "Good morning, Joel" in the serif face, how many things
 * need the client this week, and Play today's briefing (only when there's something to brief). `pill` is the
 * folded form, for small screens and while a side panel is open: a tap opens the whole greeting above it.
 */
export function GreetingHeader({
  name,
  now,
  needsYou,
  canPlay,
  onPlay,
  variant = "card",
  className = "",
}: {
  /** The signed-in client's name; null shows the greeting without one. */
  name: string | null;
  /** The map's clock (case-graph reads it each minute). */
  now: Date;
  /** How many things need the client this week (needsYouCount). */
  needsYou: number;
  /** Whether today's briefing has a step to play on the canvas as drawn. */
  canPlay: boolean;
  onPlay: () => void;
  variant?: "card" | "pill";
  className?: string;
}) {
  const t = useT();
  const { hello, summary, day, initials } = useGreeting(name, now, needsYou);
  const [expanded, setExpanded] = useState(false);
  const pill = useRef<HTMLDivElement>(null);
  // The opened pill closes on a press outside it or Esc.
  useEffect(() => {
    if (!expanded) return;
    const away = (event: PointerEvent) => {
      if (!pill.current?.contains(event.target as Node)) setExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        setExpanded(false);
      }
    };
    document.addEventListener("pointerdown", away);
    // In the capture phase, ahead of the map's own Esc (which would also let go of the selection).
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape, true);
    };
  }, [expanded]);

  const card = (
    <>
      <div className="flex items-center gap-3">
        <Avatar initials={initials} />
        <div className="min-w-0">
          <p className="text-xs text-ink-2">{day}</p>
          <h2 className="truncate font-display text-[22px] leading-tight tracking-[-0.01em] text-ink">{hello}</h2>
        </div>
      </div>
      <p className="text-sm text-ink-2">{summary}</p>
      {canPlay && (
        <div>
          <PlayButton onPlay={onPlay} label={t("Play today's briefing")} />
        </div>
      )}
    </>
  );

  if (variant === "card") {
    return (
      <section aria-label={t("Today's summary")} data-graph-chrome="top" className={`z-10 w-[min(20rem,calc(100%-1.5rem))] flex-col gap-3 rounded-2xl border border-line bg-surface/95 p-4 shadow-[0_12px_30px_-16px_rgba(0,0,0,0.45)] backdrop-blur-sm ${className}`}>
        {card}
      </section>
    );
  }

  return (
    <div ref={pill} className={`pointer-events-auto relative ${className}`}>
      {expanded && (
        <section
          aria-label={t("Today's summary")}
          className="absolute bottom-full left-0 mb-2 flex w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-lg motion-safe:animate-[graph-panel-in_180ms_ease-out]"
        >
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label={t("Close")}
            className="absolute right-2 top-2 grid size-8 place-items-center rounded-full text-ink-2 hover:bg-subtle hover:text-ink"
          >
            <X aria-hidden className="size-4" />
          </button>
          {card}
        </section>
      )}
      <div className="flex items-center gap-1 rounded-full border border-line bg-surface py-1 pl-1 pr-1 shadow-[0_8px_24px_-14px_rgba(0,0,0,0.45)]">
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="flex min-h-9 min-w-0 items-center gap-2 rounded-full pl-1 pr-2 text-left text-sm hover:bg-subtle focus-visible:outline-2"
        >
          <Avatar initials={initials} />
          <span className="min-w-0 truncate font-display text-[15px] text-ink">{hello}</span>
        </button>
        {canPlay && (
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              onPlay();
            }}
            aria-label={t("Play today's briefing")}
            title={t("Play today's briefing")}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-surface hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Play aria-hidden className="size-3.5 fill-current" />
          </button>
        )}
      </div>
    </div>
  );
}
