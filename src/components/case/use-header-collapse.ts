"use client";

import { useEffect, useState } from "react";
import { isVerticalScroller, nextCollapsed } from "@/lib/collapse-on-scroll";

/**
 * Whether the phone's case header should be folded down to its one-line title, from the scrolling
 * of whichever tab is open below it. Each tab scrolls inside its own element, so this listens on
 * `root` (the case page) in the capture phase, where scroll events from every element inside it
 * arrive. `resetKey` (the open tab) opens the header again whenever it changes: the new tab's
 * content starts at its top.
 */
export function useHeaderCollapse(root: HTMLElement | null, enabled: boolean, resetKey: string) {
  const [collapsed, setCollapsed] = useState(false);
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setCollapsed(false);
  }

  useEffect(() => {
    if (!root || !enabled) return;
    const onScroll = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLElement) || !isVerticalScroller(el)) return;
      setCollapsed((was) => nextCollapsed(was, el));
    };
    root.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => root.removeEventListener("scroll", onScroll, { capture: true });
  }, [root, enabled]);

  return enabled && collapsed;
}
