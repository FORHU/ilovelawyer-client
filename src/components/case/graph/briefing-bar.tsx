"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, X } from "lucide-react";
import { useT } from "@/components/site/language-provider";
import type { BriefingStep } from "@/lib/cases/briefing";

/** How long each step stays before the briefing moves on (the design's 6.5 s). */
export const BRIEFING_STEP_MS = 6500;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

export interface BriefingState {
  steps: BriefingStep[];
  index: number;
  paused: boolean;
  /** The step was reached by skipping past an item that left the map while paused: it isn't shown (the
   * camera stays, an open panel stays) until the client resumes or presses Next. */
  quiet?: boolean;
}

/** Past a step whose item has left the map, to the next one still on it (null past the end). Skipping while
 * paused is quiet. The same state when the step's item is still there. */
export function skipOffMap(state: BriefingState, isOnMap: (key: string) => boolean): BriefingState | null {
  const key = state.steps[state.index]?.itemId;
  if (!key || isOnMap(key)) return state;
  const later = state.steps.findIndex((step, i) => i > state.index && isOnMap(step.itemId));
  return later < 0 ? null : { ...state, index: later, quiet: state.paused };
}

/**
 * Plays today's briefing: each step `onShow`s its item, then moves on after BRIEFING_STEP_MS unless paused
 * (never by itself under reduced motion). A step whose item has left the map (`isOnMap`) is skipped. `hold`
 * pauses it (a side panel open); so does focus moving into a dialog or a text box outside the bar.
 */
export function useBriefingPlayer({
  isOnMap,
  onShow,
  onEnd,
  hold,
}: {
  isOnMap: (key: string) => boolean;
  onShow: (key: string) => void;
  onEnd: () => void;
  hold: boolean;
}) {
  const [state, setState] = useState<BriefingState | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const play = useCallback((steps: BriefingStep[]) => setState(steps.length ? { steps, index: 0, paused: false } : null), []);
  // Ending it (Close, Esc, Finish) calls onEnd once, from the effect below.
  const close = useCallback(() => setState(null), []);
  const next = useCallback(() => {
    setState((s) => (s && s.index + 1 < s.steps.length ? { ...s, index: s.index + 1, quiet: false } : null));
  }, []);
  // Resuming shows a step that was reached quietly.
  const togglePause = useCallback(() => setState((s) => (s ? { ...s, paused: !s.paused, quiet: false } : s)), []);

  // The last step's Next (Finish), or skipping past the end, ends it as Close does.
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (state) wasPlaying.current = true;
    else if (wasPlaying.current) {
      wasPlaying.current = false;
      onEnd();
    }
  }, [state, onEnd]);

  // A step whose item has left the map (removed, filtered out) is skipped, now or mid-step.
  if (state) {
    const skipped = skipOffMap(state, isOnMap);
    if (skipped !== state) setState(skipped);
  }
  const key = state ? state.steps[state.index]?.itemId : undefined;

  // Each step shows its item.
  const onShowRef = useRef(onShow);
  useEffect(() => {
    onShowRef.current = onShow;
  });
  const shown = key && isOnMap(key) && !state?.quiet ? key : null;
  useEffect(() => {
    if (shown) onShowRef.current(shown);
  }, [shown, state?.index]);

  // A side panel (the item's, the assistant's) pauses it.
  const playing = !!state && !state.paused;
  if (hold && playing) setState({ ...state, paused: true });

  // Moves on by itself, unless paused or the viewer asked for less motion.
  useEffect(() => {
    if (!playing || hold || prefersReducedMotion()) return;
    const timer = window.setTimeout(next, BRIEFING_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, hold, state?.index, next]);

  // Focus moving into a dialog or a text box (the chat bar) outside the bar pauses it; Esc closes it.
  const open = !!state;
  const holdRef = useRef(hold);
  useEffect(() => {
    holdRef.current = hold;
  });
  useEffect(() => {
    if (!open) return;
    const onFocus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || bar.current?.contains(target)) return;
      if (target.closest("[role='dialog'], [role='alertdialog'], textarea, input, select, [contenteditable='true']")) {
        setState((s) => (s && !s.paused ? { ...s, paused: true } : s));
      }
    };
    // In the capture phase, ahead of the map's own Esc (which lets go of the selection). An open side panel
    // or a dialog takes Esc first: the briefing stays, paused.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || holdRef.current) return;
      const focused = document.activeElement;
      if (focused instanceof Element && !bar.current?.contains(focused) && focused.closest("[role='dialog'], [role='alertdialog']")) return;
      event.preventDefault();
      close();
    };
    document.addEventListener("focusin", onFocus);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("focusin", onFocus);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, close]);

  return { state, play, close, next, togglePause, bar };
}

