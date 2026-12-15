"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { PULL_THRESHOLD, canStartPullFrom, pullDistance, reachedThreshold } from "@/lib/pull-to-refresh";
import { useT } from "@/components/site/language-provider";

interface PullOptions {
  /** Touches inside an element matching this are someone else's to handle (the shell's own pull). */
  ignore?: string;
  /** Besides the scrollers under the finger, whether the page itself is at its top. */
  pageAtTop?: () => boolean;
}

/**
 * The pull itself, on the element `root`: touch listeners that move an indicator and, let go past the
 * threshold, run `refresh`. A pull starts only when every scroller under the finger is at its top
 * (canStartPullFrom), so pulling down anywhere else only scrolls up; a mostly sideways drag (a
 * carousel, a row of chips) is never a pull. The content doesn't move, only the indicator does.
 *
 * Touch only: in a narrow desktop window a mouse drag selects text as usual.
 */
function usePullToRefresh(root: HTMLElement | null, enabled: boolean, refresh: () => Promise<unknown>, options: PullOptions = {}) {
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const latest = useRef({ refresh, options });
  useEffect(() => {
    latest.current = { refresh, options };
  });

  useEffect(() => {
    const el = root;
    if (!el || !enabled) return;
    let start: { x: number; y: number } | null = null;
    let pulled = 0;

    const reset = () => {
      start = null;
      pulled = 0;
      setDistance(0);
    };

    const canPull = (target: EventTarget | null) => {
      const { ignore, pageAtTop } = latest.current.options;
      const node = target as Element | null;
      if (ignore && node?.closest?.(ignore)) return false;
      return canStartPullFrom(node, el) && (pageAtTop?.() ?? true);
    };

    const onStart = (e: TouchEvent) => {
      if (busy.current || e.touches.length !== 1 || !canPull(e.target)) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };

    const onMove = (e: TouchEvent) => {
      if (start === null) return;
      // Something under the finger handled the move itself, or it scrolled away from the top.
      if (e.defaultPrevented || e.touches.length !== 1 || !canPull(e.target)) return reset();
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      // A sideways drag before it became a pull: leave it to whatever scrolls sideways.
      if (pulled === 0 && Math.abs(dx) > Math.abs(dy)) return reset();
      pulled = pullDistance(dy);
      if (pulled > 0) {
        e.preventDefault();
        setDistance(pulled);
      }
    };

    const onEnd = async () => {
      if (start === null) return;
      const go = reachedThreshold(pulled);
      reset();
      if (!go) return;
      busy.current = true;
      setRefreshing(true);
      try {
        await latest.current.refresh();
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
  }, [root, enabled]);

  return { distance, refreshing };
}

/** Marks the signed-in shell: its content area runs its own pull (useShellPullToRefresh), and its top
 * and bottom bars never start one, so the page-wide pull (PagePullToRefresh) leaves it alone. */
const PULL_SCOPE = "[data-pull-scope]";

/**
 * Pull-to-refresh for every screen of the mobile shell. The shell never scrolls the document
 * (globals.css turns off overscroll on html and body, so the page doesn't rubber-band), which also
 * stops the browser's own pull-to-refresh; this reads the touch on the shell's content area instead.
 * Each screen scrolls inside its own scroller, and a chat that sticks to the bottom refreshes only
 * from its top. Letting go past the threshold refetches whatever queries are on screen, so what was
 * typed and the open screen stay. The indicator sits under the shell's top bar.
 *
 * `root` is the element itself (a callback ref's), as it only appears once the shell has signed in.
 */
export function useShellPullToRefresh(root: HTMLElement | null, enabled: boolean) {
  const queryClient = useQueryClient();
  return usePullToRefresh(root, enabled, () => queryClient.invalidateQueries());
}

/**
 * Pull-to-refresh for every page outside the signed-in shell: sign in, sign up, password recovery,
 * onboarding and the public pages. html and body never overscroll (globals.css), which turns the
 * browser's own pull-to-refresh off everywhere, so this puts it back: pulled down from the top of
 * the page, it reloads the page, as the browser's would.
 */
const noSubscription = () => () => {};

export function PagePullToRefresh() {
  // document.body never changes; null in the server render, where nothing listens anyway.
  const body = useSyncExternalStore(noSubscription, () => document.body, () => null);
  const pull = usePullToRefresh(
    body,
    true,
    () => {
      window.location.reload();
      // Keeps the spinner up until the page goes away.
      return new Promise<never>(() => {});
    },
    { ignore: PULL_SCOPE, pageAtTop: () => window.scrollY <= 0 },
  );
  return <PullIndicator {...pull} fixed />;
}

/** The round indicator at the top of the content area: follows the pull, spins while refreshing. */
export function PullIndicator({ distance, refreshing, fixed = false }: { distance: number; refreshing: boolean; fixed?: boolean }) {
  const t = useT();
  const shown = refreshing ? PULL_THRESHOLD / 2 : distance;
  return (
    <div
      aria-hidden={!refreshing}
      role={refreshing ? "status" : undefined}
      className={cn(
        "pointer-events-none left-1/2 flex",
        // Over the whole page (PagePullToRefresh) or at the top of the shell's content area.
        fixed ? "fixed top-[env(safe-area-inset-top)] z-[100]" : "absolute top-0 z-30",
        "size-9 items-center justify-center rounded-full border border-line bg-surface text-ink-2 shadow-sm",
        !distance && "transition-[transform,opacity] duration-200",
      )}
      // Centred by this transform alone: a translate-x class would add a second -50% (Tailwind v4
      // sets the separate `translate` property), pushing it left of centre.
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
