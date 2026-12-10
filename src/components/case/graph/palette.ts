"use client";

import { useEffect, useState } from "react";

// Colours for the canvas. WebGL can't read CSS variables, so the theme's are read once and again
// whenever <html data-theme> changes.

/** One colour per group, picked to stay apart from each other on both a light and a dark page. */
const GROUP_COLORS = ["#4e79a7", "#e8853b", "#59a14f", "#d65a5c", "#5fa8a3", "#a173a0", "#c9a227", "#9c755f", "#d37295", "#7f8fa6"];

export function groupColor(index: number): string {
  return index < 0 ? "" : GROUP_COLORS[index % GROUP_COLORS.length];
}

export interface GraphTheme {
  ink: string;
  ink2: string;
  muted: string;
  line: string;
  surface: string;
  gold: string;
}

const FALLBACK: GraphTheme = { ink: "#252525", ink2: "#6b6b6b", muted: "#8e8e8e", line: "#d8d8d8", surface: "#ffffff", gold: "#8a6200" };

function readTheme(): GraphTheme {
  if (typeof window === "undefined") return FALLBACK;
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    ink: read("--color-ink", FALLBACK.ink),
    ink2: read("--color-ink-2", FALLBACK.ink2),
    muted: read("--color-muted", FALLBACK.muted),
    line: read("--color-line-input", FALLBACK.line),
    surface: read("--color-surface", FALLBACK.surface),
    gold: read("--color-gold", FALLBACK.gold),
  };
}

export function useGraphTheme(): GraphTheme {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}