/** The dark bar at the bottom of the map while the briefing plays. */
export function BriefingBar({
  state,
  onNext,
  onTogglePause,
  onClose,
  barRef,
  held = false,
  className = "",
}: {
  state: BriefingState;
  /** A side panel is open: the briefing stays paused until it closes. */
  held?: boolean;
  onNext: () => void;
  onTogglePause: () => void;
  onClose: () => void;
  barRef: React.Ref<HTMLDivElement>;
  className?: string;
}) {
  const t = useT();
  const { steps, index, paused } = state;
  const step = steps[index];
  if (!step) return null;
  const last = index === steps.length - 1;
  const line =
    step.kind === "due"
      ? step.days === 0
        ? t("{title} is due today", { title: step.title })
        : step.days === 1
          ? t("{title} is due tomorrow", { title: step.title })
          : t("{title} is due in {days} days", { title: step.title, days: String(step.days) })
      : step.kind === "missing"
        ? t("We still need {title}", { title: step.title })
        : step.kind === "upcoming"
          ? step.days === 0
            ? t("{title} is today", { title: step.title })
            : t("{title} is coming up in {days} days", { title: step.title, days: String(step.days) })
          : step.kind === "recent"
            ? t("{title} is on your case", { title: step.title })
            : t("{title} was added", { title: step.title });
  const round = "grid size-9 shrink-0 place-items-center rounded-full text-surface/80 hover:bg-surface/10 hover:text-surface focus-visible:outline-2 focus-visible:outline-surface disabled:pointer-events-none disabled:opacity-40";

  return (
    <div
      ref={barRef}
      role="region"
      aria-label={t("Today's briefing")}
      data-graph-chrome="bottom"
      className={`z-20 flex items-center gap-2 rounded-[22px] bg-ink py-2 pl-4 pr-2 text-surface shadow-[0_16px_40px_-18px_rgba(0,0,0,0.6)] motion-rise ${className}`}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-surface/60">
          <span className="truncate">
            {t("Today's briefing")} · {t("{step} of {count}", { step: String(index + 1), count: String(steps.length) })}
          </span>
          <span aria-hidden className="flex shrink-0 gap-1">
            {steps.map((s, i) => (
              <span key={s.itemId} className={`size-1.5 rounded-full ${i === index ? "bg-surface" : i < index ? "bg-surface/50" : "bg-surface/20"}`} />
            ))}
          </span>
        </p>
        <p aria-live="polite" className="mt-0.5 truncate text-sm font-medium" title={line}>
          {line}
        </p>
      </div>
      <button type="button" onClick={onTogglePause} disabled={held && paused} aria-label={paused ? t("Resume briefing") : t("Pause briefing")} title={paused ? t("Resume briefing") : t("Pause briefing")} className={round}>
        {paused ? <Play aria-hidden className="size-4 fill-current" /> : <Pause aria-hidden className="size-4 fill-current" />}
      </button>
      <button
        type="button"
        onClick={onNext}
        className="h-9 shrink-0 rounded-full bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface"
      >
        {last ? t("Finish") : t("Next")}
      </button>
      <button type="button" onClick={onClose} aria-label={t("Close briefing")} title={t("Close briefing")} className={round}>
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
