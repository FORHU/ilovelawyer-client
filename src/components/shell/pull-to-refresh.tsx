"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { PULL_THRESHOLD, canStartPullFrom, pullDistance, reachedThreshold } from "@/lib/pull-to-refresh";
import { useT } from "@/components/site/language-provider";

/**
 * Pull-to-refresh for every screen of the mobile shell. The shell never scrolls the document
 * (globals.css turns off overscroll on html and body, so the page doesn't rubber-band), which also
 * stops the browser's own pull-to-refresh; this reads the touch on the shell's content area instead.
 * Each screen scrolls inside its own scroller, so a pull starts only when every scroller under the
 * finger is at its top (canStartPullFrom): pulling down anywhere else only scrolls up, and a chat
 * that sticks to the bottom refreshes only from its top. Letting go past the threshold refetches
 * whatever queries are on screen. The content doesn't move, only the indicator does, so sticky
 * headers and composers keep their place.
 *
 * Touch only: in a narrow desktop window (the mobile layout) a mouse drag selects text as usual.
 * `root` is the element itself (a callback ref's), as it only appears once the shell has signed in.
 */
export function useShellPullToRefresh(root: HTMLElement | null, enabled: boolean) {
  const queryClient = useQueryClient();
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    const el = root;
    if (!el || !enabled) return;
    let startY: number | null = null;
    let pulled = 0;

    const reset = () => {
      startY = null;
      pulled = 0;
      setDistance(0);
    };

    const onStart = (e: TouchEvent) => {
      if (busy.current || e.touches.length !== 1 || !canStartPullFrom(e.target as Element | null, el)) return;
      startY = e.touches[0].clientY;
    };

    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      // Something under the finger handled the move itself, or it scrolled away from the top.
      if (e.defaultPrevented || e.touches.length !== 1 || !canStartPullFrom(e.target as Element | null, el)) return reset();
      pulled = pullDistance(e.touches[0].clientY - startY);
      if (pulled > 0) {
        e.preventDefault();
        setDistance(pulled);
      }
    };

    const onEnd = async () => {
      if (startY === null) return;
      const go = reachedThreshold(pulled);
      reset();
      if (!go) return;
      busy.current = true;
      setRefreshing(true);
      try {
        await queryClient.invalidateQueries();
      } catch {
        // Failed queries show their own error state; the spinner just goes away.
      } finally {
        busy.current = false;
        setRefreshing(false);
      }
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", reset);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", reset);
      reset();
    };
  }, [root, enabled, queryClient]);

  return { distance, refreshing };
}

/** The round indicator at the top of the content area: follows the pull, spins while refreshing. */
export function PullIndicator({ distance, refreshing }: { distance: number; refreshing: boolean }) {
  const t = useT();
  const shown = refreshing ? PULL_THRESHOLD / 2 : distance;
  return (
    <div
      aria-hidden={!refreshing}
      role={refreshing ? "status" : undefined}
      className={cn(
        "pointer-events-none absolute left-1/2 top-0 z-30 flex size-9 -translate-x-1/2 items-center justify-center rounded-full border border-line bg-surface text-ink-2 shadow-sm",
        !distance && "transition-[transform,opacity] duration-200",
      )}
      style={{ transform: `translate(-50%, ${shown - 36}px)`, opacity: shown > 0 ? Math.min(1, shown / 40) : 0 }}
    >
      {refreshing ? (
        <>
          <Loader2 size={18} className="animate-spin" aria-hidden />
          <span className="sr-only">{t("Refreshing")}</span>
        </>
      ) : (
        <RefreshCw size={16} aria-hidden style={{ transform: `rotate(${(distance / PULL_THRESHOLD) * 180}deg)` }} />
      )}
    </div>
  );
}

/** A screen's scroller, as the four screens that used to carry their own pull-to-refresh had it: the
 * shell now handles the pull for every screen (useShellPullToRefresh). */
export function ScreenScroller({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}>{children}</div>;
}
