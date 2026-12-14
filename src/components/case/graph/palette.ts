"use client";

import { useEffect, useState } from "react";
import { GRAPH_COLORS_STORAGE_KEY, paletteOf, parseGraphColors, type GraphColors } from "@/lib/documents/graph-colors";
import { useStoredSetting } from "./stored-setting";

// Colours for the canvas. WebGL can't read CSS variables, so the theme's are read once and again
// whenever <html data-theme> changes.

/** The group colours chosen in the graph settings (a template or the viewer's own), kept in this browser. */
export function useGraphColors(): [GraphColors, (colors: GraphColors) => void] {
  return useStoredSetting(GRAPH_COLORS_STORAGE_KEY, parseGraphColors);
}

/** The ten group colours in use; read a group's with colorAt. */
export function useGroupPalette(): readonly string[] {
  const [colors] = useGraphColors();
  return paletteOf(colors);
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
